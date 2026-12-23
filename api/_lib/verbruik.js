// Verbruik splitsen in huis en auto. Puur rekenwerk (geen I/O), gedeeld door server en app.
//
// De slimme meter ziet huis en laadpaal samen. Per uur geldt:
//   totaal = zon + afname − teruglevering,  huis = totaal − auto
// De auto komt uit de beste bron die er is:
//   1. laadbeurten (E-Flux-export): kWh gemeten, verdeeld over de uren met extra verbruik
//   2. vermogen van de laadpaal: gemeten
//   3. herkend aan het vermogen: de paal trekt ~11 kW, dat haalt een huis niet. Geschat.
import { nlParts } from './nltime.js';

const HOUR = 3600000;
const PIEK_W = 9500; // zon + net hierboven: vrijwel zeker de laadpaal
const MIN_KWH = 2; // zoveel meer dan normaal in dat uur
const MAX_KWH = 11.5;
const BASIS = 0.35; // kWh per uur zolang er nog te weinig gemeten is

const r3 = (x) => Math.round(x * 1000) / 1000;
export const mediaan = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// uren: [{ t, imp, exp, zonW, netW, netMax, autoW, socMin, socMax, gas }], ontbrekend = null.
// Geeft [{ t, date, hour, huis, auto, autoQ, zon, imp, exp, gas }]; uren zonder sluitende meting vallen weg.
export function splits(uren, sessions = []) {
  const rows = [];
  for (const u of [...uren].sort((a, b) => a.t - b.t)) {
    const { date, hour } = nlParts(u.t);
    const zon = u.zonW != null ? Math.max(0, u.zonW) / 1000 : hour >= 22 || hour < 5 ? 0 : null;
    const net = u.netW != null ? u.netW / 1000 : null;
    const imp = u.imp ?? (net == null ? null : Math.max(0, net));
    const exp = u.imp != null ? u.exp ?? 0 : net == null ? null : Math.max(0, -net);
    if (zon == null || imp == null) continue;
    rows.push({ ...u, date, hour, zon, imp, exp, totaal: Math.max(0, zon + imp - exp), auto: 0, autoQ: null });
  }
  const by = new Map(rows.map((r) => [r.t, r]));

  // Ging de accu omhoog? true / false, of null als de auto niets doorgaf.
  const accuOmhoog = (r) => {
    const w = [-1, 0, 1].map((k) => by.get(r.t + k * HOUR)).filter((x) => x?.socMax != null);
    if (r.socMax == null || w.length < 2) return null;
    const na = w.filter((x) => x.t >= r.t).map((x) => x.socMax), voor = w.filter((x) => x.t <= r.t).map((x) => x.socMin);
    return Math.max(...na) - Math.min(...voor) >= 1;
  };
  const piek = (r) => (r.netMax ?? r.imp * 1000) + r.zon * 1000 >= PIEK_W;
  const laadt = new Set();
  for (const r of rows) {
    const acc = accuOmhoog(r);
    if (acc !== false && piek(r) && r.totaal >= BASIS + MIN_KWH) laadt.add(r.t);
    else if (acc && r.totaal >= 3) laadt.add(r.t); // langzaam laden, bv. alleen op zon
  }
  // Eerste en laatste stukje van een laadbeurt: korter dan een uur, wel dezelfde piek.
  for (const r of rows) if (!laadt.has(r.t) && piek(r) && (laadt.has(r.t - HOUR) || laadt.has(r.t + HOUR))) laadt.add(r.t);

  // Uren waarin de auto volgens een meting laadde horen ook niet bij het normale huisverbruik.
  const beurten = sessions.map((s) => ({ ...s, end: s.end > s.start ? s.end : s.start + (s.kwh / 11) * HOUR }));
  const inBeurt = (t) => beurten.some((s) => t + HOUR > s.start && t < s.end);
  const rustig = rows.filter((r) => !laadt.has(r.t) && !inBeurt(r.t) && !(r.autoW > 200));
  const perUur = Array.from({ length: 24 }, (_, h) => rustig.filter((r) => r.hour === h).map((r) => r.totaal));
  const alle = mediaan(rustig.map((r) => r.totaal)) ?? BASIS;
  const normaal = (r) => (perUur[r.hour].length >= 3 ? mediaan(perUur[r.hour]) : alle);

  for (const r of rows) {
    if (r.autoW != null) Object.assign(r, { auto: Math.min(r.totaal, Math.max(0, r.autoW) / 1000), autoQ: 'gemeten' });
    else if (laadt.has(r.t)) Object.assign(r, { auto: Math.min(MAX_KWH, Math.max(0, r.totaal - normaal(r))), autoQ: 'geschat' });
  }
  for (const s of beurten) {
    const w = [];
    for (let t = Math.floor(s.start / HOUR) * HOUR; t < s.end; t += HOUR) {
      const r = by.get(t);
      if (r && r.autoW == null) w.push([r, Math.max(0, r.totaal - normaal(r))]);
    }
    const som = w.reduce((n, [, x]) => n + x, 0);
    if (som < s.kwh * 0.5) continue; // de meter zag deze beurt niet (uren ontbreken): schatting laten staan
    for (const [r, x] of w) Object.assign(r, { auto: Math.min(r.totaal, (x / som) * s.kwh), autoQ: 'gemeten' });
  }
  return rows.map((r) => ({
    t: r.t, date: r.date, hour: r.hour, huis: r3(r.totaal - r.auto), auto: r3(r.auto), autoQ: r.auto > 0 ? r.autoQ : null,
    zon: r3(r.zon), imp: r3(r.imp), exp: r3(r.exp), gas: r.gas ?? null,
  }));
}

