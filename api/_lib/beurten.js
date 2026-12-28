// Verbruik van één beurt van een apparaat zonder eigen meter (vaatwasser, wasmachine, droger, oven, magnetron, inductie). Puur rekenwerk.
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

// duur = standaard in minuten (was, vaatwasser, oven en magnetron door Remco gekozen, 27 dec), min = kortste beurt, max = vermogen dat het apparaat zelf niet haalt (W),
// laag/hoog = kWh waarbuiten een beurt niet geloofwaardig is. Aannames, geen gegevens van zijn apparaten.
export const APPARATEN = {
  vaat: { naam: 'Vaatwasser', duur: 300, max: 2600, laag: 0.3, hoog: 2.2 },
  was: { naam: 'Wasmachine', duur: 60, max: 2600, laag: 0.15, hoog: 2.6 },
  oven: { naam: 'Oven', duur: 30, max: 3700, laag: 0.2, hoog: 5 },
  magnetron: { naam: 'Magnetron', duur: 1, min: 1, max: 2200, laag: 0.005, hoog: 0.5 },
  kook: { naam: 'Inductie', duur: 30, max: 7400, laag: 0.05, hoog: 4 },
  droger: { naam: 'Droger', duur: 120, max: 3200, laag: 0.5, hoog: 6 },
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

// ---- Vrije meetproef: elk apparaat kort aan (of juist uit) ----
// Een paar keer 2 minuten is veel beter dan één keer 15: slaat de koelkast toevallig mee aan, dan valt dat bij
// herhalen weg. In simulatie zag één keer 15 minuten 60 W vaak niet, en vijf keer 2 minuten altijd (fout ~2 W).
// Uitkomst is het verschil in W tussen de proef en de minuten ervoor en erna, uit de losse meetwaarden.
export const VRIJ = { rand: 5 * MIN, stap: 10000, duur: 2, kort: 2, keer: 3, na: 6 * MIN };
// Draait dag en nacht, dus alleen te meten door hem even uit te zetten. Hier mag wel een bedrag per jaar bij.
export const ALTIJD = { naam: 'Mechanische ventilatie', kort: 'Ventilatie' };
export const isAltijd = (naam) => [ALTIJD.naam, ALTIJD.kort].some((n) => n.toLowerCase() === String(naam ?? '').trim().toLowerCase());
const OVERGANG = 30000; // rond het omzetten tellen we een halve minuut niet mee

// Stapreeksen [{ t, v }] (v = null als de sensor niets gaf) naar huisverbruik per 10 seconden.
export function naarRaster({ zon, net }, van, tot) {
  const uit = [], i = { zon: -1, net: -1 }, r = { zon, net };
  for (let t = van; t < tot; t += VRIJ.stap) {
    const v = {};
    for (const k of ['zon', 'net']) {
      while (i[k] + 1 < r[k].length && r[k][i[k] + 1].t <= t) i[k]++;
      v[k] = r[k][i[k]]?.v ?? null;
    }
    const { hour } = nlParts(t), z = v.zon ?? (hour >= 22 || hour < 5 ? 0 : null);
    uit.push(v.net == null || z == null ? null : Math.max(0, z + v.net));
  }
  return uit;
}

// proef: { start, eind, om } (om = hij ging juist uit). let: 'gat' | 'dicht' | 'auto' | 'samen' | 'klein'.
export function meetVrij(raster, van, proef, { auto = false, samen = false, andere = [] } = {}, now = Date.now()) {
  const { start, eind, om } = proef, compleet = now >= eind + VRIJ.na;
  // Een paar korte proeven achter elkaar: de andere proeven tellen niet als "normaal".
  const vrij = (t) => !andere.some((x) => t >= x.start - OVERGANG && t < x.eind + OVERGANG);
  const deel = (a, b) => raster.filter((v, i) => { const t = van + i * VRIJ.stap; return v != null && t >= a && t < b && vrij(t); });
  const voor = deel(start - VRIJ.rand, start - OVERGANG), tijdens = deel(start + OVERGANG, eind - OVERGANG), na = deel(eind + OVERGANG, eind + VRIJ.rand);
  const uit = { start, eind, compleet, w: null, ruis: null, let: [] };
  const vakken = (ms) => ms / VRIJ.stap, genoeg = vakken(0.75 * MIN); // zoveel rust is minstens nodig, ervoor en erna
  if (voor.length < genoeg || na.length < genoeg || tijdens.length < vakken(eind - start - 2 * OVERGANG) * 0.8) {
    const dicht = andere.some((x) => x.start < eind + VRIJ.rand && x.eind > start - VRIJ.rand);
    return { ...uit, let: [samen ? 'samen' : dicht ? 'dicht' : 'gat'] };
  }
  const mV = mediaan(voor), mN = mediaan(na), basis = (mV + mN) / 2, mT = mediaan(tijdens);
  const gem = tijdens.reduce((a, b) => a + b, 0) / tijdens.length;
  const wissel = Math.abs(gem - mT) > 0.25 * Math.abs(mT - basis); // slaat zelf aan en af: dan telt het gemiddelde
  const w = ((wissel ? gem : mT) - basis) * (om ? -1 : 1);
  const ruis = Math.max(10, Math.abs(mV - mN) / 2, spreiding(voor, mV), spreiding(na, mN), wissel ? 0 : spreiding(tijdens, mT));
  const let_ = [];
  if (auto) let_.push('auto');
  if (samen) let_.push('samen');
  if (!let_.length && w < ruis * 2.5) let_.push('klein');
  // Beeld per halve minuut
  const b = [];
  for (let i = 0; i < raster.length; i += 3) { const x = raster.slice(i, i + 3).filter((v) => v != null); b.push(x.length ? Math.round(x.reduce((p, q) => p + q, 0) / x.length) : null); }
  return { ...uit, w: Math.round(w), ruis: Math.round(ruis), grens: Math.round(ruis * 2.5), wissel, let: let_, beeld: { van, stap: 3 * VRIJ.stap, w: b, basis: [Math.round(mV), Math.round(mN)] } };
}

// Per naam: de middelste van alle gelukte proeven. "Te klein" telt niet mee, maar wordt wel geteld.
export function perProef(beurten) {
  const by = new Map();
  for (const b of beurten.filter((x) => x.app === 'vrij' && x.uit?.w != null && !x.uit.let.some((l) => l !== 'klein'))) {
    const k = b.naam.toLowerCase();
    by.set(k, [...(by.get(k) || []), b]);
  }
  return [...by.values()].map((l) => {
    const goed = l.filter((b) => !b.uit.let.length).map((b) => b.uit.w);
    return { naam: l[0].naam, n: goed.length, klein: l.length - goed.length, w: goed.length * 2 > l.length ? Math.round(mediaan(goed)) : null };
  });
}
