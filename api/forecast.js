// GET /api/forecast — instraling per dag en per uur, neerslag per uur en zonsop/-onder
// voor de woonplaats. Zie _lib/forecast.js.
import { sendError } from './_lib/enphase.js';
import { getSettings } from './_lib/settings.js';
import { requireRead } from './_lib/auth.js';
import { loadForecast } from './_lib/forecast.js';

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  try {
    const { place } = await getSettings();
    if (!place) return res.status(200).json({ place: null, days: [] });
    const out = await loadForecast(place);
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
