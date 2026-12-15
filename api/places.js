// GET /api/places?q=bedrijfsnaam&s=<sessietoken>
// Suggesties zoals in Google Maps (Places Autocomplete, New), voorkeur rond je woonplaats.
// Geeft alleen naam, omschrijving en place-id terug; de route rekent met dat id.
import { sendError, HttpError } from './_lib/enphase.js';
import { getSettings } from './_lib/settings.js';
import { underCap } from './_lib/route.js';
import { checkAccess } from './_lib/access.js';

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    if (!process.env.GOOGLE_MAPS_API_KEY) return res.status(200).json({ configured: false, suggestions: [] });
    const q = String(req.query?.q || '').trim().slice(0, 80);
    if (q.length < 3) return res.status(200).json({ configured: true, suggestions: [] });
    if (!(await underCap('places'))) throw new HttpError(429, 'Maandlimiet zoeken bereikt');
    const { place } = await getSettings();
    const body = { input: q, languageCode: 'nl', includedRegionCodes: ['nl', 'de', 'be'] };
    const token = String(req.query?.s || '');
    if (/^[\w-]{8,64}$/.test(token)) body.sessionToken = token;
    if (place) body.locationBias = { circle: { center: { latitude: place.lat, longitude: place.lon }, radius: 50000 } };
    const r = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_MAPS_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new HttpError(502, `Google Places: ${data.error?.message || r.status}`);
    const suggestions = (data.suggestions || [])
      .map((x) => x.placePrediction)
      .filter(Boolean)
      .slice(0, 5)
      .map((p) => ({ id: p.placeId, name: p.structuredFormat?.mainText?.text || p.text?.text, sub: p.structuredFormat?.secondaryText?.text || '' }));
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.status(200).json({ configured: true, suggestions });
  } catch (err) {
    return sendError(res, err);
  }
}
