// GET /api/travel?arrive=07:30&q=2026-12-16:<placeId>,2026-12-17:<placeId>
// Rijtijd thuis -> werk per werkdag, met het verwachte verkeer op dat tijdstip (Google Routes API).
// Het thuisadres blijft op de server; het antwoord bevat alleen minuten en km.
import { sendError, HttpError } from './_lib/enphase.js';
import { getRoute, travelFor } from './_lib/route.js';
import { checkAccess } from './_lib/access.js';

// NL-tijd (YYYY-MM-DD + HH:MM) naar ms, met zomer-/wintertijd.
export function nlTs(date, hhmm) {
  for (const off of [1, 2]) {
    const ts = Date.parse(`${date}T${hhmm}:00Z`) - off * 3600000;
    const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(ts);
    if (Number(h) === Number(hhmm.slice(0, 2))) return ts;
  }
  return Date.parse(`${date}T${hhmm}:00Z`);
}

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    const route = await getRoute();
    if (!process.env.GOOGLE_MAPS_API_KEY || !route.home) {
      return res.status(200).json({ configured: false, missing: [!process.env.GOOGLE_MAPS_API_KEY && 'GOOGLE_MAPS_API_KEY', !route.home && 'thuisadres'].filter(Boolean), days: [] });
    }
    const arrive = String(req.query?.arrive || '07:30');
    if (!/^\d{2}:\d{2}$/.test(arrive)) throw new HttpError(400, 'arrive moet HH:MM zijn');
    const days = String(req.query?.q || '')
      .split(',')
      .map((x) => /^(\d{4}-\d{2}-\d{2}):([\w-]{10,300})$/.exec(x))
      .filter(Boolean)
      .slice(0, 5);
    const out = [];
    for (const [, date, placeId] of days) {
      try {
        const t = await travelFor(route, date, arrive, nlTs(date, arrive), placeId);
        if (t) out.push({ date, min: t.min, staticMin: t.staticMin, km: t.km, at: t.at });
      } catch (err) {
        out.push({ date, error: err.message });
      }
    }
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).json({ configured: true, arrive, days: out });
  } catch (err) {
    return sendError(res, err);
  }
}
