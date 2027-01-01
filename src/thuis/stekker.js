// De meetstekker die van apparaat naar apparaat gaat: welk apparaat erin zit en wat het gebruikt. Eén gedeelde stand voor
// Dag, Huis en het scherm Meetstekker. Het rekenwerk staat in api/_lib/stekker.js.
import { useEffect, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";
import { bijTerugkomst } from "./terug.js";
import { STEKKER } from "../../api/_lib/thuis-config.js";
import { DAG, LIJST, WEEK, loopt, perApparaat, sleutel, waarde } from "../../api/_lib/stekker.js";
import { tariffFor } from "../calc.js";
import { nlDate } from "./format.js";

const PAD = "/api/thuis/stekker";
let stand = { metingen: null, demo: false, gekoppeld: false, fout: null };
const subs = new Set();
const zet = (n) => { stand = { ...stand, ...n }; subs.forEach((f) => f(stand)); };

// Zonder inlog en Home Assistant (demo): een verzonnen voorbeeld, overal als voorbeeld gelabeld.
const voorbeeld = (now) => [
  { id: "v1", naam: "Vriezer bijkeuken", start: now - 2.4 * DAG, begin: 11.42, eind: null, stand: 13.1, op: now },
  { id: "v2", naam: "Quooker", start: now - 9.4 * DAG, begin: 5.1, eind: now - 2.4 * DAG, stand: 11.42, op: now - 2.4 * DAG },
];

let versie = 0;
async function laad() {
  const v = versie;
  try {
    const r = await getJson(PAD);
    if (v !== versie) return; // intussen iets gewijzigd: dit antwoord is oud
    if (r.mode === "demo") zet({ demo: true, metingen: voorbeeld(Date.now()), fout: null });
    else zet({ demo: false, metingen: r.metingen, gekoppeld: r.gekoppeld, fout: null });
  } catch (e) { if (v === versie) zet({ fout: e.message }); }
}
async function stuur(werk) {
  if (stand.demo) throw new Error("Dit is een voorbeeld: meten kan pas als je bent ingelogd");
  versie++;
  const r = await werk();
  versie++;
  zet({ metingen: r.metingen, fout: null });
  laad();
}
export const begin = (x) => stuur(() => postJson(PAD, x));
export const leesAf = (id, kwh) => stuur(() => postJson(PAD, { id, stand: kwh }));
export const stop = (id, kwh) => stuur(() => postJson(PAD, { id, stop: true, stand: kwh }));
export const wijzig = (id, x) => stuur(() => postJson(PAD, { id, wijzig: x }));
export const verwijder = (id) => stuur(() => delJson(`${PAD}?id=${encodeURIComponent(id)}`));

// Alles wat de schermen nodig hebben. w en kwh zijn van dit moment, alleen als de stekker in Home Assistant zit.
export function useStekker(d, now = Date.now()) {
  const [s, setS] = useState(stand);
  useEffect(() => {
    subs.add(setS);
    if (subs.size === 1) laad(); else setS(stand);
    const zicht = () => document.visibilityState === "visible" && subs.values().next().value === setS && laad();
    const t = setInterval(zicht, 5 * 60000), klaar = bijTerugkomst(zicht);
    return () => { subs.delete(setS); clearInterval(t); klaar(); };
  }, []);
  const ha = d.live && !d.stil ? d.states : null;
  const w = waarde(ha?.[STEKKER.w]), kwh = waarde(ha?.[STEKKER.kwh]);
  const stroom = tariffFor(d.settings?.tariffs, nlDate())?.stroom ?? null;
  const lijst = perApparaat(s.metingen || [], kwh, now).map((a) => ({ ...a, eur: a.perJaar == null || stroom == null ? null : a.perJaar * stroom }));
  const nu = loopt(s.metingen);
  const dag = nu ? Math.floor((now - nu.start) / DAG) + 1 : null;
  const gehad = new Set(lijst.filter((a) => a.loopt || a.genoeg).map((a) => sleutel(a.naam)));
  return {
    ...s, w, kwh, stroom, nu, dag, weekVol: nu != null && now - nu.start >= WEEK * DAG,
    app: lijst.find((a) => a.loopt) || null,
    klaar: lijst.filter((a) => !a.loopt && a.dagen > 0).sort((a, b) => (b.perJaar ?? -1) - (a.perJaar ?? -1)),
    // Korter dan een dag gemeten telt nog niet als gehad.
    todo: LIJST.filter((x) => !gehad.has(sleutel(x.naam))).map((x) => x.naam),
  };
}
