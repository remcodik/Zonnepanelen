// Slimme regels die vandaag nog een sein kunnen geven, en welke daarvan voor vandaag zijn afgevinkt.
// Afvinken geldt alleen vandaag: het staat met de datum erbij in input_text.auto_morgen (api/_lib/automorgen.js),
// en de regels in Home Assistant lezen dat zelf (regels.js).
import { DEVICES, HELPERS } from "../../api/_lib/thuis-config.js";
import { addDays, nlDate, nlHour } from "./format.js";

export const ROOD_OP_DAG = 17; // vanaf dit uur staat "Auto moet nog laden" op Dag

// Tekst "2026-12-29 190 2026-12-28 laden vol" -> ["laden", "vol"], maar alleen als de tweede datum vandaag is.
export function overslaan(states, now = Date.now()) {
  const s = String(states?.[HELPERS.autoMorgen]?.state || "").split(" ");
  return s[2] === nlDate(now) ? s.slice(3) : [];
}

const getal = (states, e) => {
  const v = parseFloat(states?.[e]?.state);
  return Number.isFinite(v) ? v : null;
};

// Zelfde voorwaarden als de rode regel, behalve of er iemand thuis is.
export function moetNogLaden(d, now) {
  const K = DEVICES.skoda, [dag, km] = String(d.states?.[HELPERS.autoMorgen]?.state || "").split(" ");
  const bereik = getal(d.states, K.range), accu = getal(d.states, K.soc), limiet = getal(d.states, K.limit) ?? 80;
  return dag === addDays(nlDate(now), 1) && bereik != null && accu != null && bereik < Number(km) && accu < limiet - 2 && !d.car.charging && !d.car.meldtLaden;
}

// Wat er op Dag af te vinken is, belangrijkste eerst.
export function seinen(d, now = Date.now()) {
  if (!d.live || d.weg || !d.states?.[HELPERS.autoMorgen]) return [];
  const uur = nlHour(now), over = overslaan(d.states, now);
  const aan = (id) => !over.includes(id) && d.rules.some((r) => r.id === id && r.known && r.on);
  const laat = nlDate(now + 30 * 60000) !== nlDate(now); // na 23:30 komt er niets meer
  if (laat || uur < 7) return [];
  return [
    aan("laden") && uur >= ROOD_OP_DAG && moetNogLaden(d, now) && { id: "laden", titel: "Auto moet nog laden", sub: "rood, 21:30" },
    aan("vol") && (d.car.charging || d.car.meldtLaden) && { id: "vol", titel: "Auto laadt", sub: "groen als hij vol is" },
    aan("klaar") && d.states[DEVICES.vaat.state]?.state === "run" && { id: "klaar", titel: "Vaatwasser draait", sub: "blauw als hij klaar is" },
  ].filter(Boolean);
}
