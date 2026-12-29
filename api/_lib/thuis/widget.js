// GET /api/thuis/widget — alle widgetcijfers in één antwoord, voor de losse widgetpagina's
// (/thuis/w.html#zon) en de iPhone-widgets via Scriptable (?t=<widgetsleutel>).
// Alleen echte bronnen: Enphase, Open-Meteo, Google-reistijd, werkweek. Geen HA nodig.
import { opwekWaarde } from '../zonprijs.js';
import { getSummary, getDaily, getJson, sendError, HttpError, nlDate, addDays } from '../enphase.js';
import { requireRead, loginRequired, isAuthed, widgetToken, widgetTokenValid } from '../auth.js';
import { getSettings } from '../settings.js';
import { loadForecast } from '../forecast.js';
import { WEEK_DEFAULT, isWorkday, destFor, dayPlan, toMin, fromMin, homeWakeOn } from '../week.js';
import { getRoute, travelFor } from '../route.js';
import { nlTs } from '../nltime.js';
import { WEEK_KEY } from './week.js';
import { getAfval, summarize as afvalSummary } from '../afval.js';
import { tariffFor, calibrate } from '../../../src/calc.js';
import { weerOp, regenStraks, minMax, weerDagen } from '../../../src/thuis/weer.js';

const origin = (req) => `https://${req.headers?.['x-forwarded-host'] || req.headers?.host || 'zonnepanelen-liard.vercel.app'}`;
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
const nlHourMin = (ts) => new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }).format(ts);
const DAG = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
// Met datum erbij: 'maandag' kan ook die van volgende week zijn.
const shortDay = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const wd = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

// Rest van vandaag: verwachte dagopbrengst × aandeel instraling dat nog moet komen.
export function restOfDay(expToday, hours, today, nowTs = Date.now()) {
  if (expToday == null) return null;
  const nowH = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(nowTs));
  const nowM = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', minute: '2-digit' }).format(nowTs));
  const day = hours.filter((h) => h.t.startsWith(today) && h.w != null);
  const total = day.reduce((a, h) => a + h.w, 0);
  if (!total) return 0;
  // Uur 'HH:00' = gemiddelde over het voorgaande uur; het lopende uur telt naar rato mee.
  let left = 0;
  for (const h of day) {
    const end = Number(h.t.slice(11, 13)) || 24;
    if (end - 1 >= nowH + 1) left += h.w;
    else if (end - 1 === nowH) left += h.w * (1 - nowM / 60);
  }
  return expToday * (left / total);
}

export function iconFor(kwh, ref) {
  if (kwh == null || !ref) return 'wolk';
  const q = kwh / ref;
  return q >= 0.6 ? 'zon' : q >= 0.3 ? 'half' : 'wolk';
}

