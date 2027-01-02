// Afname en teruglevering van de jaarafrekening 2026, één keer opgehaald en gedeeld door Zon en Prijzen.
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";

const URL = "/api/thuis/jaarnota";
const luisteraars = new Set();
let nota = null, bezig = null;
const zet = (n) => { nota = n; luisteraars.forEach((f) => f(n)); };
const haal = () => (bezig ??= getJson(URL).then(zet).catch(() => {}).finally(() => { bezig = null; })); // geen verbinding: dan rekent de app met de aanname

export const bewaarNota = async (v) => zet(await postJson(URL, v));

export function useNota() {
  const [n, setN] = useState(nota);
  useEffect(() => { luisteraars.add(setN); haal(); return () => { luisteraars.delete(setN); }; }, []);
  return n;
}
