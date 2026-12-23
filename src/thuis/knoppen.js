// Eigen knoppen + vastgezette acties op Nu. Lokaal bewaard en, ingelogd, ook op de server
// (zelfde knoppen op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";

const KEY = "thuis:knoppen";
export const PIN_DEFAULT = ["laden-nu", "voorverwarmen", "weg", "alles-uit"];
export const MAX_PIN = 4;
// Standaard ingeklapt: de grote blokken. Knoppen staan ingeklapt als tegels (4 per rij).
export const MEER_DEFAULT = ["g-roomba", "g-vaat", "g-iphone"];
// Favorieten bovenaan het scherm van het onderwerp (Licht, Auto, Huis). Dag = pins hierboven.
export const TABS = [["licht", "Licht"], ["auto", "Auto"], ["huis", "Huis"]];
export const TABS_DEFAULT = { licht: [], auto: ["laden-nu", "voorverwarmen"], huis: ["weg", "alles-uit", "roomba", "film"] };
export const MAX_TAB = 8;
const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v) return v;
  } catch { /* leeg */ }
  let pins = PIN_DEFAULT;
  try { pins = JSON.parse(localStorage.getItem("thuis:vast")) || PIN_DEFAULT; } catch { /* oud formaat */ }
  return { knoppen: [], pins, meer: MEER_DEFAULT, tabs: TABS_DEFAULT, namen: {} };
};

export function useKnoppen() {
  const [st, setSt] = useState(read);
  useEffect(() => {
    getJson("/api/thuis/knoppen")
      .then((r) => { if (r.stored) { const v = { knoppen: r.knoppen || [], pins: r.pins || [], meer: r.meer || MEER_DEFAULT, tabs: r.tabs || TABS_DEFAULT, namen: r.namen || {} }; setSt(v); localStorage.setItem(KEY, JSON.stringify(v)); } })
      .catch(() => {});
  }, []);
  const persist = (next) => {
    setSt(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    postJson("/api/thuis/knoppen", next).catch(() => {}); // zonder inlog: alleen lokaal
  };
  const setPin = (id, on) => {
    const has = st.pins.includes(id);
    if (on === has) return;
    persist({ ...st, pins: on ? [...st.pins, id].slice(-MAX_PIN) : st.pins.filter((x) => x !== id) });
  };
  const meer = st.meer || MEER_DEFAULT;
  const tabs = { ...TABS_DEFAULT, ...(st.tabs || {}) };
  const namen = st.namen || {};
  const metTab = (t, id, on) => ({ ...tabs, [t]: on ? [...tabs[t].filter((x) => x !== id), id].slice(-MAX_TAB) : tabs[t].filter((x) => x !== id) });
  // Plek van een actie: "nu" (vast op Nu én hier), "hier" (direct op Acties) of "meer" (achter doorklikken).
  const setPlace = (id, place) => {
    const pins = place === "nu" ? [...st.pins.filter((x) => x !== id), id].slice(-MAX_PIN) : st.pins.filter((x) => x !== id);
    const m = place === "meer" ? [...meer.filter((x) => x !== id), id] : meer.filter((x) => x !== id);
    persist({ ...st, pins, meer: m, tabs });
  };
  return {
    knoppen: st.knoppen,
    pins: st.pins,
    meer,
    setPlace,
    tabs,
    namen,
    // Zet een actie wel/niet bovenaan Licht, Auto of Huis.
    setTab: (t, id, on) => persist({ ...st, meer, tabs: metTab(t, id, on) }),
    // Eigen naam voor een vaste actie; leeg = de standaardnaam.
    setNaam: (id, label) => {
      const n = { ...namen };
      if (label.trim()) n[id] = label.trim().slice(0, 24); else delete n[id];
      persist({ ...st, meer, tabs, namen: n });
    },
    placeOf: (id) => (st.pins.includes(id) ? "nu" : meer.includes(id) ? "meer" : "hier"),
    togglePin: (id) => setPin(id, !st.pins.includes(id)),
    // plek = { dag, licht, auto, huis }: waar de knop bovenaan staat.
    saveKnop: (k, plek) => {
      const knoppen = [...st.knoppen.filter((x) => x.id !== k.id), k];
      const pins = plek.dag ? [...st.pins.filter((x) => x !== k.id), k.id].slice(-MAX_PIN) : st.pins.filter((x) => x !== k.id);
      let t = tabs;
      for (const [tab] of TABS) t = { ...t, [tab]: plek[tab] ? [...t[tab].filter((x) => x !== k.id), k.id].slice(-MAX_TAB) : t[tab].filter((x) => x !== k.id) };
      persist({ ...st, knoppen, pins, meer, tabs: t });
    },
    deleteKnop: (id) => persist({ ...st, knoppen: st.knoppen.filter((x) => x.id !== id), pins: st.pins.filter((x) => x !== id), meer: meer.filter((x) => x !== id), tabs: Object.fromEntries(Object.entries(tabs).map(([t, l]) => [t, l.filter((x) => x !== id)])) }),
  };
}
