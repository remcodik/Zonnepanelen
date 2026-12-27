// Recepten uit de eigen opslag (privé, alleen ingelogd). Eén keer laden, delen tussen Huis en Recepten.
import { useCallback, useEffect, useRef, useState } from "react";
import { appKey, getJson, postJson, delJson } from "./api.js";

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

  const bewaar = async (recept, nieuwId, foto) => {
    const { recept: b } = await postJson(PAD, { recept, nieuwId, foto });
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
  // Tekst van een binnengekomen stuk: meteen in beeld, kort daarna op de server (ook als de app naar de achtergrond gaat).
  const wacht = useRef(null);
  const onderweg = useRef(null);
  const stuur = useCallback(() => {
    const w = wacht.current;
    if (!w) return;
    clearTimeout(w.t);
    wacht.current = null;
    onderweg.current = fetch(PAD, { method: "POST", keepalive: w.tekst.length < 15000, headers: { "x-app-key": appKey(), "Content-Type": "application/json" }, body: JSON.stringify({ nieuwId: w.id, tekst: w.tekst }) }).catch(() => {});
  }, []);
  useEffect(() => {
    const weg = () => document.visibilityState === "hidden" && stuur();
    document.addEventListener("visibilitychange", weg);
    window.addEventListener("pagehide", stuur);
    return () => { document.removeEventListener("visibilitychange", weg); window.removeEventListener("pagehide", stuur); stuur(); };
  }, [stuur]);
  const bewaarTekst = (id, tekst) => {
    if (!cache) return;
    zet({ ...cache, nieuw: cache.nieuw.map((n) => (n.id === id ? { ...n, tekst } : n)) });
    clearTimeout(wacht.current?.t);
    wacht.current = { id, tekst, t: setTimeout(stuur, 700) };
  };
  // Voor bewaren of weggooien: een verzending die nog loopt, mag het stuk daarna niet terugzetten.
  const vergeetTekst = async () => { clearTimeout(wacht.current?.t); wacht.current = null; await onderweg.current; };
  return { bewaarTekst, vergeetTekst, recepten: r?.recepten || null, nieuw: r?.nieuw || [], deelUrl: r?.deelUrl, laatst: r?.laatst || null, fout, bewaar, verwijder, gooiWeg };
}

export const naarBoodschappen = (boodschappen) => postJson(PAD, { boodschappen });
export const fotoUrl = (r) => (r.foto ? `${PAD}?foto=${r.id}&v=${r.foto}` : "");

// Foto verkleinen tot wat het scherm nodig heeft; scheelt opslag en er gaat geen locatie uit de foto mee.
export async function maakKlein(blob) {
  const adres = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = adres;
    await img.decode().catch(() => { throw new Error("Deze foto is niet te lezen"); });
    for (const [zijde, kwaliteit] of [[1000, 0.75], [800, 0.6], [600, 0.5]]) {
      const k = Math.min(1, zijde / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext("2d");
      x.fillStyle = "#fff"; // doorzichtige PNG
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", kwaliteit);
      if (url.length < 390000) return url;
    }
    throw new Error("Deze foto is te groot");
  } finally { URL.revokeObjectURL(adres); }
}
export async function haalFoto(adres) {
  // Eigen adres = foto die de iPhone meestuurde; anders haalt de server hem van de site.
  const r = await (adres.startsWith(PAD) ? fetch(adres, { headers: { "x-app-key": appKey() } }) : fetch(PAD, { method: "POST", headers: { "x-app-key": appKey(), "Content-Type": "application/json" }, body: JSON.stringify({ haalFoto: adres }) }));
  if (!r.ok) throw new Error("De foto is niet op te halen");
  return maakKlein(await r.blob());
}
export const haalRecept = (haalLink) => postJson(PAD, { haalLink });
