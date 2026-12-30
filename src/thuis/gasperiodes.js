// Gas van voor Home Assistant mat: ophalen, bewaren, verwijderen. De server geeft steeds de hele lijst terug, met temperaturen.
import { useEffect, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";
import { leesPeriode } from "../../api/_lib/voorna.js";
import { uitLink } from "./notities.js";
import { nlDate } from "./format.js";

const PAD = "/api/thuis/gasperiodes";

export function useGasPeriodes() {
  const [s, setS] = useState({ lijst: null, fout: null });
  const zet = (r) => setS({ lijst: r.periodes || [], fout: null });
  useEffect(() => { getJson(PAD).then(zet, (e) => setS({ lijst: null, fout: e.message })); }, []);
  return {
    ...s,
    bewaar: async (periodes) => zet(await postJson(PAD, { periodes })),
    weg: async (van) => zet(await delJson(`${PAD}?van=${encodeURIComponent(van)}`)),
  };
}

// Klaargezet in een link: #inzicht/gas/<base64url van {periodes: [{van, tot, vanaf, m3}]}>.
export function periodesUitLink() {
  const goed = uitLink("periodes").map((x) => leesPeriode(x, nlDate())).filter((r) => r.ok).map((r) => r.v);
  return goed.length ? goed : null;
}
