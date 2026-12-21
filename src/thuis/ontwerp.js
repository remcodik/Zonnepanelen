// Welk ontwerp de app toont: "horizon" (nieuw) of "vorig". Keuze per toestel; alles eronder is gedeeld.
const KEY = "thuis:ontwerp";
export const ontwerp = () => (localStorage.getItem(KEY) === "vorig" ? "vorig" : "horizon");
export function kiesOntwerp(v) {
  localStorage.setItem(KEY, v);
  window.dispatchEvent(new Event("thuis:ontwerp"));
}
// Tabbladen heten in de horizon anders; gedeelde schermen gebruiken deze namen in hun uitleg.
const NAMEN = { nu: "Dag", lampen: "Licht", laden: "Auto", zuinig: "Verbruik" };
const VORIG = { nu: "Nu", lampen: "Lampen", laden: "Laden", zuinig: "Zuinig" };
export const tabNaam = (k) => (ontwerp() === "vorig" ? VORIG : NAMEN)[k];
