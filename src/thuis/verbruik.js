// Verbruik van huis en auto voor Inzicht: ophalen, voorbeeld, periodes, kosten en vergelijken.
// De splitsing zelf staat in api/_lib/verbruik.js (gedeeld met de server).
import { useEffect, useMemo, useState } from "react";
import { getJson } from "./api.js";
import { demoHours } from "../../api/_lib/dynamisch.js";
import { splits, samenvatting, gasOverzicht, mediaan } from "../../api/_lib/verbruik.js";
import { gasPrognose, jaardeel, warmDeel } from "../../api/_lib/doelen.js";
import { stroomOpDag } from "../../api/_lib/gemiddelde.js";
import { afEnToe, staatAltijdAan } from "../../api/_lib/stekker.js";
import { tariffFor, zonWaarde, SALDERING_END } from "../calc.js";
import { addDays, nlDate, nlHour } from "./format.js";

const HOUR = 3600000, DAG = 86400000;

const GASUUR = [0.3, 0.3, 0.3, 0.3, 0.4, 0.9, 2.2, 2.4, 1.6, 1.1, 0.9, 0.8, 0.8, 0.8, 0.8, 0.9, 1.1, 1.6, 1.8, 1.5, 1.3, 1.1, 0.6, 0.4]; // alleen voor het voorbeeld

// ---- Voorbeeld: een vast patroon van 14 maanden, met de echte zonopbrengst per dag ----
let bewaard = null;
export function voorbeeld(days, now = Date.now()) {
  const sleutel = `${days?.length || 0}:${Math.floor(now / HOUR)}`;
  if (bewaard?.sleutel === sleutel) return bewaard.data;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const zon = Object.fromEntries((days || []).map((d) => [d.date, d.wh]));
  const eind = Math.floor(now / HOUR) * HOUR, start = eind - 425 * DAG;
  const ev = new Map();
  for (let t = Math.floor(start / DAG) * DAG; t < eind; t += DAG) {
    if (rnd() > 0.38) continue;
    let kwh = 8 + rnd() * 26;
    for (let h = t + (17 + Math.floor(rnd() * 3)) * HOUR; kwh > 0 && h < eind; h += HOUR) { ev.set(h, Math.min(10.8, kwh)); kwh -= 10.8; }
  }
  let f = 1, dag = null;
  const temp = {};
  const rows = demoHours(start, eind, zon, ev).map((u) => {
    const uur = Math.floor(u.t / DAG);
    if (uur !== dag) { dag = uur; f = 0.82 + rnd() * 0.4 - (0.08 * (u.t - start)) / (eind - start); }
    const huis = u.huis * f + rnd() * 0.05, auto = ev.get(u.t) || 0, net = huis + auto - u.zon, d = nlDate(u.t);
    temp[d] ??= Math.round((10.5 - 7.5 * Math.cos((2 * Math.PI * (new Date(u.t).getUTCMonth() + new Date(u.t).getUTCDate() / 30 - 0.7)) / 12) + rnd() * 6 - 3) * 10) / 10;
    const warm = Math.max(0, 16 - temp[d]) * 0.4 + 0.5;
    return { t: u.t, imp: Math.max(0, net), exp: Math.max(0, -net), zonW: u.zon * 1000, netMax: net * 1000 + (auto ? 11000 - auto * 1000 : 300), gas: (warm / 24) * GASUUR[nlHour(u.t)] * (0.7 + (temp[`${d}g`] ??= rnd() * 0.6)) };
  });
  const s = samenvatting(splits(rows), now);
  const gas = gasOverzicht(rows, now), metTemp = (d) => ({ ...d, temp: temp[d.date] });
  const data = { mode: "demo", ...s, dagen: s.dagen.map(metTemp), gas: { ...gas, dagen: gas.dagen.map(metTemp) } };
  bewaard = { sleutel, data };
  return data;
}

// Geeft { v, demo, laden, fout }. v is het echte verbruik zodra Home Assistant meet, anders het voorbeeld.
export function useVerbruik(d) {
  const [r, setR] = useState(null);
  const [fout, setFout] = useState(null);
  useEffect(() => {
    let weg = false;
    const haal = () => getJson("/api/thuis/verbruik").then((x) => { if (!weg) { setR(x); setFout(null); } }).catch((e) => !weg && setFout(e.message));
    haal();
    const t = setInterval(() => document.visibilityState === "visible" && haal(), 15 * 60000);
    return () => { weg = true; clearInterval(t); };
  }, []);
  return useMemo(() => {
    if (r?.mode === "live") return { v: r, demo: false };
    if (r?.mode === "demo") return { v: voorbeeld(d.history?.days), demo: true };
    return { v: null, laden: !fout, fout };
  }, [r, fout, d.history]);
}

