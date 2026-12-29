// Verbruik splitsen in huis en auto. Puur rekenwerk (geen I/O), gedeeld door server en app.
//
// De slimme meter ziet huis en laadpaal samen. Per uur geldt:
//   totaal = zon + afname − teruglevering,  huis = totaal − auto
// De auto komt uit de beste bron die er is:
//   1. laadbeurten (E-Flux-export): kWh gemeten, verdeeld over de uren met extra verbruik
//   2. vermogen van de laadpaal: gemeten
//   3. laadvermogen dat de auto zelf meldt (elke 5 minuten), nagekeken met de meter. Geschat.
//   4. herkend: de accu liep op en het huis vroeg meer dan normaal, of een piek die een huis niet haalt.
//      Geschat. Werkt bij elk laadvermogen: 1 fase, 3 fasen, terugregelen bij een volle accu.
import { nlParts } from './nltime.js';

const HOUR = 3600000;
const PIEK_W = 9500; // zon + net hierboven haalt een huis niet: vrijwel zeker de laadpaal
const MIN_KWH = 2; // zoveel meer dan normaal in een uur met zo'n piek
const MIN_TRAAG = 0.5; // zoveel meer dan normaal in een uur waarin de accu opliep
const MAX_KWH = 11.5;
const BASIS = 0.35; // kWh per uur zolang er nog te weinig gemeten is
export const KWH_PER_PCT = 0.9; // uit de meter per % accu: 0,77 kWh in de accu plus laadverlies
const VERLIES = 1.1; // de auto meldt soms wat de accu krijgt; de meter ziet het laadverlies erbij

const r3 = (x) => Math.round(x * 1000) / 1000;
export const mediaan = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Uren waarin Home Assistant stilstond: de tellers bewogen niet (0 af en 0 terug kan niet in een bewoond huis)
// of het vermogen was een uur lang exact gelijk. Het uur ervoor is dan maar half gemeten, en in het uur erna
// komt alles wat de meter intussen telde in één keer binnen. Dat laatste geldt ook na uren zonder enige meting.
export function stilleUren(uren) {
  const by = new Map(uren.map((u) => [u.t, u])), uit = new Set();
  const eerste = Math.min(...uren.filter((u) => u.imp != null).map((u) => u.t));
  for (const u of uren) {
    if ((u.imp === 0 && u.exp === 0) || (u.netW != null && u.netW === u.netMax)) [-1, 0, 1].forEach((k) => uit.add(u.t + k * HOUR));
    if (u.imp != null && u.t > eerste && by.get(u.t - HOUR)?.imp == null) uit.add(u.t);
  }
  return uit;
}

