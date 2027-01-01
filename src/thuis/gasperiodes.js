// Gas van voor Home Assistant mat: ophalen, bewaren, verwijderen. De server geeft steeds de hele lijst terug, met temperaturen.
import { useEffect, useMemo, useState } from "react";
import { getJson, postJson, delJson } from "./api.js";
import { leesPeriode, voorNa } from "../../api/_lib/voorna.js";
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

// De vergelijking rond een dag met een notitie, voor het blok Voor en na en de lijnen tegen de temperatuur. Zelf gekozen, anders de laatste.
export function useVoorNa(g, notities, ww) {
  const gp = useGasPeriodes(), [kies, setKies] = useState(null);
  const data = [...new Set((notities || []).map((n) => n.date))].sort(), op = data.includes(kies) ? kies : data.at(-1);
  const r = useMemo(() => (op && g ? voorNa(g.dagen, gp.lijst, op, ww) : null), [g, gp.lijst, op, ww]);
  return { gp, data, op, setKies, r };
}

// Klaargezet in een link: #inzicht/gas/<base64url van {periodes: [{van, tot, vanaf, m3}]}>.
export function periodesUitLink() {
  const goed = uitLink("periodes").map((x) => leesPeriode(x, nlDate())).filter((r) => r.ok).map((r) => r.v);
  return goed.length ? goed : null;
}
