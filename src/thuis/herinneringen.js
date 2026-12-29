// Herinneringen van de iPhone, via de takenlijst in Home Assistant. De stand van die lijst komt mee met
// /api/thuis/state; alleen als hij verandert (of na 5 minuten) halen we de titels opnieuw op.
import { useCallback, useEffect, useState } from "react";
import { TAKEN } from "../../api/_lib/thuis-config.js";
import { getJson, postJson } from "./api.js";
import { addDays, nlDate, time } from "./format.js";
import { bijTerugkomst } from "./terug.js";

const dagVan = (due) => (due.length === 10 ? due : nlDate(Date.parse(due)));

// Wanneer: te laat, vandaag, morgen of een datum. rang: 0 = te laat, 1 = vandaag, 2 = later, 3 = geen datum.
export function wanneer(due, now) {
  if (!due) return { rang: 3, tekst: "" };
  const metTijd = due.length > 10;
  const dag = dagVan(due), vandaag = nlDate(now), klok = metTijd ? time(Date.parse(due)) : "";
  const later = Math.round((Date.parse(dag) - Date.parse(vandaag)) / 864e5);
  if (later < 0) return { rang: 0, tekst: later === -1 ? "gisteren" : `${-later} dagen te laat` };
  if (later === 0) return { rang: metTijd && Date.parse(due) < now ? 0 : 1, tekst: klok ? `vandaag ${klok}` : "vandaag" };
  const naam = later === 1 ? "morgen" : new Date(`${dag}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam", ...(later < 7 ? { weekday: "long" } : { day: "numeric", month: "short" }) });
  return { rang: 2, tekst: klok ? `${naam} ${klok}` : naam };
}

// Met datum eerst, vroegste bovenaan; zonder datum in de volgorde van de lijst.
const sleutel = (x) => (x.due ? (x.due.length === 10 ? Date.parse(`${x.due}T23:59:00`) : Date.parse(x.due)) : Infinity);
export const opDatum = (a, b) => { const p = sleutel(a), q = sleutel(b); return p === q ? 0 : p - q; };

// Hoort een taak op Dag? Remco's eigen keuze gaat voor; anders alles zonder datum, en met een datum
// vanaf een week van tevoren (te laat blijft staan).
export function hoortOpDag(x, keuze, now = Date.now()) {
  if (typeof keuze[x.uid] === "boolean") return keuze[x.uid];
  return !x.due || dagVan(x.due) <= addDays(nlDate(now), 7);
}

export function useHerinneringen(d, open) {
  const st = d.live ? d.states?.[TAKEN] : null;
  const er = Boolean(st) && !["unavailable", "unknown"].includes(st.state);
  const stand = er ? `${st.state}|${st.updated}` : null;
  const [items, setItems] = useState(null);
  const [fout, setFout] = useState(null);
  const [keuze, setKeuze] = useState({}); // uid -> wel of niet op Dag
  const [klaar, setKlaar] = useState({}); // uid -> afgevinkte herinnering, blijft doorgestreept staan tot je dichtklapt

  useEffect(() => {
    if (!stand) { setItems(null); return; }
    let weg = false;
    const laad = () => document.visibilityState === "visible" && getJson("/api/thuis/herinneringen")
      .then((r) => { if (!weg) { setItems(r.items); setKeuze(r.dag || {}); setFout(null); } })
      .catch((e) => { if (!weg) setFout(e.message); });
    laad();
    const t = setInterval(laad, 5 * 60000);
    const klaar = bijTerugkomst(laad);
    return () => { weg = true; clearInterval(t); klaar(); };
  }, [stand]);

  // Dichtgeklapt en ook in Home Assistant klaar: niet meer onthouden.
  useEffect(() => {
    if (open || !items) return;
    setKlaar((k) => {
      const over = Object.entries(k).filter(([uid]) => items.some((x) => x.uid === uid));
      return over.length === Object.keys(k).length ? k : Object.fromEntries(over);
    });
  }, [open, items]);

  const zet = useCallback(async (x, af) => {
    const wissel = (aan) => setKlaar((k) => { const n = { ...k }; if (aan) n[x.uid] = x; else delete n[x.uid]; return n; });
    wissel(af);
    // Weer openzetten: meteen terug in de lijst, ook als Home Assistant hem al had weggehaald.
    if (!af) setItems((l) => (l && !l.some((y) => y.uid === x.uid) ? [...l, x] : l));
    try {
      await postJson("/api/thuis/herinneringen", { uid: x.uid, klaar: af });
      return true;
    } catch (e) {
      wissel(!af);
      d.say(`Herinnering: ${e.message}`);
      return false;
    }
  }, [d.say]); // eslint-disable-line react-hooks/exhaustive-deps

  const zetDag = useCallback(async (x, op) => {
    const oud = keuze[x.uid];
    setKeuze((k) => ({ ...k, [x.uid]: op }));
    try {
      await postJson("/api/thuis/herinneringen", { uid: x.uid, dag: op });
    } catch (e) {
      setKeuze((k) => ({ ...k, [x.uid]: oud }));
      d.say(`Taak: ${e.message}`);
    }
  }, [d.say, keuze]); // eslint-disable-line react-hooks/exhaustive-deps

  const lijst = items || [];
  const openstaand = lijst.filter((x) => !klaar[x.uid]).sort(opDatum);
  const alles = [...lijst, ...Object.values(klaar).filter((x) => !lijst.some((y) => y.uid === x.uid))].sort(opDatum);
  return { er, geladen: items != null, openstaand, alles, klaar, zet, fout, zetDag, opDag: (x) => hoortOpDag(x, keuze) };
}