// ---- Kosten ----
// Huis: netstroom tegen het stroomtarief, eigen zon tegen wat terugleveren had opgebracht.
export function huisKosten(d, tariffs) {
  const t = tariffFor(tariffs, d.date);
  if (t?.stroom == null) return null;
  return (d.huis - d.huisZon) * t.stroom + d.huisZon * (zonWaarde(t, d.date) ?? 0);
}
export const som = (list, f) => list.reduce((n, x) => n + (f(x) || 0), 0);
export const kostenVan = (list, tariffs) => {
  const k = list.map((d) => huisKosten(d, tariffs));
  return !k.length || k.some((x) => x == null) ? null : k.reduce((a, b) => a + b, 0);
};

// ---- Periodes voor de staven ----
const kort = (iso, opt) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", ...opt });
const maandag = (iso) => addDays(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));
export function periodes(dagen, soort, vandaag = nlDate()) {
  const vakken = [];
  if (soort === "dag") for (let i = 13; i >= 0; i--) { const k = addDays(vandaag, -i); vakken.push({ k, van: k, tot: k, label: kort(k, { weekday: "short" }).slice(0, 2), naam: i === 0 ? "vandaag tot nu" : i === 1 ? "gisteren" : kort(k, { weekday: "long", day: "numeric", month: "long" }) }); }
  if (soort === "week") for (let i = 11; i >= 0; i--) { const k = addDays(maandag(vandaag), -7 * i), tot = addDays(k, 6); vakken.push({ k, van: k, tot, label: i % 2 ? "" : kort(k, { day: "numeric" }), naam: `week van ${kort(k, { day: "numeric", month: "long" })}` }); }
  if (soort === "maand") {
    const [y, m] = vandaag.split("-").map(Number);
    for (let i = 11; i >= 0; i--) { const k = new Date(Date.UTC(y, m - 1 - i, 15)).toISOString().slice(0, 7); vakken.push({ k, van: `${k}-01`, tot: `${k}-31`, label: kort(`${k}-15`, { month: "short" })[0], naam: kort(`${k}-15`, { month: "long", year: "numeric" }) }); }
  }
  return vakken.map((x) => {
    const list = dagen.filter((d) => d.date >= x.van && d.date <= x.tot);
    return { ...x, list, dagen: list.length, huis: som(list, (d) => d.huis), auto: som(list, (d) => d.auto), loopt: x.tot >= vandaag };
  });
}

// ---- Vergelijken: met vorig jaar als dat gemeten is, anders met de periode ervoor ----
// f(dag) geeft een getal of null. Uitkomst: { pct, nu, toen, met, n } per dag gemiddeld, of { nodig: dagen }.
const MIN = 7;
export function vergelijk(dagen, f) {
  const goed = dagen.filter((d) => d.vol && f(d) != null);
  const by = new Map(goed.map((d) => [d.date, d]));
  const jaar = goed.filter((d) => d.date.slice(0, 4) === goed.at(-1)?.date.slice(0, 4))
    .map((d) => [d, by.get(`${Number(d.date.slice(0, 4)) - 1}${d.date.slice(4)}`)]).filter(([, b]) => b);
  const uit = (nu, toen, met) => {
    const a = som(nu, f) / nu.length, b = som(toen, f) / toen.length;
    return { nu: a, toen: b, pct: b ? Math.round(((a - b) / b) * 100) : null, met, n: nu.length };
  };
  if (jaar.length >= 28) return uit(jaar.map((x) => x[0]), jaar.map((x) => x[1]), "vorig jaar");
  const n = Math.min(28, Math.floor(goed.length / 2));
  if (n < MIN) return { nodig: 2 * MIN - goed.length };
  return uit(goed.slice(-n), goed.slice(-2 * n, -n), `de ${n} dagen ervoor`);
}

