// Verbruik van één beurt van een apparaat zonder eigen meter (vaatwasser, wasmachine). Puur rekenwerk.
// Remco geeft aan wanneer hij het apparaat aanzet en hoe lang het draait. Per 5 minuten geldt dan:
//   huis  = zon + net − auto
//   extra = huis − normaal,  normaal = de lijn tussen het uur ervoor en het uur erna (mediaan)
// De som van extra is het verbruik van de beurt. Kookt er iemand tegelijk, dan telt dat mee: daarom
// een marge, controles op rare waarden, en per apparaat de middelste van alle goede beurten.
import { mediaan } from './verbruik.js';
import { nlParts } from './nltime.js';

export const MIN = 60000;
export const STAP = 5 * MIN;
export const RAND = 60 * MIN; // zoveel ervoor en erna bepaalt wat normaal is
export const DEFINITIEF = RAND + 10 * MIN; // zo lang na het einde is de meting compleet
export const BEWAAR = 9 * 86400000; // Home Assistant bewaart 5-minutencijfers standaard 10 dagen
export const MAX_DUUR = 8 * 60;

// duur = minuten als hij nog niets koos, max = vermogen dat het apparaat zelf niet haalt (W),
// laag/hoog = kWh waarbuiten een beurt niet geloofwaardig is. Aannames, geen gegevens van zijn apparaten.
export const APPARATEN = {
  vaat: { naam: 'Vaatwasser', duur: 210, max: 2600, laag: 0.3, hoog: 2.2 },
  was: { naam: 'Wasmachine', duur: 120, max: 2600, laag: 0.15, hoog: 2.6 },
};

const r2 = (x) => Math.round(x * 100) / 100;
const spreiding = (a, m) => (a.length ? mediaan(a.map((x) => Math.abs(x - m))) : 0);

// Losse reeksen (W, vanaf start, per 5 minuten) naar punten. Zonder net- of zonmeting geen punt;
// 's nachts meldt de omvormer soms niets, dan is de zon 0.
export function naarPunten({ start, zon, net, auto }) {
  const uit = [];
  net.forEach((n, i) => {
    const t = start + i * STAP, { hour } = nlParts(t);
    const z = zon[i] ?? (hour >= 22 || hour < 5 ? 0 : null);
    if (n == null || z == null) return;
    const a = Math.max(0, auto[i] ?? 0);
    uit.push({ t, net: n, auto: a, huis: Math.max(0, z + n - a) });
  });
  return uit;
}

// beurt: { app, start, eind }; andere: beurten van andere apparaten. Geeft null als er nog niets te zeggen is.
// let: waarom de uitkomst niet meetelt in het gemiddelde ('auto' | 'samen' | 'gat' | 'zwaar' | 'raar' | 'onrustig').
export function meetBeurt(punten, beurt, andere = [], now = Date.now()) {
  const { app, start, eind } = beurt, spec = APPARATEN[app];
  const van = Math.floor(start / STAP) * STAP, eindVak = Math.ceil(eind / STAP) * STAP;
  const nu = Math.floor(now / STAP) * STAP, tot = Math.min(eindVak, nu);
  const compleet = now >= eind + DEFINITIEF;
  if (tot <= van) return null;
  const inAndere = (t) => andere.some((b) => t + STAP > b.start && t < b.eind);
  const rustig = (a, b) => punten.filter((p) => p.t >= a && p.t < b && p.auto < 100 && !inAndere(p.t)).map((p) => p.huis);
  const voor = rustig(van - RAND, van), na = nu >= eindVak ? rustig(eindVak, eindVak + RAND) : [];
  const mV = voor.length >= 4 ? mediaan(voor) : null, mN = na.length >= 4 ? mediaan(na) : null;
  const tijdens = punten.filter((p) => p.t >= van && p.t < tot);
  const beeld = punten.filter((p) => p.t >= van - RAND && p.t < eindVak + RAND);
  const basisVoor = mV ?? mN, basisNa = mN ?? mV;
  const leeg = { start, eind, compleet, kwh: null, marge: null, net: null, let: [inAndere(van) || inAndere(tot - STAP) ? 'samen' : 'gat'], beeld: null };
  if (basisVoor == null || !tijdens.length) return leeg;

  const normaal = (t) => basisVoor + (basisNa - basisVoor) * Math.min(1, Math.max(0, (t - van) / (eindVak - van)));
  const vakken = (tot - van) / STAP, let_ = [];
  const goed = tijdens.filter((p) => p.auto < 100);
  if (tijdens.length - goed.length > vakken * 0.1) let_.push('auto');
  if (vakken - tijdens.length > vakken * 0.1) let_.push('gat');
  if (tijdens.some((p) => inAndere(p.t))) let_.push('samen');
  if (!goed.length) return { ...leeg, let: let_ };
  if (goed.some((p) => p.huis - normaal(p.t) > spec.max)) let_.push('zwaar');

  let wh = 0, plus = 0, vanNet = 0;
  for (const p of goed) {
    const e = (Math.min(spec.max, p.huis - normaal(p.t)) * STAP) / 3600000;
    wh += e;
    // De zon gaat eerst naar de rest van het huis: wat van het net kwam, kwam door dit apparaat.
    if (e > 0) { plus += e; vanNet += Math.min(e, (Math.max(0, p.net) * STAP) / 3600000); }
  }
  // Een klein gat of een paar minuten laden: vul aan met het gemiddelde van de rest.
  const kwh = Math.max(0, (wh * vakken) / goed.length / 1000);
  const ruis = Math.max(15, Math.abs(basisNa - basisVoor) / 2, spreiding(voor, mV), spreiding(na, mN));
  const marge = (ruis * (tot - van)) / 3600000 / 1000;
  if (compleet && !let_.length) {
    if (kwh < spec.laag || kwh > spec.hoog) let_.push('raar');
    else if (marge > kwh * 0.4) let_.push('onrustig');
  }
  return {
    start, eind, compleet, kwh: r2(kwh), marge: r2(marge), net: plus ? r2(vanNet / plus) : null, let: let_,
    beeld: { van: beeld[0].t, w: vul(beeld), basis: [Math.round(basisVoor), Math.round(basisNa)] },
  };
}

// Aaneengesloten rij (W) vanaf het eerste punt; gaten zijn null.
function vul(punten) {
  const uit = Array((punten.at(-1).t - punten[0].t) / STAP + 1).fill(null);
  for (const p of punten) uit[(p.t - punten[0].t) / STAP] = Math.round(p.huis);
  return uit;
}

// Per apparaat: de middelste van alle goede, complete beurten, met de laagste en hoogste.
export function perBeurt(beurten, app) {
  const goed = beurten.filter((b) => b.app === app && b.uit?.compleet && b.uit.kwh != null && !b.uit.let.length);
  if (!goed.length) return null;
  const k = goed.map((b) => b.uit.kwh);
  return { n: goed.length, kwh: mediaan(k), laag: Math.min(...k), hoog: Math.max(...k), beurten: goed };
}