// solarOnly: alleen zon/verwachting/daglicht/week (geen werkweek, rit of geld) en geen Google-calls.
export async function buildWidgets(now = Date.now(), { solarOnly = false } = {}) {
  const today = nlDate(now);
  const [summary, daily, settings, stored] = await Promise.all([
    getSummary().catch(() => null),
    getDaily().catch(() => ({ days: [] })),
    getSettings().catch(() => ({})),
    solarOnly ? null : getJson(WEEK_KEY).catch(() => null),
  ]);
  const place = settings.place || null;
  const fc = place ? await loadForecast(place).catch(() => null) : null;
  const hist = daily.days.filter((x) => x.date < today);
  const todayWh = summary?.energy_today_wh ?? null;
  const all = todayWh != null ? [...hist, { date: today, wh: todayWh }] : hist;
  const tariffs = settings.tariffs || [];

  // 1 Zon nu
  const rad = fc?.days || [];
  const factor = calibrate(hist, rad, today);
  const radOn = (date) => rad.find((x) => x.date === date)?.rad_mj;
  const expToday = factor != null && radOn(today) != null ? radOn(today) * factor : null;
  const expTomorrow = factor != null && radOn(addDays(today, 1)) != null ? radOn(addDays(today, 1)) * factor : null;
  const rest = restOfDay(expToday, fc?.hours || [], today, now);
  const zon = {
    w: summary?.current_power_w ?? null,
    today_kwh: todayWh != null ? r1(todayWh / 1000) : null,
    rest_kwh: r1(rest),
    expected_kwh: r1(expToday),
    status: summary?.status || null,
    report_at: summary?.last_report_at || null,
    report_hm: summary?.last_report_at ? nlHourMin(summary.last_report_at) : null,
  };

  // 15 Zon in euro: geschat eigen gebruik tegen het stroomtarief, de rest na terugleverkosten
  const eur = (f) => {
    let e = 0, n = 0;
    for (const x of all.filter(f)) {
      const w = opwekWaarde(tariffFor(tariffs, x.date), x.date);
      if (w == null) continue;
      e += (x.wh / 1000) * w;
      n += 1;
    }
    return n ? r2(e) : null;
  };
  const euro = {
    today: eur((x) => x.date === today),
    month: eur((x) => x.date.startsWith(today.slice(0, 7))),
    year: eur((x) => x.date.startsWith(today.slice(0, 4))),
    tariff: opwekWaarde(tariffFor(tariffs, today), today),
    kwh_month: r1(all.filter((x) => x.date.startsWith(today.slice(0, 7))).reduce((a, x) => a + x.wh, 0) / 1000),
    kwh_year: Math.round(all.filter((x) => x.date.startsWith(today.slice(0, 4))).reduce((a, x) => a + x.wh, 0) / 1000),
  };

  // 18 Week in één blik: laatste 7 dagen, vandaag tot nu.
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((date) => {
    const wh = all.find((x) => x.date === date)?.wh ?? null;
    return { date, d: DAG[wd(date)], kwh: wh != null ? r1(wh / 1000) : null, today: date === today };
  });
  const best = last7.reduce((b, x) => (x.kwh != null && (!b || x.kwh > b.kwh) ? x : b), null);
  const week7 = { days: last7, best: best?.date || null, total_kwh: r1(last7.reduce((a, x) => a + (x.kwh || 0), 0)) };

  // 16 Zonverwachting morgen (icoon t.o.v. de beste dag van de laatste 31 dagen)
  // Vandaag = al opgewekt plus wat er nog komt, zodat het 's avonds gelijk is aan de echte opbrengst.
  const vandaag = todayWh != null && rest != null ? todayWh / 1000 + rest : expToday;
  const recentBest = Math.max(0, ...hist.slice(-31).map((x) => x.wh / 1000));
  const morgen = { date: addDays(today, 1), kwh: r1(expTomorrow), today_kwh: r1(vandaag), today_done: rest != null && rest < 0.05, icon: iconFor(expTomorrow, recentBest), ref_kwh: r1(recentBest) || null };

  // 17 Zon op en onder + daglengte
  const dOn = (date) => rad.find((x) => x.date === date);
  const len = (x) => (x?.sunrise && x?.sunset ? toMin(x.sunset) - toMin(x.sunrise) : null);
  const tday = dOn(today), yday = dOn(addDays(today, -1)), tmw = dOn(addDays(today, 1));
  const licht = tday?.sunrise ? {
    sunrise: tday.sunrise, sunset: tday.sunset, day_min: len(tday),
    delta_min: len(yday) != null ? len(tday) - len(yday) : null,
    tomorrow: tmw?.sunrise ? { sunrise: tmw.sunrise, sunset: tmw.sunset, day_min: len(tmw) } : null,
  } : null;

  if (solarOnly) return { at: now, at_hm: nlHourMin(now), zon, morgen, licht, week7 };

  // 7 Vertrek: eerstvolgende werkdag met rit (ook na het weekend) + regen rond vertrek (Open-Meteo per uur)
  const week = { ...WEEK_DEFAULT, ...(stored?.week || {}) };
  const route = process.env.GOOGLE_MAPS_API_KEY ? await getRoute().catch(() => ({})) : {};
  const travel = async (date, dest) => {
    if (!route.home || !dest || dest.home) return null;
    try { return await travelFor(route, date, week.arrive, nlTs(date, week.arrive), dest.id); } catch { return null; }
  };
  let vertrek = stored ? { none: true, reason: 'Geen werkdag met rit in de komende week.' } : { none: true, reason: 'Open de app één keer ingelogd om je werkweek te delen.' };
  let thuiswekker = null; // eerstvolgende wekker op een thuiswerkdag vóór de volgende rit; apart veld, zodat het Scriptable-script blijft werken
  const dagnaam = (i, date) => (i === 0 ? 'vandaag' : i === 1 ? 'morgen' : shortDay(date));
  for (let i = 0; stored && i < 8; i++) {
    const date = addDays(today, i);
    if (!isWorkday(week, date)) continue;
    const dest = destFor(week, date);
    if (dest?.home) {
      const wake = homeWakeOn(week, date);
      if (!thuiswekker && wake && nlTs(date, week.arrive) > now) thuiswekker = { date, day: dagnaam(i, date), wake, start: week.arrive };
      continue;
    }
    const t = await travel(date, dest);
    const p = dayPlan(week, t?.min ?? week.fallbackMin);
    if (nlTs(date, p.depart) <= now) continue;
    const hr = Number(p.depart.slice(0, 2));
    const hrs = (fc?.hours || []).filter((h) => h.t.startsWith(date) && [hr + 1, hr + 2].includes(Number(h.t.slice(11, 13))));
    vertrek = {
      date, day: dagnaam(i, date),
      wake: fromMin(toMin(p.depart) - week.wake), depart: p.depart, arrive: p.arrive, travel_min: p.travel, google: Boolean(t?.min), dest: dest?.name || null,
      rain_mm: hrs.length ? r1(Math.max(...hrs.map((h) => h.mm ?? 0))) : null,
      rain_pct: hrs.length ? Math.max(...hrs.map((h) => h.pp ?? 0)) : null,
      weer: weerOp(fc, date, toMin(p.depart) / 60), // temperatuur en weersoort bij vertrek
    };
    break;
  }

  // 20 Werkweek: ma t/m vr van deze week (in het weekend: volgende week)
  const dow = wd(today);
  const monday = addDays(today, dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow);
  const werkweek = { stored: Boolean(stored), arrive: week.arrive, days: [] };
  for (let i = 0; i < 5; i++) {
    const date = addDays(monday, i);
    const work = isWorkday(week, date);
    const dest = work ? destFor(week, date) : null;
    const row = { date, d: DAG[wd(date)], today: date === today, past: date < today, work, home: Boolean(dest?.home), dest: dest?.home ? 'Thuis' : dest?.name || null };
    if (work && dest && !dest.home) {
      const t = date >= today ? await travel(date, dest) : null;
      const p = dayPlan(week, t?.min ?? week.fallbackMin);
      Object.assign(row, { travel_min: t?.min ?? null, km: t?.km ?? null, depart: p.depart });
    }
    werkweek.days.push(row);
  }

  // 10 Afval: volgende ophaaldag (Lingewaard), alleen soorten die aan de weg gaan
  let afval;
  try {
    const a = await getAfval();
    afval = a.none ? { none: true, reason: a.reason } : afvalSummary(a.items, today);
  } catch {
    afval = { none: true, reason: 'Afvalkalender niet bereikbaar' };
  }

  // Het weer nu bij huis
  const nuUur = toMin(nlHourMin(now)) / 60;
  const nuWeer = weerOp(fc, today, nuUur);
  const weer = nuWeer && { ...nuWeer, ...minMax(fc, today), regen: regenStraks(fc, today, nuUur), dagen: weerDagen(fc, today) };

  return { at: now, at_hm: nlHourMin(now), weer, place: place?.name || null, zon, euro, week7, morgen, licht, vertrek, thuiswekker, werkweek, afval };
}

export default async function widget(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const viaToken = widgetTokenValid(req.query?.t);
    if (!viaToken && !requireRead(req, res)) return;
    const out = await buildWidgets();
    // Alleen ingelogd in de app: de link voor Scriptable (met sleutel) om te kopiëren.
    if (!viaToken && loginRequired() && isAuthed(req)) out.scriptUrl = `${origin(req)}/api/thuis/widget?t=${widgetToken()}`;
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err instanceof HttpError ? err : new HttpError(500, 'Widgetcijfers mislukten'));
  }
}

// GET /api/thuis/zon — openbaar (geen inlog), voor de Claude-widgets op de iPhone, die geen
// cookie of geheime sleutel mogen meesturen. Alleen zonnecijfers: geen woonplaats, werkweek,
// vertrektijden, bedragen of bediening. Kort gecachet aan de rand, Enphase blijft max 1x/uur.
export async function zonPublic(req, res) {
  try {
    if (req.method !== 'GET') throw new HttpError(405, 'Alleen GET');
    const out = await buildWidgets(Date.now(), { solarOnly: true });
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err instanceof HttpError ? err : new HttpError(500, 'Zoncijfers mislukten'));
  }
}
