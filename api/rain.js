// GET /api/rain — regen voor de komende 2 uur op de woonplaats, per 5 min.
// Bron: Buienradar (gratis, geen sleutel). Cache 5 minuten in Redis.
// Waarde 0-255 -> mm/u = 10^((waarde-109)/32).
import { getJson, setJson, sendError } from './_lib/enphase.js';
import { getSettings } from './_lib/settings.js';
import { checkAccess } from './_lib/access.js';

const MAX_AGE_MS = 5 * 60 * 1000;

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    const { place } = await getSettings();
    if (!place) return res.status(200).json({ place: null, points: [] });
    const key = 'rain:cache';
    const cached = await getJson(key);
    if (cached && cached.lat === place.lat && Date.now() - cached.fetched_at < MAX_AGE_MS) return res.status(200).json(cached);
    const url = `https://gpsgadget.buienradar.nl/data/raintext/?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return res.status(502).json({ error: `Buienradar gaf status ${r.status}` });
    const text = await r.text();
    const points = text
      .trim()
      .split(/\r?\n/)
      .map((line) => {
        const [v, t] = line.split('|');
        const n = Number(v);
        return { t: t?.trim(), mm: n > 0 ? Math.round(Math.pow(10, (n - 109) / 32) * 10) / 10 : 0 };
      })
      .filter((p) => p.t);
    const out = { place: place.name, lat: place.lat, points, fetched_at: Date.now() };
    await setJson(key, out);
    res.setHeader('Cache-Control', 'private, max-age=120');
    return res.status(200).json(out);
  } catch (err) {
    return sendError(res, err);
  }
}
