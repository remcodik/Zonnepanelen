// GET /api/thuis/dag — vermogen van vandaag per 5 minuten (zon, net, auto) uit de
// statistieken van Home Assistant, voor de horizon op het Dag-scherm.
// Geeft { mode: 'live', start, step, zon: [W|null], net: [...], auto: [...] };
// index i = gemiddelde vanaf start + i × step minuten.
import { sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, haStatistics } from '../ha.js';
import { POWER } from '../thuis-config.js';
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

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo' });
  try {
    const now = Date.now();
    const start = nlMidnightUtc(nlParts(now).date).getTime();
    const ids = [POWER.zon, POWER.net, POWER.auto];
    const st = await haStatistics(ids, start, now, { period: '5minute', type: 'mean', units: { power: 'W' } });
    const [zon, net, auto] = ids.map((e) => toSlots(st[e], start, now));
    return res.status(200).json({ mode: 'live', start, step: STEP, zon, net, auto });
  } catch (err) {
    return sendError(res, err);
  }
}
