// GET    /api/thuis/sessions?from=YYYY-MM-DD&to=YYYY-MM-DD — laadsessies (nieuwste eerst)
// POST   { sessions: [...] } — sessies importeren (bv. E-Flux-export), alleen ingelogd; dubbele starttijden worden samengevoegd
// DELETE — geïmporteerde sessies wissen, alleen ingelogd
// Elke sessie krijgt sun (kWh eigen zon) en sunQ: 'gemeten' (HomeWizard-meter per uur) of 'geschat'
// (Enphase-dagopbrengst en een gemiddeld huis).
// Bron: 'import' (Redis thuis:sessions) zodra er iets geïmporteerd is, aangevuld met beurten die uit de metingen van
// Home Assistant zijn afgeleid (source 'ha', geschat, _lib/laadbeurten.js). Alleen 'ha' zonder import.
// 'demo' is er alleen als er geen Home Assistant is ingesteld. sinds = eerste dag met metingen, fout = HA gaf niets.
import { getJson, setJson, getDaily, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { haConfigured } from '../ha.js';
import { haHours } from '../meter.js';
import { nlParts } from '../nltime.js';
import { sunSplit } from '../dynamisch.js';
import { haBeurten, voegSamen } from '../laadbeurten.js';

const KEY = 'thuis:sessions';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX = 3000;

// Voorbeeld: avond- en weekendsessies van de afgelopen 14 maanden, vast patroon (zelfde bij elke aanroep).
export function demoSessions(now = Date.now()) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = [];
  const day = 86400000;
  const start0 = Math.floor(now / day) * day - 420 * day;
  for (let t = start0; t < now - day; t += day) {
    const wd = new Date(t).getUTCDay();
    const p = wd === 0 || wd === 6 ? 0.28 : 0.42;
    if (rnd() > p) continue;
    const h = wd === 0 || wd === 6 ? 10 + rnd() * 5 : 17 + rnd() * 2.5;
    const start = t + Math.round(h * 60) * 60000 - 3600000; // ~NL-tijd
    const kwh = Math.round((6 + rnd() * 30) * 100) / 100;
    const kw = 10.2 + rnd() * 0.8;
    const end = start + Math.round((kwh / kw) * 60 + 4) * 60000;
    out.push({ id: `d${start}`, start, end, kwh, source: 'demo' });
  }
  return out.reverse();
}

export function cleanSessions(list) {
  if (!Array.isArray(list)) throw new HttpError(400, 'sessions moet een lijst zijn');
  return list
    .map((s) => {
      const start = Number(s.start), end = Number(s.end), kwh = Number(s.kwh);
      if (!Number.isFinite(start) || start < Date.UTC(2015, 0, 1) || start > Date.now() + 86400000) return null;
      if (!Number.isFinite(kwh) || kwh <= 0 || kwh > 200) return null;
      const cost = Number(s.cost);
      return {
        id: `i${start}`,
        start,
        end: Number.isFinite(end) && end > start && end - start < 7 * 86400000 ? end : null,
        kwh: Math.round(kwh * 1000) / 1000,
        cost: Number.isFinite(cost) && cost >= 0 && cost < 10000 ? Math.round(cost * 100) / 100 : null,
        card: s.card ? String(s.card).slice(0, 40) : null,
        source: 'import',
      };
    })
    .filter(Boolean);
}

const nlDay = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(ts);

// Zon/net per sessie. Meteruren alleen bij echte sessies: voorbeeldsessies horen niet bij echte metingen.
async function withSun(all, list, source) {
  const daily = await getDaily().catch(() => ({ days: [] }));
  const solar = Object.fromEntries(daily.days.map((d) => [d.date, d.wh]));
  let imp = new Map();
  if (source !== 'demo' && haConfigured()) {
    const months = [...new Set(list.flatMap((s) => [s.start, s.end || s.start]).map((t) => nlParts(t).date.slice(0, 7)))].sort();
    let timer;
    const tooSlow = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('traag')), 6000); });
    try {
      if (months.length) imp = new Map((await Promise.race([haHours(months, Date.now()), tooSlow])).flat().map((h) => [h.t, h.imp]));
    } catch { /* Home Assistant onbereikbaar: dan de schatting */ } finally { clearTimeout(timer); }
  }
  return sunSplit(all, list, imp, solar);
}

export default async function sessions(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const authed = loginRequired() && isAuthed(req);
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      const stored = (await getJson(KEY)) || [];
      const live = haConfigured() && loginRequired();
      let ha = { sinds: null, sessions: [] }, fout = null;
      if (live) try { ha = await haBeurten(stored, Date.now()); } catch (err) { fout = err.message; }
      const source = stored.length ? 'import' : live ? 'ha' : 'demo';
      const all = source === 'demo' ? demoSessions() : voegSamen(stored, ha.sessions);
      let list = all;
      const from = DATE.test(req.query?.from || '') ? req.query.from : null;
      const to = DATE.test(req.query?.to || '') ? req.query.to : null;
      if (from || to) list = list.filter((s) => { const d = nlDay(s.start); return (!from || d >= from) && (!to || d <= to); });
      const first = all.at(-1);
      return res.status(200).json({ source, canImport: authed, first: first ? nlDay(first.start) : null, sinds: ha.sinds ? nlDay(ha.sinds) : null, fout, sessions: await withSun(all, list, source) });
    }
    if (!authed) throw new HttpError(403, 'Importeren kan alleen ingelogd');
    if (req.method === 'DELETE') {
      await setJson(KEY, []);
      return res.status(200).json({ ok: true, count: 0 });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const incoming = cleanSessions(body.sessions);
    if (!incoming.length) throw new HttpError(400, 'Geen bruikbare sessies gevonden');
    const byId = new Map(((await getJson(KEY)) || []).map((s) => [s.id, s]));
    let added = 0;
    for (const s of incoming) { if (!byId.has(s.id)) added++; byId.set(s.id, s); }
    const all = [...byId.values()].sort((a, b) => b.start - a.start).slice(0, MAX);
    await setJson(KEY, all);
    return res.status(200).json({ ok: true, added, count: all.length });
  } catch (err) {
    return sendError(res, err);
  }
}
