// Gas voor en na een wijziging, omgerekend naar hetzelfde weer. Puur rekenwerk, gedeeld door server en app.
import { jaardeel } from './doelen.js';

export const NA_MIN = 14; // zoveel hele dagen na de wijziging voordat er een verschil staat
export const VOOR_MIN = 7;
const VENSTER = 60; // hooguit zoveel dagen aan elke kant
const STOOK = 15; // warmer dan dit zegt een dag niets over de verwarming
export const IJK_GRAAD = 5; // alles wordt omgerekend naar een winterdag van 5 °C
const ijk = (ww) => jaardeel('2026-01-01', IJK_GRAAD, ww);

const dagNr = (iso) => Math.floor(Date.parse(`${iso}T12:00:00Z`) / 86400000);
const isoVan = (nr) => new Date(nr * 86400000).toISOString().slice(0, 10);
export const dagenVan = (p) => Array.from({ length: dagNr(p.tot) - dagNr(p.van) + 1 }, (_, i) => isoVan(dagNr(p.van) + i));
const som = (l, f) => l.reduce((n, x) => n + f(x), 0);

// Een overgenomen meting over meerdere dagen, van voor Home Assistant mat. vanaf = begintijd op de eerste dag.
// Geeft { ok, v } of { ok: false, fout }.
export function leesPeriode(x, vandaag) {
  const nee = (fout) => ({ ok: false, fout }), datum = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(`${d}T12:00:00Z`)) && isoVan(dagNr(d)) === d;
  const van = String(x?.van ?? ''), tot = String(x?.tot ?? ''), vanaf = String(x?.vanaf ?? ''), m3 = x?.m3 === '' || x?.m3 == null ? NaN : Number(x.m3);
  if (!datum(van) || !datum(tot) || tot < van) return nee('De dagen kloppen niet');
  if (tot >= vandaag) return nee('Kies dagen die voorbij zijn');
  if (dagNr(tot) - dagNr(van) > 30) return nee('Kies hooguit 31 dagen');
  if (vanaf && !/^([01]\d|2[0-3]):[0-5]\d$/.test(vanaf)) return nee('De tijd klopt niet');
  if (!(m3 >= 0 && m3 <= 1000)) return nee('Het aantal m³ klopt niet');
  return { ok: true, v: { van, tot, vanaf: vanaf || null, m3: Math.round(m3 * 1000) / 1000 } };
}
export const raakt = (a, b) => a.van <= b.tot && b.van <= a.tot;

// Wat er in een periode overblijft als je de dagen aftrekt die Home Assistant al heel gemeten heeft. Zo telt niets dubbel.
function rest(p, vol, ww) {
  const open = dagenVan(p).filter((d) => !vol.has(d)), m3 = p.m3 - som(dagenVan(p), (d) => vol.get(d) ?? 0);
  if (!open.length || m3 <= 0 || open.some((d) => p.temps?.[d] == null)) return null;
  const tijd = (d) => { if (d !== p.van || !p.vanaf) return 1; const [u, m] = p.vanaf.split(':').map(Number); return 1 - (u + m / 60) / 24; };
  return { van: open[0], tot: open.at(-1), m3, temp: som(open, (d) => p.temps[d] * tijd(d)) / som(open, tijd), deel: som(open, (d) => jaardeel(d, p.temps[d], ww) * tijd(d)), n: som(open, tijd) };
}

// dagen: [{ date, m3, temp, vol }], eerder: periodes met temps, op: dag van de wijziging (telt zelf niet mee), ww: deel warm water.
// Geeft { voor, na, punten, nodig, pct, zeker }. voor en na: { m3 per dag bij IJK_GRAAD, n dagen } of null.
export function voorNa(dagen, eerder, op, ww) {
  const IJK = ijk(ww), o = dagNr(op), vol = new Map(dagen.filter((d) => d.vol).map((d) => [d.date, d.m3]));
  const stuk = [
    ...dagen.filter((d) => d.vol && d.temp != null && d.temp < STOOK).map((d) => ({ van: d.date, tot: d.date, m3: d.m3, deel: jaardeel(d.date, d.temp, ww), n: 1, dag: true })),
    ...(eerder || []).map((p) => rest(p, vol, ww)).filter(Boolean),
  ].map((x) => ({ ...x, v: (x.m3 / x.deel) * IJK })).sort((a, b) => (a.van < b.van ? -1 : 1));
  const kant = (l) => (l.length ? { l, m3: (som(l, (x) => x.m3) / som(l, (x) => x.deel)) * IJK, n: som(l, (x) => x.n) } : null);
  const voor = kant(stuk.filter((x) => dagNr(x.tot) < o && dagNr(x.van) >= o - VENSTER));
  const na = kant(stuk.filter((x) => dagNr(x.van) > o && dagNr(x.tot) <= o + VENSTER));
  const punten = [...(voor?.l || []).map((x) => ({ ...x, na: false })), ...(na?.l || []).map((x) => ({ ...x, na: true }))];
  const uit = { voor, na, punten, nodig: Math.max(0, NA_MIN - Math.floor(na?.n ?? 0)), voorKort: !voor || voor.n < VOOR_MIN, pct: null, zeker: false };
  if (uit.nodig || uit.voorKort) return uit;
  // Groter dan de gewone schommeling van dag tot dag? Dan pas noemen we het verschil duidelijk.
  const af = [voor, na].flatMap((k) => k.l.filter((x) => x.dag).map((x) => x.v - k.m3));
  const sd = af.length >= 7 ? Math.sqrt(som(af, (x) => x * x) / (af.length - 2)) : Infinity;
  const pct = ((na.m3 - voor.m3) / voor.m3) * 100;
  return { ...uit, pct, zeker: Math.abs(na.m3 - voor.m3) > 2 * sd * Math.sqrt(1 / voor.n + 1 / na.n), perJaar: (na.m3 - voor.m3) / IJK };
}

// Hetzelfde gemiddelde als lijn tegen de buitentemperatuur: zoveel gas hoort er per dag bij t graden. perDag = m³ bij IJK_GRAAD.
export const lijnBij = (perDag, ww) => (t) => (perDag / ijk(ww)) * jaardeel('2026-01-01', t, ww);
