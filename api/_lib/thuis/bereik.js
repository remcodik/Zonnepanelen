// GET /api/thuis/bereik — wat de auto echt haalde per % accu, met de buitentemperatuur erbij, plus de
// temperatuur nu en de komende twee dagen. De lijn en de schatting staan in src/thuis/bereik.js.
// Geeft { mode, ritten: [{ start, end, km, pct, temp }], stand (wat er gemeten is, zie _lib/bereik.js), temp: { nu, uren: [[t, °C]] } | null }.
import { getJson, setJson, sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured } from '../ha.js';
import { getSettings } from '../settings.js';
import { haUren } from '../uren.js';
import { naarRitten } from '../bereik.js';

const HOUR = 3600000;
const WEER = 'bereik:weer:v1', RITTEN = 'bereik:temp:v1';
const MAANDEN = 25;

// Temperatuur per uur bij huis: 92 dagen terug (verder gaat Open-Meteo hier niet) en 3 dagen vooruit.
async function weer(place) {
  if (!place) return null;
  const oud = await getJson(WEER);
  if (oud?.lat === place.lat && Date.now() - oud.at < HOUR) return oud;
  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({ latitude: place.lat, longitude: place.lon, hourly: 'temperature_2m', past_days: '92', forecast_days: '3', timeformat: 'unixtime', timezone: 'GMT' });
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const h = (await r.json()).hourly;
    const nieuw = { lat: place.lat, at: Date.now(), van: h.time[0] * 1000, c: h.temperature_2m };
    await setJson(WEER, nieuw);
    return nieuw;
  } catch {
    return oud?.lat === place.lat ? oud : null; // weerdienst even weg: verder met het vorige
  }
}

export default async function bereik(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  try {
    const now = Date.now();
    const w = await weer((await getSettings()).place).catch(() => null);
    const graad = (t) => { const c = w?.c[Math.floor((t - w.van) / HOUR)]; return Number.isFinite(c) ? c : null; };
    const temp = w && graad(now) != null ? { nu: graad(now), uren: Array.from({ length: 48 }, (_, i) => Math.floor(now / HOUR) * HOUR + i * HOUR).flatMap((t) => (graad(t) == null ? [] : [[t, graad(t)]])) } : null;
    if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo', ritten: [], temp });
    const { ritten, stand } = naarRitten(await haUren(MAANDEN, now), graad);
    // De temperatuur van een oude rit blijft bewaard, ook als de weerdienst zo ver niet meer teruggaat.
    const bekend = (await getJson(RITTEN)) || {};
    let nieuw = false;
    for (const r of ritten) {
      if (r.temp == null) r.temp = bekend[r.start] ?? null;
      else if (bekend[r.start] !== r.temp) { bekend[r.start] = r.temp; nieuw = true; }
    }
    if (nieuw) await setJson(RITTEN, bekend);
    return res.status(200).json({ mode: 'live', ritten: ritten.filter((r) => r.temp != null), stand, temp });
  } catch (err) {
    return sendError(res, err);
  }
}
