// Open-Meteo voor de woonplaats: instraling per dag (31 dagen terug om te ijken op de
// echte opbrengst, plus een week vooruit), per uur instraling, neerslag,
// temperatuur en weersoort, en zonsop- en ondergang. Gratis, geen sleutel. Cache 1 uur in Redis.
import { getJson, setJson, HttpError } from './enphase.js';

const CACHE_KEY = 'forecast:cache:v3';
const VOORUIT = 7; // vandaag en zes dagen verder
const MAX_AGE_MS = 60 * 60 * 1000;

export async function loadForecast(place) {
  const cached = await getJson(CACHE_KEY);
  if (cached && cached.lat === place.lat && Date.now() - cached.fetched_at < MAX_AGE_MS) return cached;
  try {
    return await ophalen(place);
  } catch (err) {
    // Weerdienst even weg of traag: liever de vorige verwachting (die loopt een week vooruit) dan een fout.
    if (cached && cached.lat === place.lat && Date.now() - cached.fetched_at < 24 * MAX_AGE_MS) return cached;
    throw err;
  }
}

async function haal(url) {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(5000) });
  } catch {
    return fetch(url, { signal: AbortSignal.timeout(5000) }); // één keer opnieuw
  }
}

async function ophalen(place) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: place.lat,
    longitude: place.lon,
    daily: 'shortwave_radiation_sum,sunrise,sunset',
    hourly: 'shortwave_radiation,precipitation,precipitation_probability,temperature_2m,weather_code',
    past_days: '31',
    forecast_days: String(VOORUIT),
    timezone: 'Europe/Amsterdam',
  });
  const r = await haal(url);
  if (!r.ok) throw new HttpError(502, `weerdienst gaf status ${r.status}`);
  const j = await r.json();
  const dl = j.daily || {};
  const hm = (s) => (typeof s === 'string' ? s.slice(11, 16) : null);
  const days = (dl.time || []).map((date, i) => ({ date, rad_mj: dl.shortwave_radiation_sum[i], sunrise: hm(dl.sunrise?.[i]), sunset: hm(dl.sunset?.[i]) }));
  // Uurwaarden alleen vanaf vandaag. Tijden zijn NL-lokale tijd ('YYYY-MM-DDTHH:00');
  // instraling = gemiddelde over het voorgaande uur, neerslag = som over het voorgaande uur.
  const today = days[days.length - VOORUIT]?.date;
  const H = j.hourly || {};
  const hours = (H.time || [])
    .map((t, i) => ({ t, w: H.shortwave_radiation[i], mm: H.precipitation?.[i] ?? null, pp: H.precipitation_probability?.[i] ?? null, c: H.temperature_2m?.[i] ?? null, code: H.weather_code?.[i] ?? null }))
    .filter((h) => today && h.t >= today);
  const out = { place, lat: place.lat, days, hours, fetched_at: Date.now() };
  await setJson(CACHE_KEY, out);
  return out;
}