// Uren naar dagen. Van de zon die je zelf gebruikt gaat eerst het huis, dan de auto.
export function perDag(rows) {
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.date)) by.set(r.date, { date: r.date, uren: 0, huis: 0, huisZon: 0, auto: 0, autoZon: 0, autoQ: null, zon: 0, exp: 0, gas: null, nachten: [] });
    const d = by.get(r.date), eigen = Math.max(0, r.zon - r.exp), hz = Math.min(r.huis, eigen);
    d.uren += 1;
    d.huis += r.huis; d.huisZon += hz;
    d.auto += r.auto; d.autoZon += Math.min(r.auto, eigen - hz);
    d.zon += r.zon; d.exp += r.exp;
    if (r.gas != null) d.gas = (d.gas || 0) + r.gas;
    if (r.autoQ && d.autoQ !== 'geschat') d.autoQ = r.autoQ;
    if (r.hour < 6 && !r.auto) d.nachten.push(r.huis);
  }
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).map(({ nachten, ...d }) => ({
    ...d,
    ...Object.fromEntries(['huis', 'huisZon', 'auto', 'autoZon', 'zon', 'exp'].map((k) => [k, r3(d[k])])),
    gas: d.gas == null ? null : r3(d.gas),
    vol: d.uren >= 23, // hele dag gemeten (een dag met zomertijd heeft 23 uur)
    // Laagste nachtuur in W: wat altijd aan staat. Minstens 3 uren zonder laden nodig.
    sluip: nachten.length >= 3 ? Math.round(Math.min(...nachten) * 1000) : null,
  }));
}

// Gemiddelde dag: per klokuur het gemiddelde over de gegeven uren.
export function profiel(rows) {
  return Array.from({ length: 24 }, (_, hour) => {
    const x = rows.filter((r) => r.hour === hour), n = x.length || 1;
    return { hour, n: x.length, ...Object.fromEntries(['huis', 'auto', 'zon'].map((k) => [k, r3(x.reduce((a, r) => a + r[k], 0) / n)])) };
  });
}

const DAG = 86400000;
export function samenvatting(rows, now) {
  const dagen = perDag(rows), vanaf = now - 28 * DAG;
  const vol = new Set(dagen.filter((d) => d.vol).map((d) => d.date));
  const basis = rows.filter((r) => r.t >= vanaf && vol.has(r.date));
  return {
    dagen,
    profiel: basis.length ? profiel(basis) : null,
    uren: rows.filter((r) => r.t >= now - 15 * DAG).map((r) => [r.t, r.huis, r.auto, r.zon]),
    sinds: rows[0]?.t ?? null,
    tot: rows.length ? rows.at(-1).t + HOUR : null,
  };
}
