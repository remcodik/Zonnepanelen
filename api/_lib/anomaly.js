// Pure functies (ook gebruikt door de pagina): verdacht lage dagopbrengst.
// Regel: opbrengst < 10% van de mediaan van de 14 dagen ervoor, terwijl die
// mediaan minstens 0,3 kWh is (anders zegt het niets, bv. hartje winter).
// Sneeuw op de panelen kan ook een melding geven.
export const LOW_FACTOR = 0.1;
export const MIN_MEDIAN_WH = 300;

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// days: [{date, wh}] gesorteerd; date: 'YYYY-MM-DD'.
// Geeft null (niks aan de hand) of { date, wh, median_wh, reason }.
export function checkDay(days, date) {
  const idx = days.findIndex((d) => d.date === date);
  const before = (idx === -1 ? days.filter((d) => d.date < date) : days.slice(0, idx)).slice(-14);
  const med = median(before.map((d) => d.wh));
  if (before.length < 7 || med < MIN_MEDIAN_WH) return null;
  if (idx === -1) return { date, wh: null, median_wh: med, reason: 'geen data' };
  const wh = days[idx].wh;
  if (wh < LOW_FACTOR * med) return { date, wh, median_wh: med, reason: 'laag' };
  return null;
}

// Zelfde maand in eerdere jaren, totaal en tot en met dezelfde dag.
// today: 'YYYY-MM-DD'. all: [{date, wh}] inclusief vandaag.
export function yearOverYear(all, today) {
  const [y, m, d] = today.split('-');
  const byYear = {};
  for (const x of all) {
    const [xy, xm, xd] = x.date.split('-');
    if (xm !== m) continue;
    const r = (byYear[xy] ||= { year: Number(xy), total_wh: 0, to_date_wh: 0, days: 0 });
    r.total_wh += x.wh;
    r.days += 1;
    if (xd <= d) r.to_date_wh += x.wh;
  }
  return Object.values(byYear)
    .filter((r) => r.year <= Number(y))
    .sort((a, b) => b.year - a.year);
}
