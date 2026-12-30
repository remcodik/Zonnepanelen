// Notities bij de gasgrafiek: ophalen, bewaren, verwijderen. De server geeft steeds de hele lijst terug.
import { useEffect, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";
import { leesNotitie } from "../../api/_lib/notities.js";
import { nlDate } from "./format.js";

const PAD = "/api/thuis/notities";

export function useNotities() {
  const [s, setS] = useState({ lijst: null, fout: null });
  const zet = (r) => setS({ lijst: r.notities || [], fout: null });
  useEffect(() => { getJson(PAD).then(zet, (e) => setS({ lijst: null, fout: e.message })); }, []);
  return {
    ...s,
    bewaar: async (notities) => zet(await postJson(PAD, { notities })),
    weg: async (id) => zet(await delJson(`${PAD}?id=${encodeURIComponent(id)}`)),
  };
}

// Klaargezet in een link: #inzicht/gas/<base64url van {notities: [{date, tijd, tekst}]}>. Alleen geldige notities komen
// erdoor en er wordt niets opgeslagen tot je op Opslaan tikt.
export function notitiesUitLink() {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return null;
    const bytes = Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const goed = JSON.parse(new TextDecoder().decode(bytes)).notities.slice(0, 20).map((x) => leesNotitie({ ...x, id: null }, nlDate())).filter((r) => r.ok).map((r) => r.v);
    return goed.length ? goed : null;
  } catch { return null; }
}