export function maandenTegenVorigJaar(dagen, f, jaar = nlDate().slice(0, 4)) {
  const by = new Map(dagen.filter((d) => d.vol && f(d) != null).map((d) => [d.date, d]));
  return Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, "0"), a = [], b = [];
    for (const [k, d] of by) {
      if (!k.startsWith(`${jaar}-${mm}`)) continue;
      const v = by.get(`${Number(jaar) - 1}${k.slice(4)}`);
      if (v) { a.push(d); b.push(v); }
    }
    const t = som(b, f);
    return a.length >= 10 && t ? Math.round(((som(a, f) - t) / t) * 100) : null;
  });
}

// De laatste n dagen. Is er op dag `op` iets veranderd (v.vanaf) en zijn er sindsdien minstens 3 dagen, dan alleen die van erna:
// anders mengt een gemiddelde oud en nieuw.
export const NA_DAGEN = 3;
export function laatste(list, n, op) {
  const l = list.slice(-n), na = op ? l.filter((d) => d.date > op) : l;
  return na.length >= NA_DAGEN ? na : l;
}

// Wat altijd aan staat: mediaan van het laagste nachtuur, laatste 14 nachten (W).
export const sluipNu = (dagen, op) => mediaan(laatste(dagen.filter((d) => d.sluip != null), 14, op).map((d) => d.sluip));

// Stroom van voor en na de dag dat er iets aan de pomp veranderde. Die dag komt uit je eigen notities (achter de inlog), het
// gemiddelde uit de hele gemeten dagen. De dag zelf telt niet mee: half oud, half nieuw. De nacht ervoor wel, als het overdag was.
export const pompNotitie = (notities) => (notities || []).filter((n) => /pomp/i.test(n.tekst)).sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null;
export function voorNaStroom(dagen, notitie) {
  if (!notitie) return null;
  const op = notitie.date, nachtOud = (notitie.tijd || "") >= "06:00"; // die nacht was voorbij voor de wijziging
  const gem = (l, f) => (l.length ? { v: som(l, f) / l.length, n: l.length } : null);
  const vol = dagen.filter((d) => d.vol && d.date !== op), nacht = dagen.filter((d) => d.sluip != null && (d.date !== op || nachtOud));
  const deel = (l, f, na) => { const voor = gem(l.filter((d) => !na(d)).slice(-28), f); return voor && { voor, na: gem(l.filter(na).slice(-28), f) }; };
  const huis = deel(vol, (d) => d.huis, (d) => d.date > op), sluip = deel(nacht, (d) => d.sluip, (d) => d.date > op);
  return huis || sluip ? { op, kort: kort(op, { day: "numeric", month: "short" }).replace(".", ""), nacht: nachtOud ? addDays(op, 1) : op, huis, sluip } : null;
}

// Het verbruik met de dag van de wijziging erbij. De gemiddelde dag per uur komt dan, net als de cijfers, uit de dagen van erna.
export function naWijziging(v, op) {
  if (!op) return v;
  const alle = v.dagen.filter((d) => d.vol).slice(-28), na = alle.filter((d) => d.date > op);
  if (na.length < NA_DAGEN) return v;
  if (na.length === alle.length) return { ...v, vanaf: op };
  const goed = new Set(na.map((d) => d.date)), by = Array.from({ length: 24 }, () => []);
  for (const [t, huis, auto, zon] of v.uren) if (goed.has(nlDate(t))) by[nlHour(t)].push({ huis, auto, zon });
  const gem = (l, k) => som(l, (x) => x[k]) / l.length;
  return { ...v, vanaf: op, profiel: by.every((l) => l.length) ? by.map((l, hour) => ({ hour, n: l.length, huis: gem(l, "huis"), auto: gem(l, "auto"), zon: gem(l, "zon") })) : v.profiel };
}

// Waar het huis zijn stroom aan kwijt is, in kWh per dag. totaal = gemiddelde dag, basis = het deel dat altijd aan staat,
// apparaten = wat de meetstekker mat. Wat een altijd-aan-apparaat boven het laagste nachtuur gebruikt (een koelkast slaat aan en af),
// gaat af van wat je aanzet. Zo blijft de som gelijk aan de meter, tenzij de metingen samen hoger zijn dan het hele huis.
export function waarHetInZit(totaal, basis, apparaten) {
  const l = apparaten.filter((a) => a.genoeg && a.perDag > 0 && !afEnToe(a.naam)).map((a) => ({ naam: a.naam, kwh: a.perDag, dagen: a.dagen, vast: a.vast, soort: staatAltijdAan(a.naam) ? "altijd" : "soms" }));
  const altijd = l.filter((x) => x.soort === "altijd").sort((a, b) => b.kwh - a.kwh), soms = l.filter((x) => x.soort === "soms").sort((a, b) => b.kwh - a.kwh);
  const onbekend = Math.max(0, basis - som(altijd, (x) => x.kwh)), rest = Math.max(0, totaal - onbekend - som(l, (x) => x.kwh));
  const delen = [...altijd, { naam: "Altijd aan, onbekend", soort: "onbekend", kwh: onbekend }, ...soms, { naam: soms.length ? "De rest die je aanzet" : "Wat je aanzet", soort: "rest", kwh: rest }].filter((x) => x.kwh >= 0.05);
  return { delen, basis, totaal: Math.max(0.01, som(delen, (x) => x.kwh)) };
}

