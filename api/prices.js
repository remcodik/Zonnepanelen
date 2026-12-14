// GET /api/prices — kale stroomprijs per uur (EPEX day-ahead, incl. btw) voor
// vandaag en morgen. Morgen komt rond 13:00 NL beschikbaar.
// Bron: EnergyZero (gratis, geen sleutel). Cache 1 uur in Redis.
import { getJson, setJson, nlDate, addDays, sendError } from './_lib/enphase.js';
import { checkAccess } from './_lib/access.js';

const MAX_AGE_MS = 60 * 60 * 1000;

// Start van een NL-datum in UTC (houdt rekening met zomer-/wintertijd).
function nlMidnightUtc(date) {
  for (const off of [1, 2]) {
    const t = new Date(`${date}T00:00:00Z`).getTime() - off * 3600000;
    const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
    if (local.startsWith(date) && local.endsWith('00')) return new Date(t);
  }
  return new Date(`${date}T00:00:00Z`);
}

async function pricesFor(date) {
  const key = `prices:${date}`;
  const cached = await getJson(key);
  if (cached && (cached.complete || Date.now() - cached.fetched_at < MAX_AGE_MS)) return cached;
  const from = nlMidnightUtc(date);
  const till = new Date(nlMidnightUtc(addDays(date, 1)).getTime() - 1);
  const url = new URL('https://api.energyzero.nl/v1/energyprices');
  url.search = new URLSearchParams({
    fromDate: from.toISOString(),
    tillDate: till.toISOString(),
    interval: '4',
    usageType: '1',
    inclBtw: 'true',
  });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`EnergyZero gaf status ${r.status}`);
  const j = await r.json();
  const hours = (j.Prices || []).map((p) => ({ t: Date.parse(p.readingDate), price: p.price }));
  const out = { date, hours, complete: hours.length >= 23, fetched_at: Date.now() };
  await setJson(key, out);
  return out;
}

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    const today = nlDate();
    const [a, b] = await Promise.allSettled([pricesFor(today), pricesFor(addDays(today, 1))]);
    if (a.status === 'rejected') return res.status(502).json({ error: a.reason.message });
    res.setHeader('Cache-Control', 'private, max-age=600');
    return res.status(200).json({
      today: a.value,
      tomorrow: b.status === 'fulfilled' ? b.value : { date: addDays(today, 1), hours: [] },
    });
  } catch (err) {
    return sendError(res, err);
  }
}
