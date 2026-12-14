// GET /api/forecast — dagelijkse instraling (MJ/m²) voor de woonplaats:
// de afgelopen 31 dagen (om te ijken op echte opbrengst) + vandaag en morgen.
// Bron: Open-Meteo (gratis, geen sleutel). Cache 1 uur in Redis.
import { getJson, setJson, sendError } from './_lib/enphase.js';
import { getSettings } from './_lib/settings.js';
import { checkAccess } from './_lib/access.js';

const CACHE_KEY = 'forecast:cache';
const MAX_AGE_MS = 60 * 60 * 1000;

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    const { place } = await getSettings();
    if (!place) return res.status(200).json({ place: null, days: [] });
    const cached = await getJson(CACHE_KEY);
    if (cached && cached.lat === place.lat && Date.now() - cached.fetched_at < MAX_AGE_MS) {
      return res.status(200).json(cached);
    }
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: place.lat,
      longitude: place.lon,
      daily: 'shortwave_radiation_sum',
      past_days: '31',
      forecast_days: '2',
      timezone: 'Europe/Amsterdam',
    });
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: `Weerdienst gaf status ${r.status}` });
    const j = await r.json();
    const days = (j.daily?.time || []).map((date, i) => ({ date, rad_mj: j.daily.shortwave_radiation_sum[i] }));
    const out = { place, lat: place.lat, days, fetched_at: Date.now() };
    await setJson(CACHE_KEY, out);
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
