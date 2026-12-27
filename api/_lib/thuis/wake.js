// GET /api/thuis/wake?t=<sleutel>  — wektijd voor de iPhone-opdracht, als platte tekst.
//   "06:05"  → zet een wekker om 06:05 (eerstvolgende werkdag, binnen 24 uur)
//              thuiswerkdag: begintijd werk min de speling
//   "geen"   → morgen geen werkdag (of thuiswerken met de wekker uit), geen wekker
// &format=route geeft de Google Maps-link van de rit van vandaag, of "geen" (zie todayRoute).
// &format=json geeft de hele berekening. Werkt ook ingelogd (cookie) zonder sleutel.
import { getJson, sendError, HttpError, nlDate, addDays } from '../enphase.js';
import { isAuthed, loginRequired, wakeTokenValid } from '../auth.js';
import { WEEK_DEFAULT, isWorkday, isHomeDay, destFor, dayPlan, toMin, fromMin, homeWakeOn } from '../week.js';
import { getRoute, travelFor } from '../route.js';
import { nlTs } from '../nltime.js';
import { WEEK_KEY } from './week.js';
import { redis } from '../enphase.js';
import { notify } from '../notify.js';
import { mapsLinks } from '../maps.js';

export async function nextWake(now = Date.now()) {
  const stored = await getJson(WEEK_KEY);
  const week = { ...WEEK_DEFAULT, ...(stored?.week || {}) };
  if (!stored) return { wake: null, reason: 'Werkweek staat nog niet op de server: open de app één keer ingelogd.' };
  const route = process.env.GOOGLE_MAPS_API_KEY ? await getRoute() : {};
  const today = nlDate(now);
  for (let i = 0; i < 2; i++) {
    const date = addDays(today, i);
    if (!isWorkday(week, date)) continue;
    if (isHomeDay(week, date)) {
      // Thuiswerken: begintijd min de speling, zonder vertrek en dus ook zonder routemelding.
      const hm = homeWakeOn(week, date), ts = hm && nlTs(date, hm);
      if (!hm || ts <= now || ts - now > 24 * 3600000) continue;
      return { wake: hm, date, depart: null, home: true, dest: null, destObj: null };
    }
    const dest = destFor(week, date);
    let travel = null;
    if (dest && route.home) {
      try { travel = await travelFor(route, date, week.arrive, nlTs(date, week.arrive), dest.id); } catch { travel = null; }
    }
    const p = dayPlan(week, travel?.min ?? week.fallbackMin);
    const wakeMin = toMin(p.depart) - week.wake;
    const wakeTs = nlTs(date, fromMin(wakeMin));
    if (wakeTs <= now || wakeTs - now > 24 * 3600000) continue;
    return { wake: fromMin(wakeMin), date, depart: p.depart, arrive: p.arrive, travel: p.travel, google: Boolean(travel?.min), dest: dest?.name || null, destObj: dest || null, before: week.wake };
  }
  return { wake: null, reason: 'Geen werkdag in de komende 24 uur.' };
}

// Voor de CarPlay-automatisering: de route van vandaag, alleen rond de heenrit (3 uur vóór tot
// 30 min na de aankomsttijd). Daarbuiten "geen", zodat instappen in het weekend of voor de
// terugweg geen route naar werk start.
export async function todayRoute(now = Date.now()) {
  const stored = await getJson(WEEK_KEY);
  if (!stored) return null;
  const week = { ...WEEK_DEFAULT, ...stored.week };
  const date = nlDate(now);
  if (!isWorkday(week, date) || isHomeDay(week, date)) return null;
  const arrive = nlTs(date, week.arrive);
  if (now < arrive - 3 * 3600000 || now > arrive + 30 * 60000) return null;
  return mapsLinks(destFor(week, date))?.navigate || null;
}

export default async function wake(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!loginRequired()) throw new HttpError(403, 'Zet eerst APP_PASSWORD in Vercel');
    if (!wakeTokenValid(req.query?.t) && !isAuthed(req)) throw new HttpError(401, 'Sleutel klopt niet');
    if (req.query?.format === 'route') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.status(200).end((await todayRoute()) || 'geen');
    }
    const r = await nextWake();
    // De 21:00-automatisering (met sleutel) zet ook een melding klaar met de route,
    // zodat je vóór het instappen kiest: Google Maps of Apple Maps (via CarPlay naar het autoscherm).
    if (r.wake && wakeTokenValid(req.query?.t)) await routeMelding(r).catch(() => {});
    if (req.query?.format === 'json') { const { destObj, ...rest } = r; return res.status(200).json(rest); }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(200).end(r.wake || 'geen');
  } catch (err) {
    if (req.query?.format === 'json') return sendError(res, err);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(err.status || 500).end('fout');
  }
}

// Eén melding per werkdag (ntfy), met de route als knoppen. Mislukt stil.
async function routeMelding(r) {
  const links = mapsLinks(r.destObj);
  if (!links) return;
  const key = `wake:route:${r.date}`;
  if (await redis(['GET', key])) return;
  const dag = r.date === nlDate() ? 'vandaag' : 'morgen';
  const reis = r.google ? `${r.travel} min rijden met verwacht verkeer` : `~${r.travel} min rijden`;
  const out = await notify(`Vertrek ${dag} ${r.depart}`, `Naar ${links.label}. ${reis}, wekker ${r.wake}. Tik voor de route in Google Maps, of kies Apple Maps.`, {
    priority: 'default', tags: 'car', click: links.google,
    actions: `view, Google Maps, ${links.google}; view, Apple Maps, ${links.apple}`,
  });
  if (out.sent) await redis(['SET', key, '1', 'EX', '172800']);
}
