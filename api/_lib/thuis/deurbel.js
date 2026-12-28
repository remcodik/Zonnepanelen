// GET /api/thuis/deurbel — wanneer er de afgelopen 7 dagen is aangebeld, nieuwste eerst: { keren: [ms] }.
// Bron: de geschiedenis van Home Assistant (bewaart ongeveer 10 dagen).
import { sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { DEVICES } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';

const DAGEN = 7;
const ZELFDE_MS = 90000; // het event en "Laatste activiteit" melden dezelfde druk met een klein tijdsverschil

// hist = lijsten uit /api/history/period; dingId en actId zijn de namen in HA.
export function kerenUit(hist, dingId, actId, vanaf) {
  const tijden = [];
  for (const rij of hist || []) {
    const id = rij[0]?.entity_id; // alleen de eerste rij heeft altijd een naam
    for (const s of rij) {
      if (id !== dingId && !(id === actId && s.attributes?.category === 'ding')) continue;
      const t = Date.parse(s.state);
      if (t >= vanaf) tijden.push(t);
    }
  }
  return tijden.sort((a, b) => b - a).filter((t, i, l) => i === 0 || l[i - 1] - t > ZELFDE_MS);
}

export default async function deurbel(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo', keren: [] });
  try {
    const map = await getMap();
    const ding = toActual(map, DEVICES.deurbel.ding), act = toActual(map, DEVICES.deurbel.activiteit);
    const vanaf = Date.now() - DAGEN * 86400000;
    const hist = await haFetch(`/api/history/period/${new Date(vanaf).toISOString()}?end_time=${encodeURIComponent(new Date().toISOString())}&filter_entity_id=${encodeURIComponent(`${ding},${act}`)}`);
    return res.status(200).json({ mode: 'live', keren: kerenUit(hist, ding, act, vanaf) });
  } catch (err) {
    return sendError(res, err);
  }
}
