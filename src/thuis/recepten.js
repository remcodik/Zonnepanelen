// Recepten uit de eigen opslag (privé, alleen ingelogd). Eén keer laden, delen tussen Huis en Recepten.
import { useCallback, useEffect, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";

const PAD = "/api/thuis/recepten";
let cache = null;

export function useRecepten() {
  const [r, setR] = useState(cache);
  const [fout, setFout] = useState(null);
  const zet = useCallback((next) => { cache = next; setR(next); }, []);
  const laad = useCallback(() => getJson(PAD).then((x) => { zet(x); setFout(null); }).catch((e) => setFout(e.message)), [zet]);
  useEffect(() => {
    laad();
    const zicht = () => document.visibilityState === "visible" && laad(); // terug uit Instagram: nieuwe link meteen zien
    document.addEventListener("visibilitychange", zicht);
    return () => document.removeEventListener("visibilitychange", zicht);
  }, [laad]);

  const bewaar = async (recept, nieuwId) => {
    const { recept: b } = await postJson(PAD, { recept, nieuwId });
    const c = cache || { recepten: [], nieuw: [] };
    const er = c.recepten.some((x) => x.id === b.id);
    zet({ ...c, recepten: er ? c.recepten.map((x) => (x.id === b.id ? b : x)) : [b, ...c.recepten], nieuw: c.nieuw.filter((n) => n.id !== nieuwId) });
    return b;
  };
  const verwijder = async (id) => {
    await delJson(`${PAD}?id=${id}`);
    zet({ ...cache, recepten: cache.recepten.filter((x) => x.id !== id) });
  };
  const gooiWeg = async (id) => {
    await delJson(`${PAD}?nieuw=${id}`);
    zet({ ...cache, nieuw: cache.nieuw.filter((x) => x.id !== id) });
  };
  return { recepten: r?.recepten || null, nieuw: r?.nieuw || [], deelUrl: r?.deelUrl, laatst: r?.laatst || null, fout, bewaar, verwijder, gooiWeg };
}

export const naarBoodschappen = (boodschappen) => postJson(PAD, { boodschappen });
export const haalRecept = (haalLink) => postJson(PAD, { haalLink });
