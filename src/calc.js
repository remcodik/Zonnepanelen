// Rekenhulpen voor de Thuis-app.
import { opwekWaarde } from "../api/_lib/zonprijs.js";
export { SALDERING_END, EIGEN_DEEL, zonWaarde, opwekWaarde } from "../api/_lib/zonprijs.js";

export function tariffFor(tariffs, date) {
  let t = null;
  for (const x of tariffs || []) if (x.from <= date) t = x;
  return t;
}

// Waarde van zonnestroom in euro's: een deel zelf gebruikt (30% als het echte deel onbekend is), de rest teruggeleverd.
export function euroValue(days, tariffs, deel) {
  let eur = 0;
  let covered = 0;
  for (const d of days) {
    const w = opwekWaarde(tariffFor(tariffs, d.date), d.date, deel);
    if (w == null) continue;
    eur += (d.wh / 1000) * w;
    covered += 1;
  }
  return { eur, covered, total: days.length };
}

// Verwachte kWh = instraling (MJ/m²) × factor, geijkt op de afgelopen weken.
export function calibrate(history, radDays, today) {
  const prod = Object.fromEntries(history.map((d) => [d.date, d.wh / 1000]));
  let p = 0;
  let r = 0;
  let n = 0;
  for (const d of radDays) {
    if (d.date >= today || d.rad_mj == null || !(prod[d.date] > 0)) continue;
    p += prod[d.date];
    r += d.rad_mj;
    n += 1;
  }
  return n >= 7 && r > 0 ? p / r : null;
}

export const eur = (v, d = 2) =>
  v == null ? "–" : `€ ${v.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
