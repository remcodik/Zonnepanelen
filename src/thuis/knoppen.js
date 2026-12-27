// Knoppen per scherm: welke knoppen bovenaan Dag, Licht, Auto en Huis staan, in welke volgorde,
// plus eigen knoppen en eigen namen. Eén beheerplek: Knoppen indelen.
// Lokaal bewaard en, ingelogd, ook op de server (zelfde knoppen op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";

const KEY = "thuis:knoppen";
// Schermen met een knoppenrij. Per scherm max. 12 knoppen (Huis 24): de eerste 4 staan altijd in beeld,
// de rest zit achter "Meer" (uitklappen). Volgorde in de lijst = volgorde op het scherm.
export const ZICHTBAAR = 4;
export const SCHERMEN = [["dag", "Dag", 12], ["licht", "Licht", 12], ["auto", "Auto", 12], ["huis", "Huis", 24]];
export const MAX = Object.fromEntries(SCHERMEN.map(([t, , n]) => [t, n]));
export const MAX_PIN = MAX.dag;
const STANDAARD = {
  dag: ["laden-nu", "voorverwarmen", "weg", "alles-uit"],
  licht: ["scene:avond", "scene:film", "scene:helder", "scene:nacht"],
  auto: ["laden-nu", "voorverwarmen", "laden-zon", "laden-goedkoop"],
  huis: ["weg", "alles-uit", "roomba", "film"],
};

const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v) return v;
  } catch { /* leeg */ }
  return { knoppen: [], namen: {} };
};

// Het scherm Acties is op 27 dec opgegaan in Huis. De knoppen die daar vaststonden komen achter die van Huis;
// bij de eerstvolgende wijziging wordt dat zo bewaard, met een lege lijst voor Acties.
const metActies = ({ acties, ...s }) => ({ ...s, huis: [...new Set([...s.huis, ...(acties || [])])].slice(0, MAX.huis) });

// Oude opslag (voor 24 dec): pins = Dag, tabs = Licht/Auto/Huis, ★-scènes = Licht, meer = ingeklapt op Acties.
// Zet dat om naar één lijst per scherm, zonder iets van Remco weg te gooien.
export function schermen(st, scenes = []) {
  if (st.v === 2 && st.schermen) return metActies({ ...STANDAARD, ...st.schermen });
  const t = st.tabs || {};
  const fav = scenes.filter((s) => s.fav && !s.verborgen).map((s) => `scene:${s.id}`);
  const oud = (l, std) => (Array.isArray(l) ? l : std);
  return metActies({
    dag: oud(st.pins, STANDAARD.dag).slice(0, MAX.dag),
    licht: [...new Set([...(st.tabs ? fav : STANDAARD.licht), ...oud(t.licht, [])])].slice(0, MAX.licht),
    // Auto had tot nu toe standaard alleen Nu vol + Verwarm; dan krijgt hij de nieuwe vier (met Op zon, Goedkoopst).
    auto: (Array.isArray(t.auto) && t.auto.join() !== "laden-nu,voorverwarmen" ? t.auto : STANDAARD.auto).slice(0, MAX.auto),
    huis: oud(t.huis, STANDAARD.huis).slice(0, MAX.huis),
    acties: [...new Set([...(st.knoppen || []).map((k) => k.id)])].filter((id) => !(st.meer || []).includes(id)).slice(0, 12),
  });
}

// Eén gedeelde stand voor de hele app, zodat elk scherm meteen dezelfde knoppen ziet.
let gedeeld = null;
let opgehaald = false;
let bewerkt = false; // na een eigen wijziging telt de (oudere) serverstand niet meer
const luisteraars = new Set();
const zet = (v) => { gedeeld = v; localStorage.setItem(KEY, JSON.stringify(v)); luisteraars.forEach((f) => f(v)); };

export function useKnoppen(scenes = []) {
  if (!gedeeld) gedeeld = read();
  const [st, setSt] = useState(gedeeld);
  useEffect(() => {
    luisteraars.add(setSt);
    if (!opgehaald) {
      opgehaald = true;
      getJson("/api/thuis/knoppen")
        .then((r) => { if (r.stored && !bewerkt) { const { stored: _s, ...v } = r; zet(v); } })
        .catch(() => {});
    }
    return () => luisteraars.delete(setSt);
  }, []);
  const lijst = schermen(st, scenes);
  const namen = st.namen || {};
  const persist = (patch) => {
    const next = { knoppen: st.knoppen || [], namen, schermen: lijst, ...patch, v: 2 };
    next.schermen = { ...next.schermen, acties: [] };
    bewerkt = true;
    zet(next);
    postJson("/api/thuis/knoppen", next).catch(() => {}); // zonder inlog: alleen lokaal
  };
  const zetLijst = (t, l) => persist({ schermen: { ...lijst, [t]: l.slice(0, MAX[t]) } });
  return {
    knoppen: st.knoppen || [],
    namen,
    schermen: lijst,
    pins: lijst.dag,
    vol: (t) => lijst[t].length >= MAX[t],
    voegToe: (t, id) => lijst[t].length < MAX[t] && !lijst[t].includes(id) && zetLijst(t, [...lijst[t], id]),
    haalWeg: (t, id) => zetLijst(t, lijst[t].filter((x) => x !== id)),
    // Naar het zichtbare deel (laatste plek in beeld) of bovenaan het ingeklapte deel.
    // Omdat de volgorde telt, schuift er dan één knop de andere kant op.
    zichtbaar: (t, id, aan) => {
      const l = lijst[t].filter((x) => x !== id);
      l.splice(Math.min(aan ? ZICHTBAAR - 1 : ZICHTBAAR, l.length), 0, id);
      zetLijst(t, l);
    },
    schuif: (t, id, dir) => {
      const l = [...lijst[t]], i = l.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= l.length) return;
      [l[i], l[j]] = [l[j], l[i]];
      zetLijst(t, l);
    },
    // Eigen naam voor een vaste knop; leeg = de standaardnaam.
    setNaam: (id, label) => {
      const n = { ...namen };
      if (label.trim()) n[id] = label.trim().slice(0, 24); else delete n[id];
      persist({ namen: n });
    },
    // Nieuwe eigen knop komt op het scherm waar je hem maakt (als daar plek is).
    saveKnop: (k, scherm) => {
      const nieuw = !(st.knoppen || []).some((x) => x.id === k.id);
      const knoppen = [...(st.knoppen || []).filter((x) => x.id !== k.id), k];
      const s = { ...lijst };
      if (nieuw && scherm && s[scherm].length < MAX[scherm]) s[scherm] = [...s[scherm], k.id];
      persist({ knoppen, schermen: s });
    },
    deleteKnop: (id) => persist({ knoppen: (st.knoppen || []).filter((x) => x.id !== id), schermen: Object.fromEntries(Object.entries(lijst).map(([t, l]) => [t, l.filter((x) => x !== id)])) }),
  };
}
