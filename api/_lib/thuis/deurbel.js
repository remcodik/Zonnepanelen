// GET /api/thuis/deurbel — aanbellen en beweging van de afgelopen 7 dagen, nieuwste eerst:
// { aangebeld: [ms], beweging: [ms], sinds: ms } (sinds = vanaf wanneer Home Assistant iets van de deurbel weet).
// Bron: de geschiedenis van Home Assistant (bewaart ongeveer 10 dagen).
import { sendError, nlDate, addDays } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { DEVICES } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';
import { nlMidnightUtc } from '../nltime.js';

const DAGEN = 7;
const ZELFDE_MS = 90000; // het event en "Laatste activiteit" melden hetzelfde met een klein tijdsverschil

// hist = lijsten uit /api/history/period; ids = de namen in HA.
export function historieUit(hist, ids, vanaf) {
  const uit = { aangebeld: [], beweging: [] };
  let sinds = null;
  for (const rij of hist || []) {
    const id = rij[0]?.entity_id; // alleen de eerste rij heeft altijd een naam
    if (id === ids.ding) sinds = Math.max(vanaf, Date.parse(rij[0].last_changed) || vanaf);
    for (const s of rij) {
      const t = Date.parse(s.state);
      if (!(t >= vanaf)) continue;
      const soort = id === ids.act ? s.attributes?.category : null;
      if (id === ids.ding || soort === 'ding') uit.aangebeld.push(t);
      else if (id === ids.beweging || soort === 'motion') uit.beweging.push(t);
    }
  }
  for (const k of Object.keys(uit)) {
    uit[k] = uit[k].sort((a, b) => b - a).reduce((l, t) => (l.length && l.at(-1) - t <= ZELFDE_MS ? l : [...l, t]), []);
  }
  return { ...uit, sinds };
}

export default async function deurbel(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo', aangebeld: [], beweging: [], sinds: null });
  try {
    const map = await getMap();
    const B = DEVICES.deurbel;
    const ids = { ding: toActual(map, B.ding), beweging: toActual(map, B.beweging), act: toActual(map, B.activiteit) };
    const vanaf = nlMidnightUtc(addDays(nlDate(), 1 - DAGEN)).getTime(); // hele dagen, vandaag meegeteld
    const hist = await haFetch(`/api/history/period/${new Date(vanaf).toISOString()}?end_time=${encodeURIComponent(new Date().toISOString())}&filter_entity_id=${encodeURIComponent(Object.values(ids).join(','))}`);
    return res.status(200).json({ mode: 'live', ...historieUit(hist, ids, vanaf) });
  } catch (err) {
    return sendError(res, err);
  }
}
