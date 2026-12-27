// GET /api/thuis/dag — vermogen van vandaag per 5 minuten (zon, net, auto) uit de
// statistieken van Home Assistant, voor de horizon op het Dag-scherm.
// Geeft { mode: 'live', start, step, zon: [W|null], net: [...], auto: [...] };
// index i = gemiddelde vanaf start + i × step minuten.
import { sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, haStatistics } from '../ha.js';
import { POWER, DEVICES } from '../thuis-config.js';
import { laadNu } from '../verbruik.js';
import { nlParts, nlMidnightUtc } from '../nltime.js';

const STEP = 5;

// Statistiek-regels naar vaste vakjes; een vakje zonder meting blijft null.
export function toSlots(rows, start, now) {
  const out = Array(Math.max(0, Math.ceil((now - start) / (STEP * 60000)))).fill(null);
  for (const r of rows || []) {
    const i = Math.round((r.start - start) / (STEP * 60000));
    if (i >= 0 && i < out.length && Number.isFinite(r.mean)) out[i] = Math.round(r.mean);
  }
  return out;
}

// Staat Home Assistant stil, dan herhaalt de statistiek de laatste waarde: het vak is dan precies vlak.
// De slimme meter schommelt altijd, dus een vlak vak bij het net is geen meting; ook zon en auto niet.
const vlak = (r) => r.min != null && r.min === r.max;
const ZON_VAKKEN = 6; // de omvormer geeft overdag nooit een half uur exact hetzelfde vermogen
export function echteRijen(zon, net, ...rest) {
  const dicht = new Set((net || []).filter(vlak).map((r) => r.start));
  let reeks = [];
  const sluit = () => { if (reeks.length >= ZON_VAKKEN) reeks.forEach((r) => stil.add(r.start)); reeks = []; };
  const stil = new Set();
  for (const r of zon || []) {
    if (reeks.length && !(vlak(r) && r.max === reeks[0].max)) sluit();
    if (vlak(r) && r.max > 0) reeks.push(r);
  }
  sluit();
  const open = (rijen) => (rijen || []).filter((r) => !dicht.has(r.start));
  return [open(zon).filter((r) => !stil.has(r.start)), open(net), ...rest.map(open)];
}

// Zon, net en auto in W per 5 minuten vanaf start. Ook gebruikt om een beurt van een apparaat te meten.
export async function vermogen5(start, now) {
  const ids = [POWER.zon, POWER.net, POWER.auto, DEVICES.skoda.power];
  const st = await haStatistics(ids, start, now, { period: '5minute', type: ['mean', 'min', 'max'], units: { power: 'W' } });
  const [zon, net, paal, gemeld] = echteRijen(...ids.map((e) => st[e])).map((rijen) => toSlots(rijen, start, now));
  // Geen paalmeting: het vermogen dat de auto meldt, zolang de meter het ook ziet (anders laadt hij elders).
  const auto = paal.some((w) => w != null) ? paal : gemeld.map((w, i) => (w == null || net[i] == null ? null : laadNu({ totaal: (zon[i] ?? 0) + net[i], laadW: w }).w));
  return { zon, net, auto };
}

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo' });
  try {
    const now = Date.now();
    const start = nlMidnightUtc(nlParts(now).date).getTime();
    const { zon, net, auto } = await vermogen5(start, now);
    return res.status(200).json({ mode: 'live', start, step: STEP, zon, net, auto });
  } catch (err) {
    return sendError(res, err);
  }
}