// uren: [{ t, imp, exp, zonW, netW, netMax, autoW, socMin, socMax, gas, laadW }], ontbrekend = null.
// Geeft [{ t, date, hour, huis, auto, autoQ, zon, imp, exp, gas }]; uren zonder sluitende meting vallen weg.
export function splits(uren, sessions = []) {
  const rows = [], stil = stilleUren(uren);
  for (const u of [...uren].sort((a, b) => a.t - b.t)) {
    if (stil.has(u.t)) continue;
    const { date, hour } = nlParts(u.t);
    const zon = hour >= 22 || hour < 5 ? 0 : u.zonW != null ? Math.max(0, u.zonW) / 1000 : null; // 's nachts nooit zon, ook niet als de waarde bleef hangen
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
  // Strenger: de accu staat na dit uur hoger dan ervoor. Rijden (accu omlaag) telt dus niet mee.
  const midden = (r) => (r?.socMax != null ? (r.socMin + r.socMax) / 2 : null);
  const accuStijgt = (r) => {
    const m = midden(r), voor = midden(by.get(r.t - HOUR)) ?? m, na = midden(by.get(r.t + HOUR)) ?? m;
    return m != null && na - voor >= 1 && m >= voor && na >= m;
  };
  const piek = (r) => (r.netMax ?? r.imp * 1000) + r.zon * 1000 >= PIEK_W;
  const meldt = (r) => r.laadW > 100;

  // Wat het huis normaal vraagt, uit uren waarin de auto zeker niet laadde.
  const beurten = sessions.map((s) => ({ ...s, end: s.end > s.start ? s.end : s.start + (s.kwh / 11) * HOUR }));
  const inBeurt = (t) => beurten.some((s) => t + HOUR > s.start && t < s.end);
  const verdacht = (r) => inBeurt(r.t) || r.autoW > 200 || meldt(r) || accuStijgt(r) || (piek(r) && accuOmhoog(r) !== false);
  const rustig = rows.filter((r) => !verdacht(r));
  const perUur = Array.from({ length: 24 }, (_, h) => rustig.filter((r) => r.hour === h).map((r) => r.totaal));
  const alle = mediaan(rustig.map((r) => r.totaal)) ?? BASIS;
  const normaal = (r) => (perUur[r.hour].length >= 3 ? mediaan(perUur[r.hour]) : alle);
  const extra = (r) => Math.max(0, r.totaal - normaal(r));
  const laag = Math.min(BASIS, ...rustig.map((r) => r.totaal)); // zoveel vraagt het huis altijd

  const laadt = new Map(); // t -> geschatte kWh
  // Zonder gemeld vermogen: nooit meer dan de accu er in dat uur bij kreeg (+1% afronding).
  const viaAccu = (r) => Math.min(extra(r), (r.socMax - r.socMin + 1) * KWH_PER_PCT);
  // Ziet de meter in dit uur minstens de helft van wat de auto erbij kreeg?
  const gezien = (r) => (meldt(r)
    ? r.totaal - laag >= (r.laadW / 1000) * 0.5
    : extra(r) >= Math.max(MIN_TRAAG, (r.socMax - r.socMin) * KWH_PER_PCT * 0.5));
  // Laadt de auto elders, dan lijkt alleen een uur met koken op laden. Dus moet de meter het in
  // minstens een derde van de aaneengesloten uren zien.
  const thuis = new Set();
  let reeks = [];
  const sluit = () => {
    const g = reeks.filter(gezien);
    if (g.length * 3 >= reeks.length) g.forEach((r) => thuis.add(r.t));
    reeks = [];
  };
  for (const r of rows) {
    if (reeks.length && reeks.at(-1).t !== r.t - HOUR) sluit();
    if (meldt(r) || accuStijgt(r)) reeks.push(r);
    else sluit();
  }
  sluit();
  for (const r of rows) {
    const kw = r.laadW / 1000;
    if (thuis.has(r.t) && meldt(r)) laadt.set(r.t, Math.min(r.totaal - laag, Math.max(kw, Math.min(extra(r), kw * VERLIES))));
    else if (accuOmhoog(r) !== false && piek(r) && r.totaal >= BASIS + MIN_KWH) laadt.set(r.t, extra(r));
    else if (thuis.has(r.t)) laadt.set(r.t, viaAccu(r));
  }
  // Eerste en laatste stukje van een laadbeurt: korter dan een uur.
  const buur = (r) => laadt.has(r.t - HOUR) || laadt.has(r.t + HOUR);
  for (const r of rows.filter((x) => !laadt.has(x.t) && buur(x))) {
    if (piek(r) && accuOmhoog(r) !== false) laadt.set(r.t, extra(r));
    else if (meldt(r)) laadt.set(r.t, Math.min(extra(r), (r.laadW / 1000) * VERLIES));
  }

  for (const r of rows) {
    if (r.autoW != null) Object.assign(r, { auto: Math.min(r.totaal, Math.max(0, r.autoW) / 1000), autoQ: 'gemeten' });
    else if (laadt.has(r.t)) Object.assign(r, { auto: Math.min(MAX_KWH, laadt.get(r.t)), autoQ: 'geschat' });
  }
  for (const s of beurten) {
    const w = [];
    for (let t = Math.floor(s.start / HOUR) * HOUR; t < s.end; t += HOUR) {
      const r = by.get(t);
      if (r && r.autoW == null) w.push([r, extra(r)]);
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

// Laadt de auto nu, en met hoeveel? Alles in W; onbekend = null.
//   totaal = zon + net, laadW = vermogen dat de auto meldt, meldt = de auto zegt dat hij laadt,
//   kabel = kabel zit erin, weg = de auto is zeker niet thuis.
// bron 'elders' = laadt, maar niet hier; 'achter' = de auto meldt laden, de meter ziet het niet: net gestopt of net begonnen.
// De auto geeft hooguit elke 5 minuten iets door, dus de meter beslist mee.
const VERLIES_NU = 1.07; // de meter zag bij een echte laadbeurt ~7% meer dan de auto meldde: laadverlies
const HUIS_W = 350; // aanname voor het huis als alleen het totaal bekend is
const MIN_LAAD_W = 1300; // minder kan een auto niet laden (1 fase, 6 A)
export function laadNu({ totaal, laadW = null, meldt = false, kabel = false, weg = false }) {
  const t = Math.max(0, totaal ?? 0);
  if (laadW > 100 || meldt) {
    if (totaal == null) return { laadt: true, w: laadW > 100 ? laadW : 0, bron: 'auto' };
    const nietHier = weg ? { laadt: true, w: 0, bron: 'elders' } : { laadt: false, w: 0, bron: 'achter' };
    // Meldt de auto meer dan er het huis in gaat, dan laadt hij elders of is hij net gestopt.
    if (laadW > 100) return t < laadW * 0.5 ? nietHier : { laadt: true, w: Math.round(Math.min(t, Math.max(laadW, Math.min(t - HUIS_W, laadW * VERLIES_NU)))), bron: 'auto' };
    if (t < (weg ? 3000 : MIN_LAAD_W)) return nietHier;
    return { laadt: true, w: Math.round(Math.min(MAX_KWH * 1000, Math.max(0, t - HUIS_W))), bron: 'verschil' };
  }
  // De auto zegt (nog) niets: alleen een vermogen dat koken en wassen samen niet halen telt als laden.
  if (kabel && !weg && t >= PIEK_W) return { laadt: true, w: Math.round(Math.min(MAX_KWH * 1000, t - HUIS_W)), bron: 'piek' };
  return { laadt: false, w: 0, bron: 'uit' };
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

// Gas staat los van zon en net: een uur zonder zonmeting telt hier gewoon mee. Stond Home Assistant stil, dan klopt
// het dagtotaal (de teller liep door), maar niet het uur: die uren vallen weg bij `uren` en `profiel`.
// uren: ruwe uren van haUren. Geeft { dagen: [{ date, m3, uren, vol }], profiel, uren: [[t, m3]], tot }, of null zonder gasmeting.
export function gasOverzicht(ruw, now) {
  const rows = ruw.filter((u) => u.gas != null).sort((a, b) => a.t - b.t).map((u) => ({ t: u.t, m3: u.gas, ...nlParts(u.t) }));
  if (!rows.length) return null;
  const by = new Map(), stil = stilleUren(ruw), echt = rows.filter((r) => !stil.has(r.t));
  for (const r of rows) {
    const d = by.get(r.date) || { date: r.date, m3: 0, uren: 0 };
    by.set(r.date, { ...d, m3: d.m3 + r.m3, uren: d.uren + 1 });
  }
  const dagen = [...by.values()].map((d) => ({ ...d, m3: r3(d.m3), vol: d.uren >= 23 }));
  const vol = new Set(dagen.filter((d) => d.vol).map((d) => d.date));
  const basis = echt.filter((r) => r.t >= now - 28 * DAG && vol.has(r.date));
  return {
    dagen,
    profiel: basis.length ? Array.from({ length: 24 }, (_, h) => { const x = basis.filter((r) => r.hour === h); return x.length ? r3(x.reduce((n, r) => n + r.m3, 0) / x.length) : 0; }) : null,
    uren: echt.filter((r) => r.t >= now - 15 * DAG).map((r) => [r.t, r.m3]),
    tot: rows.at(-1).t + HOUR,
  };
}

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
