// Verbruiksdoelen: controle van de invoer en het gasdoel per dag. Puur rekenwerk, gedeeld door server en app.
// De doelen zelf staan niet in de code: die vult de bewoner in en ze staan achter de inlog (Redis thuis:doelen).

// veld: [laagste, hoogste, decimalen]
// warm = m³ gas in een zomermaand, dus bijna alleen warm water: geen doel, wel nodig om gas te verdelen.
export const DOELEN = { huis: [0.5, 100, 1], sluip: [10, 3000, 0], gas: [10, 10000, 0], warm: [0, 200, 2] };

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
export const WARM_WATER = 0.2; // aanname zolang er geen zomermaand is ingevuld: dit deel van het gas is warm water, gelijk over het jaar verdeeld
const WEGING = [1.1, 1.1, 1, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 1, 1.1, 1.1];

const koude = (date, temp) => (Math.max(0, 18 - temp) * WEGING[Number(date.slice(5, 7)) - 1]) / NORMAAL;
export const jaardeel = (date, temp, ww = WARM_WATER) => ww / 365 + (1 - ww) * koude(date, temp);

// Wat het gemeten gas betekent voor een heel jaar met normaal weer. dagen: [{ date, m3, temp, vol }], hooguit het laatste jaar.
export const GAS_MIN = 7;
const bruikbaar = (dagen) => dagen.filter((d) => d.vol && d.temp != null).slice(-365);

// Welk deel van het jaargas warm water is, uit een eigen zomermaand (m³). Twaalf zulke maanden is het warme water van een jaar;
// wat er in de gemeten dagen overblijft is verwarming. Geen zomermaand of te weinig gemeten: de aanname hierboven.
export function warmDeel(dagen, zomer) {
  const l = bruikbaar(dagen);
  if (zomer == null || l.length < GAS_MIN) return WARM_WATER;
  const water = zomer * 12, koud = l.reduce((n, d) => n + koude(d.date, d.temp), 0);
  const stook = koud > 0 ? (l.reduce((n, d) => n + d.m3, 0) - (water * l.length) / 365) / koud : 0;
  return stook > 0 ? water / (water + stook) : WARM_WATER;
}

export function gasPrognose(dagen, ww) {
  const l = bruikbaar(dagen);
  if (l.length < GAS_MIN) return { nodig: GAS_MIN - l.length };
  const m3 = l.reduce((n, d) => n + d.m3, 0), deel = l.reduce((n, d) => n + jaardeel(d.date, d.temp, ww), 0);
  return { jaar: m3 / deel, m3, deel, n: l.length };
}
