// Beurten van vaatwasser, wasmachine, droger, oven en inductie, plus korte proeven: noteren, ophalen, kosten. Het rekenwerk staat in
// api/_lib/beurten.js. Eén gedeelde stand, zodat de knoppen en het scherm hetzelfde laten zien.
import { bijTerugkomst } from "./terug.js";
import { useEffect, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";
import { nlDate, time } from "./format.js";
import { tariffFor, zonWaarde } from "../calc.js";
import { APPARATEN as SPEC, meetBeurt, meetVrij, MIN, STAP, RAND, VRIJ, ALTIJD, isAltijd } from "../../api/_lib/beurten.js";

export const APPARATEN = {
  vaat: { ...SPEC.vaat, kleur: "var(--gas)", kort: "vaatwas" },
  was: { ...SPEC.was, kleur: "var(--grid)", kort: "was" },
  oven: { ...SPEC.oven, kleur: "var(--sunf)", kort: "oven" },
  magnetron: { ...SPEC.magnetron, kleur: "#4DB6E8", kort: "magnetron" },
  kook: { ...SPEC.kook, kleur: "#FF8A5C", kort: "inductie" },
  droger: { ...SPEC.droger, kleur: "#A98CFF", kort: "droger" },
};
// Ook voor een vrije meetproef: die heeft een eigen naam.
export const VENTILATIE = { ...ALTIJD, kleur: "#3FB8AF" };
export const soort = (b) => APPARATEN[b.app] || (isAltijd(b.naam) && { ...VENTILATIE, naam: b.naam }) || { naam: b.naam, kleur: "var(--car)", kort: b.naam };
const PAD = "/api/thuis/beurten";

let stand = { beurten: null, demo: false, fout: null };
const subs = new Set();
const zet = (n) => { stand = { ...stand, ...n }; subs.forEach((f) => f(stand)); };
const sorteer = (l) => [...l].sort((a, b) => b.start - a.start);

// ---- Voorbeeld zonder Home Assistant: nagebootste meter, echte berekening ----
const VERWARM = { vaat: [[15, 28, 2050], [28, 125, 60], [125, 135, 2050], [135, 210, 20]], was: [[8, 22, 2000], [22, 45, 130], [45, 60, 380]], oven: [[0, 10, 2500], [10, 30, 900]], magnetron: [[0, 1, 1300]], kook: [[0, 6, 2200], [6, 30, 700]], droger: [[0, 110, 2300]] };
function demoMeet(b, now) {
  const punten = [];
  for (let t = Math.floor((b.start - RAND) / STAP) * STAP; t < Math.min(now, b.eind + RAND + STAP); t += STAP) {
    const m = (t - b.start) / MIN, golf = Math.sin(t / 7e5 + b.start / 1e7);
    const extra = VERWARM[b.app].reduce((n, [van, tot, w]) => n + (w * Math.max(0, Math.min(tot, m + 5) - Math.max(van, m))) / 5, 0) * (b.f || 1);
    const kook = b.kook && m >= 45 && m < 75 ? 2900 : 0;
    punten.push({ t, net: 330 + 45 * golf + extra + kook, auto: 0, huis: 330 + 45 * golf + extra + kook });
  }
  return meetBeurt(punten, b, [], now);
}
function demoVrij(b, now, alle) {
  if (b.open || now < b.eind + VRIJ.na) return null;
  const van = Math.floor((b.start - VRIJ.rand) / VRIJ.stap) * VRIJ.stap, raster = [], w = b.w ?? 60;
  for (let t = van; t < b.eind + VRIJ.rand; t += VRIJ.stap) {
    const in_ = t >= b.start && t < b.eind;
    raster.push(330 + 14 * Math.sin(t / 9e4) + 8 * Math.sin(t / 1.7e4) + (in_ !== Boolean(b.om) ? w : 0));
  }
  return meetVrij(raster, van, b, { andere: alle.filter((x) => x.app === "vrij" && x.id !== b.id) }, now);
}
function voorbeeld(now) {
  const op = (dagen, uur, min) => { const x = new Date(now - dagen * 86400000); x.setHours(uur, min, 0, 0); return x.getTime(); };
  return [["was", 1, 10, 5, 1.05], ["vaat", 1, 20, 15, 1], ["vaat", 3, 19, 40, 1.06], ["oven", 2, 17, 30, 1], ["was", 4, 9, 30, 0.7], ["vaat", 5, 17, 50, 1, true], ["vaat", 7, 20, 30, 0.95]]
    .map(([app, d, u, m, f, kook], i) => { const start = op(d, u, m); return { id: `v${i}`, app, start, eind: start + SPEC[app].duur * MIN, f, kook }; })
    .concat([["Koelkast", 1, 14, 10, 85, true], ["Leeslamp", 2, 20, 45, 8], ...[0, 4, 8].map((m, i) => [ALTIJD.naam, 1, 11, 10 + m, 35 + i, true, 2]), ["Tv", 2, 21, 30, 104, false, 2], ["Tv", 2, 21, 35, 97, false, 2], ["Tv", 2, 21, 40, 101, false, 2]].map(([naam, d, u, m, w, om, duur = 15], i) => { const start = op(d, u, m); return { id: `p${i}`, app: "vrij", naam, om: Boolean(om), start, eind: start + duur * MIN, w }; }));
}
const demoLijst = (l, now = Date.now()) => sorteer(l).map((b) => ({ ...b, uit: b.app === "vrij" ? demoVrij(b, now, l) : demoMeet(b, now) }));

let bezig = false;
async function laad() {
  if (bezig) return;
  bezig = true;
  try {
    const r = await getJson(PAD);
    if (r.mode === "demo") zet({ demo: true, beurten: demoLijst(stand.demo && stand.beurten ? stand.beurten : voorbeeld(Date.now())), fout: null });
    else zet({ demo: false, beurten: r.beurten, fout: r.fout || null });
  } catch (e) { zet({ fout: e.message }); }
  bezig = false;
}

// gezien = geen melding "klaar" op Dag meer; elke gewone wijziging zet dat terug.
export async function bewaar(b, gezien = false) {
  if (stand.demo) {
    if (stand.beurten.some((x) => x.id !== b.id && x.app === b.app && x.start < b.eind && (x.open || x.eind > b.start))) throw new Error(`${SPEC[b.app]?.naam || "Een andere meetproef"} staat in die tijd al genoteerd`);
    return zet({ beurten: demoLijst([...stand.beurten.filter((x) => x.id !== b.id), { ...b, id: b.id || `d${Date.now()}` }]) });
  }
  const { beurt } = await postJson(PAD, { id: b.id, app: b.app, start: b.start, eind: b.eind, naam: b.naam, om: b.om, open: b.open, gezien });
  zet({ beurten: sorteer([...(stand.beurten || []).filter((x) => x.id !== beurt.id), { ...beurt, uit: null }]) });
  laad();
}
export async function verwijder(id) {
  if (!stand.demo) await delJson(`${PAD}?id=${id}`);
  zet({ beurten: stand.beurten.filter((x) => x.id !== id) });
}

// Een meetproef loopt door tot Remco zegt dat het apparaat weer terug is.
export const loopt = (b, now = Date.now()) => Boolean(b.open) || b.eind > now;
// Loopt nu, of staat klaar om later te starten.
export const lopend = (app, now = Date.now()) => (stand.beurten || []).find((b) => b.app === app && loopt(b, now)) || null;
// Altijd Remco's vaste standaardtijd; een aangepaste eindtijd geldt alleen voor die ene beurt.
export const duurVan = (app) => SPEC[app].duur;
export const kortst = (app) => (app === "vrij" ? VRIJ.kort : SPEC[app].min ?? 5);
export const stapVan = (app) => ({ magnetron: 1, oven: 5, kook: 5 })[app] || 15;
export const begin = (app) => { const start = Date.now(); return bewaar({ app, start, eind: start + duurVan(app) * MIN }); };
export const beginProef = (naam, om, duur) => { const start = Date.now(); return bewaar({ app: "vrij", naam, om, open: true, start, eind: start + duur * MIN }); };
export async function klaarNu(b) {
  await bewaar({ ...b, open: false, eind: Math.max(Date.now(), b.start + kortst(b.app) * MIN) }, true);
  if (b.app === "vrij") setTimeout(laad, VRIJ.na + 20000); // uitkomst meteen tonen als het scherm open blijft
}

// Vanzelf klaar op de eindtijd: per apparaat de laatste beurt die Remco nog niet wegtikte. Een week terug, en een dag
// voor beurten van voor deze melding. De magnetron is te kort om te melden.
const DAG = 86400000;
export const ongezien = (beurten, now) => (beurten || []).filter((b) => b.app !== "vrij" && b.app !== "magnetron" && !b.gezien && b.eind <= now && b.eind > now - (b.gezien === false ? 7 : 1) * DAG);
export const gezien = (app) => Promise.all(ongezien(stand.beurten, Date.now()).filter((b) => b.app === app).map((b) => bewaar(b, true)));

// Knop voor de knoppenrijen: noteert alleen, zet het apparaat zelf niet aan.
export function beurtKnop(app, say) {
  const a = APPARATEN[app], l = lopend(app), aan = l && l.start <= Date.now();
  const doe = (p, tekst) => p.then(() => say(tekst)).catch((e) => say(e.message));
  return {
    k: aan ? `${a.kort[0].toUpperCase()}${a.kort.slice(1)} klaar` : `Meet ${a.kort}`, t: `${a.naam} meten`, on: Boolean(aan),
    s: l ? (aan ? `Loopt sinds ${time(l.start)}. Tik als hij klaar is` : `Begint om ${time(l.start)}`) : "Tik als je hem aanzet. De app schat het verbruik",
    run: () => (aan ? doe(klaarNu(l), `${a.naam} klaar. De schatting komt over ruim een uur`)
      : l ? say(`${a.naam} staat genoteerd voor ${time(l.start)}`)
      : doe(begin(app), `${a.naam} genoteerd om ${time(Date.now())}`)),
  };
}

export function useBeurten() {
  const [s, setS] = useState(stand);
  useEffect(() => {
    subs.add(setS);
    if (subs.size === 1) laad(); else setS(stand);
    const zicht = () => document.visibilityState === "visible" && subs.values().next().value === setS && laad();
    const t = setInterval(zicht, 5 * MIN);
    const klaar = bijTerugkomst(zicht);
    return () => { subs.delete(setS); clearInterval(t); klaar(); };
  }, []);
  return s;
}

// Kosten: wat van het net kwam tegen het stroomtarief, eigen zon tegen wat terugleveren had opgebracht.
export function kosten(b, tariffs, kwh = b.uit?.kwh) {
  const dag = nlDate(b.start), t = tariffFor(tariffs, dag), net = b.uit?.net ?? 1;
  if (kwh == null || t?.stroom == null) return null;
  return kwh * (net * t.stroom + (1 - net) * (zonWaarde(t, dag) ?? 0));
}
