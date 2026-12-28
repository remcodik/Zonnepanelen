// De laatst gemeten stand van het huis, bewaard op dit toestel. Is de Pi onbereikbaar, dan toont de app die
// (met de tijd erbij) of streepjes, nooit voorbeeldcijfers. Uitloggen wist hem.
const KEY = "thuis:laatst";
const DAG = "thuis:laatst-dag";
const OM_DE = 60000; // de app haalt elke 10 s op; bewaren hoeft niet zo vaak
let vorige = 0;

const lees = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const zet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* opslag vol of uit: dan alleen in het geheugen */ } };

export const leesLaatst = () => { const x = lees(KEY); return x?.states && x.fetched_at ? x : null; };
export function bewaarLaatst(r) {
  if (Date.now() - vorige < OM_DE) return;
  vorige = Date.now();
  zet(KEY, { states: r.states, devices: r.devices, haUrl: r.haUrl, fetched_at: r.fetched_at });
}
export const leesDag = () => lees(DAG); // verloop van de dag; model.js gebruikt het alleen als het van vandaag is
export const bewaarDag = (r) => r?.mode === "live" && zet(DAG, r);
export function wisLaatst() { vorige = 0; [KEY, DAG].forEach((k) => localStorage.removeItem(k)); }
