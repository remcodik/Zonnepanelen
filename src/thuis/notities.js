// Notities bij de grafieken van stroom en gas: ophalen, bewaren, verwijderen. De server geeft steeds de hele lijst terug.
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

// Klaargezet in een link: #inzicht/gas/ of #inzicht/zuinig/ met <base64url van {notities: [{date, tijd, tekst, bij}]}>. Alleen geldige notities komen
// erdoor en er wordt niets opgeslagen tot je op Opslaan tikt. uitLink geeft de ruwe lijst onder die naam, of [].
export function uitLink(naam) {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return [];
    const bytes = Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const lijst = JSON.parse(new TextDecoder().decode(bytes))[naam];
    return Array.isArray(lijst) ? lijst.slice(0, 20) : [];
  } catch { return []; }
}
export const linkWeg = () => history.replaceState(null, "", location.hash.split("/").slice(0, 2).join("/"));

export function notitiesUitLink() {
  const goed = uitLink("notities").map((x) => leesNotitie({ ...x, id: null }, nlDate())).filter((r) => r.ok).map((r) => r.v);
  return goed.length ? goed : null;
}
