// Thuisadres (privé: nooit via een GET teruggegeven) + Google Routes-reistijd naar een
// bestemming per dag (Google place-id, gekozen via /api/thuis/places).
import { redis, getJson, setJson, HttpError } from './enphase.js';

const KEY = 'settings:route';
const MONTH_CAP = 3000; // ruim onder de 5.000 gratis "Compute Routes Pro"-calls per maand

export async function getRoute() {
  return (await getJson(KEY)) || { home: null };
}

// Lege waarde = ongewijzigd laten; "-" = wissen.
export async function saveRoute({ home }) {
  const cur = await getRoute();
  const pick = (v, old) => {
    if (v == null || String(v).trim() === '') return old;
    const s = String(v).trim();
    if (s === '-') return null;
    if (s.length > 200) throw new HttpError(400, 'Adres is te lang');
    return s;
  };
  const next = { home: pick(home, cur.home) };
  if (next.home !== cur.home) {
    await setJson(KEY, next);
    const keys = await redis(['KEYS', 'travel:day:*']);
    if (keys?.length) await redis(['DEL', ...keys]);
  }
  return { home: Boolean(next.home) };
}

export async function routeStatus() {
  const r = await getRoute();
  return { home: Boolean(r.home), google: Boolean(process.env.GOOGLE_MAPS_API_KEY) };
}

// Hoe lang een uitkomst geldig blijft: hoe dichter bij vertrek, hoe vaker verversen.
export function maxAge(departTs, now = Date.now()) {
  const h = (departTs - now) / 3600000;
  if (h < 0) return Infinity; // vertrek voorbij: bewaren zoals het was
  if (h < 2) return 15 * 60000;
  if (h < 30) return 3 * 3600000;
  return 12 * 3600000;
}

export async function underCap(kind = 'travel') {
  const month = new Date().toISOString().slice(0, 7);
  const k = `${kind}:calls:${month}`;
  const n = await redis(['INCR', k]);
  if (n === 1) await redis(['EXPIRE', k, String(40 * 86400)]);
  return n <= MONTH_CAP;
}

// Eén Google-call: rijtijd met verwacht verkeer bij vertrek op departTs.
export async function googleDuration(home, placeId, departTs, fetchImpl = fetch) {
  const body = {
    origin: { address: home },
    destination: { placeId },
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_AWARE',
    languageCode: 'nl-NL',
    units: 'METRIC',
  };
  if (departTs > Date.now() + 60000) body.departureTime = new Date(departTs).toISOString();
  const r = await fetchImpl('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': process.env.GOOGLE_MAPS_API_KEY,
      'X-Goog-FieldMask': 'routes.duration,routes.staticDuration,routes.distanceMeters',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, `Google Routes: ${data.error?.message || r.status}`);
  const route = data.routes?.[0];
  if (!route) throw new HttpError(502, 'Google vond geen route tussen thuis en werk');
  const sec = (s) => Number(String(s || '0').replace('s', ''));
  return { min: Math.ceil(sec(route.duration) / 60), staticMin: Math.ceil(sec(route.staticDuration) / 60), km: Math.round((route.distanceMeters || 0) / 100) / 10 };
}

// Reistijd voor één werkdag met aankomst `arrive` (NL-tijd). Gecachet per dag+aankomst.
// arriveTs: aankomstmoment in ms. De vertrektijd schatten we met de vorige uitkomst.
export async function travelFor(route, date, arrive, arriveTs, placeId, fetchImpl) {
  const key = `travel:day:${date}:${arrive}:${placeId}`;
  const cached = await getJson(key);
  const guessMin = cached?.min ?? 30;
  const departTs = arriveTs - (guessMin + 10) * 60000;
  if (cached && Date.now() - cached.at < maxAge(departTs)) return { ...cached, cached: true };
  if (departTs < Date.now() - 3600000) return cached ? { ...cached, cached: true } : null; // dag al voorbij
  if (!(await underCap())) return cached ? { ...cached, cached: true, capped: true } : null;
  const g = await googleDuration(route.home, placeId, departTs, fetchImpl);
  const out = { date, arrive, ...g, departAt: departTs, at: Date.now() };
  await setJson(key, out);
  await redis(['EXPIRE', key, String(8 * 86400)]);
  return out;
}