// Waarde van een kWh die je straks minder gebruikt: na het salderen telt het volle stroomtarief.
export function besparing(tariffs) {
  const v = nlDate(), t = tariffFor(tariffs, v < SALDERING_END ? SALDERING_END : v);
  return t?.stroom ?? null;
}

// ---- Gas ----
// Rechte lijn door de stookdagen (onder 15 °C): m³ per graad.
export function stooklijn(pts) {
  const k = pts.filter((p) => p.t < 15), n = k.length;
  if (n < 8) return null;
  const mt = som(k, (p) => p.t) / n, mg = som(k, (p) => p.g) / n, noem = som(k, (p) => (p.t - mt) ** 2);
  if (noem < 10) return null; // te weinig verschil in temperatuur
  const a = som(k, (p) => (p.t - mt) * (p.g - mg)) / noem;
  return a < 0 ? { a, b: mg - a * mt } : null;
}

// Gas dat bij de buitentemperatuur van die dag hoort, volgens je eigen stookdagen. Null als dat niet te zeggen is.
export const gasBijWeer = (l, d) => (l && d.temp != null && d.temp < 15 ? Math.max(0, l.a * d.temp + l.b) : null);
export const gasKosten = (list, tariffs) => {
  const k = list.map((d) => { const p = tariffFor(tariffs, d.date)?.gas; return p == null ? null : d.m3 * p; });
  return !k.length || k.some((x) => x == null) ? null : k.reduce((a, b) => a + b, 0);
};

// ---- Doelen (Inzicht en de widget) ----
// Per doel: hoe sta je ervoor. nu = null zolang er te weinig gemeten is, dan zegt `wacht` wat er nog nodig is.
export function standen(v, tariffs, zomer) {
  const vol = laatste(v.dagen.filter((d) => d.vol), 7, v.vanaf), stroom = besparing(tariffs), gasPrijs = tariffFor(tariffs, nlDate())?.gas;
  const gd = v.gas?.dagen || [], g = gasPrognose(gd, warmDeel(gd, zomer));
  const dagen = (n) => `${n} ${n === 1 ? "dag" : "dagen"}`;
  return {
    huis: { nu: vol.length ? som(vol, (d) => d.huis) / vol.length : null, dec: 1, eenheid: "kWh per dag", wacht: "Er is nog geen hele dag gemeten", hoe: vol.length === 1 ? "laatste hele dag" : `over ${vol.length} hele dagen`, jaar: stroom && 365 * stroom },
    sluip: { nu: sluipNu(v.dagen, v.vanaf), dec: 0, eenheid: "W", wacht: "Er is nog geen nacht gemeten", hoe: "normale nacht", jaar: stroom && 8.76 * stroom },
    gas: { nu: g.jaar ?? null, dec: 0, eenheid: "m³ per jaar", circa: true, wacht: `Nog ${dagen(g.nodig)} meten`, hoe: `verwacht, uit ${dagen(g.n)}`, jaar: gasPrijs },
  };
}

// Het cijfer per doel zoals het op elke dag bovenaan stond. Het laatste punt is dus het cijfer van nu.
export function verloop(v, zomer, n = 60) {
  const ww = warmDeel(v.gas?.dagen || [], zomer);
  const reeks = (l, lijn) => l.map((d, i) => (i < l.length - n ? null : { date: d.date, lijn: lijn(l.slice(0, i + 1)) })).filter(Boolean);
  return {
    huis: reeks(v.dagen.filter((d) => d.vol), (l) => { const w = laatste(l, 7, v.vanaf); return som(w, (d) => d.huis) / w.length; }),
    sluip: reeks(v.dagen.filter((d) => d.sluip != null), (l) => sluipNu(l, v.vanaf)),
    gas: reeks((v.gas?.dagen || []).filter((d) => d.vol && d.temp != null), (l) => gasPrognose(l, ww).jaar ?? null),
  };
}

