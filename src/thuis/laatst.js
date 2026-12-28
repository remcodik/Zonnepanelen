// De laatst gemeten stand van het huis, bewaard op dit toestel. Is de Pi onbereikbaar, dan toont de app die
// (met de tijd erbij) of streepjes, nooit voorbeeldcijfers. Uitloggen wist hem.
const KEY = "thuis:laatst";
const DAG = "thuis:laatst-dag";
const BASIS = "thuis:huisbasis";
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
export function bewaarDag(r) {
  if (r?.mode !== "live") return;
  zet(DAG, r);
  const w = nachtBasis(r);
  if (w != null) zet(BASIS, { w, at: r.start });
}
// Wat er vannacht altijd aanstond (W), uit de 5-minutenmetingen tussen 0 en 6 uur zonder laden.
export function nachtBasis({ start, step, zon, net, auto }) {
  const uit = [];
  for (let i = 0; i < Math.min(net?.length || 0, 360 / step); i++) {
    if (net[i] == null || auto?.[i] > 50 || Date.now() < start + (i + 1) * step * 60000) continue;
    uit.push(Math.max(0, zon?.[i] ?? 0) + net[i]);
  }
  if (uit.length < 24) return null; // minder dan 2 uur gemeten: te weinig
  return Math.max(0, Math.round(uit.sort((a, b) => a - b)[Math.floor(uit.length * 0.2)] / 10) * 10);
}
export const leesBasis = () => { const b = lees(BASIS); return b?.w > 0 && Date.now() - b.at < 3 * 86400000 ? b.w : null; };
export function wisLaatst() { vorige = 0; [KEY, DAG, BASIS].forEach((k) => localStorage.removeItem(k)); }
