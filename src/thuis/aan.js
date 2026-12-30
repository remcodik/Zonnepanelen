// Welke apparaten staan nu aan? Voor de regel op Dag. Alleen wat de app echt weet, in deze volgorde:
//   1. gemeten of doorgegeven door Home Assistant: auto, tv, Roomba, Home Connect, meetstekkers
//   2. door Remco genoteerd (beurten)
//   3. onbekend: het huis vraagt al minstens 5 minuten veel meer dan normaal. Vaatwasser, wasmachine, oven en
//      inductie trekken allemaal rond de 2 kW, dus de app raadt niet welke het is, maar vraagt het.
// Wat altijd aan staat (koelkast, vriezer, wifi) hoort hier niet in.
import { nf, time } from "./format.js";
import { APPARATEN, ongezien, soort } from "./beurten.js";
import { P } from "./icons.jsx";
import { roombaStand } from "./roomba.js";

const KIND = {
  vaatwasser: ["vaat", "Vaatwasser"], wasmachine: ["was", "Wasmachine"], droger: ["droger", "Droger"], oven: ["oven", "Oven"], magnetron: ["magnetron", "Magnetron"], kookplaat: ["kook", "Inductie"],
  tv: ["tv", "Tv"],
};
// Meetstekkers hebben geen soort, alleen een naam.
const NAAM = [[/vaat|dish/i, "vaatwasser"], [/droog|droger|dryer/i, "droger"], [/magnetron|microwave/i, "magnetron"], [/oven/i, "oven"], [/kook|inductie|hob/i, "kookplaat"], [/\bwas|wasmachine|washer/i, "wasmachine"], [/\btv|televisie/i, "tv"]];
const ALTIJD = /koel|vries|fridge|freezer|router|ventilatie|bridge/i;
const KLEUR = { tv: "#9B7BFF" };
const ZWAAR = new Set(["vaat", "was", "droger", "oven", "magnetron", "kook"]);
export const GROOT = 1000; // zoveel W boven normaal is vrijwel zeker iets dat verwarmt
const NORMAAL = 400; // zolang er vandaag nog te weinig gemeten is

export const watt = (w) => (w >= 995 ? `${nf(w / 1000, 1)} kW` : `${nf(w)} W`);

// Huisverbruik van vandaag per 5 minuten (W), gaten = null.
const huisReeks = (log) => (log?.mode === "live" ? log.net.map((n, i) => { const z = log.zon[i]; return n == null || z == null ? null : Math.max(0, z + n - (log.auto[i] ?? 0)); }) : []);

// Loopt er iets groots dat we niet kennen? { w, sinds } of null.
export function onbekend(huisW, log, now) {
  const r = huisReeks(log), goed = r.filter((v) => v != null).sort((a, b) => a - b);
  const normaal = goed.length >= 24 ? goed[Math.floor(goed.length * 0.2)] : NORMAAL;
  if (huisW == null || huisW - normaal < GROOT) return null;
  // Het laatste vakje loopt nog; minstens één heel vakje moet het ook laten zien, anders is het een waterkoker.
  const stap = (log?.step || 5) * 60000, heel = r.map((v, i) => [v, log.start + i * stap]).filter(([, t]) => t + stap <= now);
  let sinds = null;
  for (let i = heel.length - 1; i >= 0 && heel[i][0] != null && heel[i][0] - normaal >= GROOT * 0.6; i--) sinds = heel[i][1];
  return sinds == null || now - heel.at(-1)[1] > 4 * stap ? null : { w: Math.round(huisW - normaal), sinds };
}

export function nuAan(d, log, beurten, now) {
  const uit = new Map(), zet = (id, x) => { if (!uit.has(id)) uit.set(id, { id, ...x }); };
  const e = d.energy, vb = !d.live;
  // Is de Pi weg, dan weet de app niet wat er nu aanstaat: alleen wat genoteerd is.
  if (d.stil) { /* niets uit Home Assistant */ } else if (e.auto > 50) zet("auto", { naam: "Auto laadt", tekst: watt(e.auto), icon: P.laden, kleur: "var(--car)", naar: ["laden"] });
  else if (d.car.climate) zet("auto", { naam: "Auto warmt op", icon: P.heat, kleur: "var(--car)", naar: ["laden"] });
  for (const x of (!d.stil && d.verbruikers) || []) {
    const kind = x.kind || (x.how === "gemeten" && !x.lamp && !ALTIJD.test(x.name) ? NAAM.find(([re]) => re.test(x.name))?.[1] : null);
    // De Roomba staat erbij zolang hij niet op het dock is, ook als hij stilstaat. Heeft hij je nodig, dan vooraan.
    if (kind === "stofzuiger") {
      const s = roombaStand(x);
      if (s && !s.dock) zet("roomba", { naam: "Roomba", tekst: s.tekst, kort: s.kort, icon: P.roomba, kleur: s.kleur, let: s.let, naar: ["huis", "roomba"] });
      continue;
    }
    if (!KIND[kind] || x.w < 15) continue;
    const [id, naam] = KIND[kind];
    zet(id, { naam, tekst: x.how === "gemeten" ? watt(x.w) : x.eind ? `tot ${time(x.eind)}` : "", icon: P[id], kleur: APPARATEN[id]?.kleur || KLEUR[id], naar: ["huis", { tv: "tv", vaat: "vaat" }[id] || "meten"] });
  }
  const nu = Math.max(now, Date.now()); // de klok van Dag tikt per minuut, een net genoteerde of beëindigde beurt moet meteen kloppen
  if (!vb) for (const b of beurten || []) {
    if (b.start > nu || (!b.open && b.eind <= nu) || b.om) continue;
    // Kent Home Assistant hem ook, dan hoort de genoteerde eindtijd bij dezelfde knop.
    const al = uit.get(b.app);
    if (al) { al.beurt = b; al.tekst ||= `tot ${time(b.eind)}`; continue; }
    zet(b.app === "vrij" ? b.id : b.app, { beurt: b.open ? null : b, naam: soort(b).naam, tekst: b.open ? "wordt gemeten" : `tot ${time(b.eind)}`, icon: P[b.app] || P.nu, kleur: soort(b).kleur, naar: ["huis", "beurten"] });
  }
  // Klaar, en nog niet weggetikt. Draait hetzelfde apparaat weer (of volgens Home Assistant nog), dan geen melding.
  const klaar = new Map();
  if (!vb) for (const b of ongezien(beurten, nu)) {
    if (!uit.has(b.app) && !(klaar.get(b.app)?.eind > b.eind)) klaar.set(b.app, { id: `klaar-${b.app}`, naam: `${soort(b).naam} klaar`, tekst: time(b.eind), icon: P.check, kleur: "#5FE0A0", klaar: b.app, eind: b.eind });
  }
  // Draait er al iets zwaars dat we kennen, dan is het extra verbruik niet toe te wijzen.
  const zwaar = [...uit.keys()].some((id) => ZWAAR.has(id)) || d.car.climate;
  const o = d.live && !d.stil && !zwaar ? onbekend(e.huis, log, now) : null;
  if (o) zet("onbekend", { naam: "Wat staat er aan?", tekst: `±${watt(o.w)}`, icon: P.info, kleur: "var(--sunf)", vraag: o });
  const aan = [...uit.values()];
  return [...aan.filter((x) => x.let), ...klaar.values(), ...aan.filter((x) => !x.let)];
}
