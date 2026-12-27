// GET /api/thuis/leren — verbruik per apparaat afleiden uit de sprong in het
// woningverbruik op het moment dat Home Assistant zegt dat een apparaat aan gaat.
// Per keer dat het apparaat aan stond:
//   basis  = mediaan woningverbruik in de 10 min ervoor
//   tijdens = tijdgewogen gemiddelde zolang het apparaat aan staat
//   extra  = tijdens − basis  (W),  kWh = extra × duur
// Per apparaat de mediaan over de laatste 14 dagen. Betrouwbaar bij grote
// verbruikers (vaatwasser, kookplaat); bij kleine (tv, Roomba) of als er veel
// tegelijk aan gaat, valt het weg in de ruis: dan zeggen we dat ook.
import { sendError, redis } from '../enphase.js';
import { requireRead } from '../auth.js';
import { haConfigured, haFetch, discoverDevices } from '../ha.js';
import { POWER } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';

const DAYS = 14, PRE_MS = 10 * 60000, KEY = 'verbruik:leren:v1', TTL = 6 * 3600;
const ON_RE = /^(run|running|on|playing|cleaning|actief|active)$/i; // hele woord: "inactive" is uit;
const isOn = (st) => ON_RE.test(String(st).split('.').pop());

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// Tijdgewogen gemiddelde van een stapreeks [{t, v}] tussen a en b.
function avgBetween(series, a, b) {
  let sum = 0, dur = 0;
  for (let i = 0; i < series.length; i++) {
    const t0 = Math.max(a, series[i].t), t1 = Math.min(b, series[i + 1]?.t ?? b);
    if (t1 > t0) { sum += series[i].v * (t1 - t0); dur += t1 - t0; }
  }
  return dur ? sum / dur : null;
}

export function learnRuns(power, stateHist) {
  // power: [{t, v}] woningverbruik; stateHist: [{t, s}] stand van het apparaat
  const runs = [];
  for (let i = 0; i < stateHist.length; i++) {
    if (!isOn(stateHist[i].s) || (i && isOn(stateHist[i - 1].s))) continue;
    const start = stateHist[i].t;
    const endIdx = stateHist.findIndex((x, j) => j > i && !isOn(x.s));
    if (endIdx < 0) continue; // loopt nog
    const end = stateHist[endIdx].t;
    if (end - start < 2 * 60000) continue;
    const pre = power.filter((p) => p.t >= start - PRE_MS && p.t < start).map((p) => p.v);
    const base = median(pre);
    const during = avgBetween(power, start, end);
    if (base == null || during == null) continue;
    runs.push({ start, min: Math.round((end - start) / 60000), extra: Math.round(during - base) });
  }
  const ex = runs.map((r) => r.extra);
  const w = median(ex);
  const spread = ex.length > 1 ? median(ex.map((x) => Math.abs(x - w))) : null;
  const kwh = median(runs.map((r) => (Math.max(0, r.extra) * r.min) / 60000));
  // Zichtbaar = duidelijk boven de ruis van koelkast en ander schakelen.
  const ok = w != null && w >= 150 && (spread == null || spread < w * 0.5);
  return { runs: runs.length, w: w != null ? Math.round(w) : null, kwhPerRun: kwh != null ? Math.round(kwh * 100) / 100 : null, ok };
}

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured()) return res.status(200).json({ mode: 'demo', devices: {} });
  try {
    const cached = await redis(['GET', KEY]).catch(() => null);
    if (cached && !req.query.fresh) return res.status(200).json(JSON.parse(cached));
    const list = await haFetch('/api/states');
    const cands = discoverDevices(list).filter((d) => d.kind); // alleen apparaten zonder eigen meter
    const huis = toActual(await getMap(), POWER.huis);
    const since = new Date(Date.now() - DAYS * 86400000).toISOString();
    const ids = [huis, ...cands.map((c) => c.id)].join(',');
    const hist = await haFetch(`/api/history/period/${since}?filter_entity_id=${encodeURIComponent(ids)}&minimal_response&no_attributes`);
    const byId = {};
    for (const h of hist || []) if (h?.length) byId[h[0].entity_id] = h.map((x) => ({ t: Date.parse(x.last_changed), s: x.state, v: Number(x.state) }));
    const power = (byId[huis] || []).filter((p) => Number.isFinite(p.v));
    const devices = {};
    for (const c of cands) devices[c.id] = { name: c.name, ...learnRuns(power, byId[c.id] || []) };
    const out = { mode: 'live', days: DAYS, devices, at: Date.now() };
    await redis(['SET', KEY, JSON.stringify(out), 'EX', String(TTL)]).catch(() => null);
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
