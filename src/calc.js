// Rekenhulpen voor de Thuis-app.
export const SALDERING_END = "2027-01-01";

export function tariffFor(tariffs, date) {
  let t = null;
  for (const x of tariffs || []) if (x.from <= date) t = x;
  return t;
}

// Waarde van zonnestroom in euro's. Tot 2027 (saldering) telt elke kWh tegen
// het stroomtarief. Vanaf 2027 is dat een bovengrens: zonder HomeWizard weten
// we niet hoeveel er teruggeleverd is.
export function euroValue(days, tariffs) {
  let eur = 0;
  let covered = 0;
  for (const d of days) {
    const t = tariffFor(tariffs, d.date);
    if (t?.stroom == null) continue;
    eur += (d.wh / 1000) * t.stroom;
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
