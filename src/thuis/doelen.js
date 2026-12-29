// Eigen verbruiksdoelen, één keer opgehaald en gedeeld door alle grafieken op Inzicht: wie een doel opslaat,
// ziet de lijnen meteen overal verschuiven. gem = wat één persoon gemiddeld gebruikt in de gekozen soort woning.
import { useEffect, useMemo, useState } from "react";
import { getJson, postJson } from "./api.js";
import { gemiddelde } from "../../api/_lib/gemiddelde.js";

const URL = "/api/thuis/doelen";
const luisteraars = new Set();
let stand = { doel: null, fout: null }, bezig = null;
const zet = (s) => { stand = s; luisteraars.forEach((f) => f(s)); };
const haal = () => (bezig ??= getJson(URL).then((doel) => zet({ doel, fout: null })).catch((e) => zet({ ...stand, fout: e.message })).finally(() => { bezig = null; }));

export async function opslaan(v) {
  const doel = await postJson(URL, v);
  zet({ doel, fout: null });
}

export function useDoelen() {
  const [s, setS] = useState(stand);
  useEffect(() => { luisteraars.add(setS); haal(); return () => { luisteraars.delete(setS); }; }, []);
  const gem = useMemo(() => (s.doel ? gemiddelde(s.doel.woning, s.doel.bouw) : null), [s.doel]);
  return { ...s, gem, opslaan };
}
