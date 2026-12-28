// Ring-deurbel: wanneer er is aangebeld of beweging was, batterij, gong en bewegingsdetectie.
import { DEVICES } from "../../api/_lib/thuis-config.js";
import { nlDate, addDays } from "./format.js";

const B = DEVICES.deurbel;
const tijd = (x) => Date.parse(x || "") || null; // "unknown" en "unavailable" worden null

export function deurbelStand(states) {
  if (!states?.[B.ding] && !states?.[B.activiteit]) return null;
  // Een event heeft als stand het tijdstip van de laatste keer. "Laatste activiteit" komt uit de geschiedenis
  // van Ring zelf en vangt op wat HA miste, bijvoorbeeld toen de Pi uit stond.
  const act = states[B.activiteit];
  const laatst = (e, soort) => Math.max(tijd(states[e]?.state) || 0, act?.category === soort ? tijd(act.state) || 0 : 0) || null;
  const stand = (e) => (["on", "off"].includes(states[e]?.state) ? states[e].state === "on" : null);
  const pct = Number.parseFloat(states[B.batterij]?.state);
  return {
    aangebeld: laatst(B.ding, "ding"),
    beweging: laatst(B.beweging, "motion"),
    batterij: Number.isFinite(pct) ? Math.round(pct) : null,
    gong: stand(B.gong),
    detectie: stand(B.detectie),
    stuk: ["unavailable", undefined].includes(states[B.ding]?.state), // HA hoort de bel nu niet
  };
}

// Geschiedenis per dag, vandaag bovenaan, tot de dag waarop Home Assistant de deurbel leerde kennen.
export function perDag({ aangebeld, beweging, sinds }) {
  const oudst = Math.min(sinds ?? Infinity, ...aangebeld, ...beweging);
  if (!Number.isFinite(oudst)) return [];
  const op = (lijst, dag) => lijst.filter((t) => nlDate(t) === dag);
  const uit = [];
  for (let dag = nlDate(); dag >= nlDate(oudst) && uit.length < 7; dag = addDays(dag, -1)) uit.push({ dag, bel: op(aangebeld, dag), beweging: op(beweging, dag) });
  return uit;
}
