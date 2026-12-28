// Verbruiksdoelen: controle van de invoer en het gasdoel per dag. Puur rekenwerk, gedeeld door server en app.
// De doelen zelf staan niet in de code: die vult de bewoner in en ze staan achter de inlog (Redis thuis:doelen).

// veld: [laagste, hoogste, decimalen]
export const DOELEN = { huis: [0.5, 100, 1], sluip: [10, 3000, 0], gas: [10, 10000, 0] };

// Leeg = geen doel. Geeft null bij een ongeldig getal.
export function leesDoel(veld, v) {
  if (v === '' || v == null) return { ok: true, v: null };
  const [min, max, dec] = DOELEN[veld], n = Number(String(v).trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) return { ok: false, fout: `Vul een getal in van ${String(min).replace('.', ',')} tot ${max}` };
  return { ok: true, v: Math.round(n * 10 ** dec) / 10 ** dec };
}

// Gas hangt aan het weer. Het jaardoel wordt daarom verdeeld over de dagen met gewogen graaddagen (stookgrens 18 °C):
// een koude dag mag meer kosten dan een zachte. NORMAAL = gemiddeld jaar in De Bilt, 1991-2020 (umeter.nl/over-graaddagen).
const NORMAAL = 2847;
const WARM_WATER = 0.2; // aanname: dit deel van het gas is warm water en gelijk over het jaar verdeeld
const WEGING = [1.1, 1.1, 1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1, 1.1, 1.1];

export const jaardeel = (date, temp) => WARM_WATER / 365 + ((1 - WARM_WATER) * Math.max(0, 18 - temp) * WEGING[Number(date.slice(5, 7)) - 1]) / NORMAAL;

// Wat het gemeten gas betekent voor een heel jaar met normaal weer. dagen: [{ date, m3, temp, vol }], hooguit het laatste jaar.
export const GAS_MIN = 7;
export function gasPrognose(dagen) {
  const l = dagen.filter((d) => d.vol && d.temp != null).slice(-365);
  if (l.length < GAS_MIN) return { nodig: GAS_MIN - l.length };
  const m3 = l.reduce((n, d) => n + d.m3, 0), deel = l.reduce((n, d) => n + jaardeel(d.date, d.temp), 0);
  return { jaar: m3 / deel, m3, deel, n: l.length };
}
