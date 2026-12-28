// Boodschappen: de takenlijst in Home Assistant die gelijk loopt met de lijst op de iPhone.
// Een tik is meteen te zien; de server volgt, één wijziging tegelijk.
import { useCallback, useEffect, useRef, useState } from "react";
import { BOODSCHAPPEN } from "../../api/_lib/thuis-config.js";
import { getJson, postJson, delJson } from "./api.js";
import { bijTerugkomst } from "./terug.js";

const PAD = "/api/thuis/boodschappen";
const VERS_MS = 60000; // de iPhone kan ook iets wijzigen terwijl dit scherm open staat
let cache = null; // laatst geladen lijst, zodat het scherm niet leeg begint

export function useBoodschappen(d) {
  const st = d.live ? d.states?.[BOODSCHAPPEN] : null;
  const er = Boolean(st) && st.state !== "unavailable";
  const stand = er ? `${st.state}|${st.updated}` : null;
  const [items, setItems] = useState(cache);
  const [fout, setFout] = useState(null);
  const [klaar, setKlaar] = useState({}); // uid -> afgevinkt, blijft doorgestreept staan tot je het scherm verlaat
  const [weg, setWeg] = useState({}); // uid -> net verwijderd
  const [bij, setBij] = useState([]); // onderweg naar Home Assistant
  const rij = useRef(Promise.resolve());
  const bezig = useRef(0), versie = useRef(0);

  const neem = useCallback((l) => { cache = l; setItems(l); setFout(null); }, []);
  const laad = useCallback(async () => {
    if (document.visibilityState !== "visible" || bezig.current) return; // na de laatste wijziging laden we toch
    const v = versie.current;
    try {
      const r = await getJson(PAD);
      if (v === versie.current) neem(r.items); // intussen iets gewijzigd: dit antwoord is oud
    } catch (e) { if (v === versie.current) setFout(e.message); }
  }, [neem]);

  useEffect(() => {
    if (!stand) return;
    laad();
    const t = setInterval(laad, VERS_MS);
    const stop = bijTerugkomst(laad);
    return () => { clearInterval(t); stop(); };
  }, [stand, laad]);

  // Wijzigingen gaan op volgorde. Geeft true als het lukte; anders de reden in beeld.
  const stuur = useCallback((werk) => {
    versie.current++;
    bezig.current++;
    const uit = rij.current.then(werk).then(() => true, (e) => { d.say(e.message); return false; }).finally(() => { bezig.current--; laad(); });
    rij.current = uit;
    return uit;
  }, [d.say, laad]); // eslint-disable-line react-hooks/exhaustive-deps

  const voeg = (titel) => {
    const uid = `nieuw-${Date.now()}-${Math.random()}`;
    setBij((l) => [...l, { uid, titel, onderweg: true }]);
    return stuur(async () => {
      try {
        const r = await postJson(PAD, { voeg: [titel] });
        neem(r.items);
        if (!r.toegevoegd) d.say(`${titel} stond er al op`);
      } finally { setBij((l) => l.filter((x) => x.uid !== uid)); }
    });
  };
  const zonder = (zet, uid) => zet((k) => { const n = { ...k }; delete n[uid]; return n; });
  const zet = async (x, af) => {
    if (af) setKlaar((k) => ({ ...k, [x.uid]: x })); else zonder(setKlaar, x.uid);
    if (!af) setItems((l) => (l && !l.some((y) => y.uid === x.uid) ? [...l, x] : l));
    if (await stuur(() => postJson(PAD, { uid: x.uid, klaar: af }))) return;
    if (af) zonder(setKlaar, x.uid); else setKlaar((k) => ({ ...k, [x.uid]: x }));
  };
  const verwijder = async (x) => {
    setWeg((k) => ({ ...k, [x.uid]: true }));
    const ok = await stuur(() => delJson(`${PAD}?uid=${encodeURIComponent(x.uid)}`));
    if (!ok) zonder(setWeg, x.uid);
    return ok;
  };

  const lijst = er ? items : null;
  const open = (lijst || []).filter((x) => !weg[x.uid] && !klaar[x.uid]);
  return { er, geladen: Boolean(lijst), fout, open: [...open, ...bij], klaar: Object.values(klaar).filter((x) => !weg[x.uid]), voeg, zet, verwijder };
}
