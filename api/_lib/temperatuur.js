// Gemiddelde buitentemperatuur per dag (Open-Meteo), voor gas tegen temperatuur.
// Hash temp:v1 per NL-datum; hooguit twee keer per dag bijgewerkt, 92 dagen terug.
import { redis, nlDate } from './enphase.js';

const KEY = 'temp:v1', AT = 'temp:v1:at';

export async function dagTemperaturen(place) {
  if (!place) return {};
  const at = Number(await redis(['GET', AT])) || 0;
  if (Date.now() - at > 12 * 3600000) {
    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({ latitude: place.lat, longitude: place.lon, daily: 'temperature_2m_mean', past_days: at ? '7' : '92', forecast_days: '1', timezone: 'Europe/Amsterdam' });
      const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
      const d = r.ok ? (await r.json()).daily : null;
      const vandaag = nlDate();
      const velden = (d?.time || []).flatMap((date, i) => (date < vandaag && Number.isFinite(d.temperature_2m_mean?.[i]) ? [date, String(d.temperature_2m_mean[i])] : []));
      if (velden.length) {
        await redis(['HSET', KEY, ...velden]);
        await redis(['SET', AT, String(Date.now())]);
      }
    } catch { /* weerdienst even weg: verder met wat er al is */ }
  }
  const flat = (await redis(['HGETALL', KEY])) || [];
  const out = {};
  for (let i = 0; i < flat.length; i += 2) out[flat[i]] = Number(flat[i + 1]);
  return out;
}