// Een doel of gemiddelde (per dag) voor een staaf: alleen de gemeten tijd telt, anders lijkt een halve week altijd zuinig.
// Een losse dag krijgt het hele dagbedrag, ook als hij nog loopt.
export const perVak = (x, soort, dag) => (dag == null ? null : soort === "dag" ? dag : dag * som(x.list, (d) => Math.min(24, d.uren) / 24) || null);
// Het gemiddelde voor stroom gaat mee met het seizoen, dus elke dag van het vak heeft zijn eigen bedrag.
export function gemPerVak(x, soort, kwhJaar) {
  if (kwhJaar == null) return null;
  return soort === "dag" ? stroomOpDag(kwhJaar, x.k) : som(x.list, (d) => (stroomOpDag(kwhJaar, d.date) * Math.min(24, d.uren)) / 24) || null;
}
// Voor gas hangt het dagbedrag aan het weer. Dagen zonder temperatuur tellen als het gemiddelde van de rest van het vak.
export function gasPerVak(x, soort, jaar, ww) {
  const l = x.list.filter((d) => d.temp != null), tijd = (d) => (soort === "dag" ? 1 : Math.min(24, d.uren) / 24), t = som(l, tijd);
  return jaar == null || !t ? null : (jaar * som(l, (d) => jaardeel(d.date, d.temp, ww) * tijd(d)) * som(x.list, tijd)) / t;
}

// ---- Wat deze maand ongeveer kost (widgets) ----
// Hele gemeten dagen tellen zoals ze waren. Elke andere dag van de maand, dus ook vandaag en dagen van voor de eerste
// meting, telt als het gemiddelde van de laatste hele dagen. Stroom is huis en auto samen, min wat terug naar het net ging.
export const MAAND_MIN = 3;
const vijf = (x) => Math.round(x / 5) * 5;
export function maandKosten(v, tariffs, vandaag = nlDate()) {
  const goed = (l) => (l || []).filter((d) => d.vol && d.date < vandaag);
  const dagen = goed(v.dagen), gas = goed(v.gas?.dagen);
  if (dagen.length < MAAND_MIN) return { nodig: MAAND_MIN - dagen.length };
  const metGas = gas.length >= MAAND_MIN;
  const af = (d) => d.huis - d.huisZon + d.auto - d.autoZon;
  const gem = (l, f) => som(l.slice(-14), f) / Math.min(14, l.length);
  const gewoon = { af: gem(dagen, af), terug: gem(dagen, (d) => d.exp), auto: gem(dagen, (d) => d.auto), m3: metGas ? gem(gas, (d) => d.m3) : 0 };
  const opDag = new Map(dagen.map((d) => [d.date, d])), gasOp = new Map(gas.map((d) => [d.date, d.m3]));
  const [y, m] = vandaag.split("-").map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let stroom = 0, gasEur = 0, vast = 0, metVast = false, werk = 0, gemeten = 0;
  for (let i = 1; i <= n; i++) {
    const date = `${vandaag.slice(0, 8)}${String(i).padStart(2, "0")}`, t = tariffFor(tariffs, date), d = opDag.get(date), zon = zonWaarde(t, date);
    if (t?.stroom == null || zon == null || (metGas && t.gas == null)) return { geenTarief: true };
    if (d) gemeten += 1;
    stroom += (d ? af(d) : gewoon.af) * t.stroom - (d ? d.exp : gewoon.terug) * zon;
    gasEur += (gasOp.get(date) ?? gewoon.m3) * (t.gas ?? 0);
    werk += (d ? d.auto : gewoon.auto) * (t.laad ?? 0);
    const posten = [t.vast, t.net, t.gasVast, t.gasNet];
    if (posten.some((x) => x != null)) { metVast = true; vast += (posten.reduce((a, b) => a + (b ?? 0), 0) - (t.korting ?? 0) / 12) / n; }
  }
  const delen = { stroom: vijf(stroom), gas: metGas ? vijf(gasEur) : null, vast: metVast ? vijf(vast) : null };
  return { ...delen, totaal: delen.stroom + (delen.gas ?? 0) + (delen.vast ?? 0), werk: vijf(werk), gemeten, dagen: n, naam: kort(vandaag, { month: "long" }), kort: kort(vandaag, { month: "short" }).replace(".", "") };
}
