// Laadbeurten thuis, afgeleid uit de metingen van Home Assistant. Een schatting: de laadpaal zelf wordt niet
// uitgelezen. kWh komt uit de uren waarin de auto laadde (splits in verbruik.js), begin en eind uit de
// 5-minutencijfers. Die ruimt HA na 10 dagen op, dus gevonden tijden blijven in Redis staan.
import { getJson, setJson } from './enphase.js';
import { haUren } from './uren.js';
import { splits } from './verbruik.js';
import { vermogen5 } from './thuis/dag.js';
import { BEWAAR } from './beurten.js';

const HOUR = 3600000, SLOT = 300000;
const TIJDEN = 'thuis:laadtijden';
const MIN_KWH = 0.5; // minder is ruis, geen laadbeurt
const MIN_W = 300;
const MAANDEN = 25;

// Aaneengesloten uren met laden worden één beurt. rows: uitkomst van splits().
// onvolledig = het uur ervoor of erna is niet gemeten, dus er kan een stuk missen. loopt = mogelijk nog bezig.
export function naarBeurten(rows, now) {
  const gemeten = new Set(rows.map((r) => r.t)), groepen = [];
  for (const r of rows) {
    if (!(r.auto > 0)) continue;
    const g = groepen.at(-1);
    if (g && g.at(-1).t === r.t - HOUR) g.push(r);
    else groepen.push([r]);
  }
  return groepen.map((g) => {
    const start = g[0].t, end = g.at(-1).t + HOUR, loopt = end > now - 1.1 * HOUR;
    return {
      id: `h${start}`, start, end, source: 'ha',
      kwh: Math.round(g.reduce((n, r) => n + r.auto, 0) * 100) / 100,
      loopt, onvolledig: !gemeten.has(start - HOUR) || (!loopt && !gemeten.has(end)),
    };
  }).filter((s) => s.kwh >= MIN_KWH);
}

// Eerste en laatste 5 minuten met laadvermogen binnen [start, end). auto: W per vakje vanaf `van`.
export function preciezeTijd({ start, end }, auto, van) {
  const vakken = auto.flatMap((w, i) => { const t = van + i * SLOT; return w >= MIN_W && t >= start && t < end ? [t] : []; });
  return vakken.length ? [vakken[0], vakken.at(-1) + SLOT] : null;
}

// Geeft { sinds, sessions } (nieuwste eerst); sinds = eerste gemeten uur.
export async function haBeurten(imported, now) {
  const rows = splits(await haUren(MAANDEN, now), imported);
  const list = naarBeurten(rows, now);
  const tijden = (await getJson(TIJDEN)) || {};
  // Sleutel met begin en eind: groeit een beurt nog door, dan zoekt hij opnieuw.
  const sleutel = (s) => `${s.start}-${s.end}`;
  const zoek = list.filter((s) => !tijden[sleutel(s)] && s.start > now - BEWAAR);
  if (zoek.length) {
    try {
      const van = zoek[0].start, { auto } = await vermogen5(van, now);
      let nieuw = false;
      for (const s of zoek) {
        const t = preciezeTijd(s, auto, van);
        if (t) { tijden[sleutel(s)] = t; nieuw = true; }
      }
      if (nieuw) await setJson(TIJDEN, tijden);
    } catch { /* dan de hele uren */ }
  }
  const sessions = list.map((s) => { const t = tijden[sleutel(s)]; return t ? { ...s, start: t[0], end: t[1] } : { ...s, heelUur: true }; });
  return { sinds: rows[0]?.t ?? null, sessions: sessions.reverse() };
}

// Ingelezen beurten gaan voor: afgeleide beurten tellen alleen vóór de eerste en na de laatste ingelezen beurt.
export function voegSamen(imported, afgeleid) {
  if (!imported.length) return afgeleid;
  const eerste = Math.min(...imported.map((s) => s.start)), laatste = Math.max(...imported.map((s) => s.end || s.start));
  return [...imported, ...afgeleid.filter((s) => s.end <= eerste || s.start >= laatste)].sort((a, b) => b.start - a.start);
}
