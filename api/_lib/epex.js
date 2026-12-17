// EPEX day-ahead per uur, per NL-maand, EXCL. btw (€/kWh). Bron: EnergyZero.
// Hele maanden blijven in Redis staan (epex:YYYY-MM); de lopende maand 1 uur.
import { getJson, setJson, HttpError } from './enphase.js';
import { monthRange } from './nltime.js';

const HOUR = 3600000;

async function fetchRange(from, till) {
  const url = new URL('https://api.energyzero.nl/v1/energyprices');
  url.search = new URLSearchParams({
    fromDate: new Date(from).toISOString(),
    tillDate: new Date(till - 1).toISOString(),
    interval: '4',
    usageType: '1',
    inclBtw: 'false',
  });
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new HttpError(502, `EnergyZero gaf status ${r.status}`);
  const j = await r.json();
  return (j.Prices || []).map((p) => [Date.parse(p.readingDate), p.price]);
}

// { hours: { [uurstart ms]: prijs }, complete }
export async function epexMonth(ym, now = Date.now()) {
  const key = `epex:${ym}`;
  const cached = await getJson(key);
  if (cached && (cached.complete || now - cached.fetched_at < HOUR)) return cached;
  const [start, end] = monthRange(ym);
  const till = Math.min(end, Math.floor(now / HOUR) * HOUR + 48 * HOUR);
  if (till <= start) return { hours: {}, complete: false };
  let list = await fetchRange(start, till);
  const want = Math.round((till - start) / HOUR);
  // Mocht EnergyZero een hele maand in één keer inkorten: per week opnieuw.
  if (list.length < want * 0.9) {
    const parts = [];
    for (let a = start; a < till; a += 7 * 24 * HOUR) parts.push(fetchRange(a, Math.min(till, a + 7 * 24 * HOUR)));
    list = (await Promise.all(parts)).flat();
  }
  const hours = {};
  for (const [t, p] of list) if (t >= start && t < end && Number.isFinite(p)) hours[Math.floor(t / HOUR) * HOUR] = p;
  const out = { hours, complete: end <= now && Object.keys(hours).length >= want * 0.98, fetched_at: now };
  await setJson(key, out);
  return out;
}
