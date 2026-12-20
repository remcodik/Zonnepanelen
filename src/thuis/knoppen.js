// Eigen knoppen + vastgezette acties op Nu. Lokaal bewaard en, ingelogd, ook op de server
// (zelfde knoppen op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";

const KEY = "thuis:knoppen";
export const PIN_DEFAULT = ["laden-nu", "voorverwarmen", "weg", "alles-uit"];
export const MAX_PIN = 4;
// Standaard ingeklapt: de grote blokken. Knoppen staan ingeklapt als tegels (4 per rij).
export const MEER_DEFAULT = ["g-roomba", "g-vaat", "g-iphone"];
const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v) return v;
  } catch { /* leeg */ }
  let pins = PIN_DEFAULT;
  try { pins = JSON.parse(localStorage.getItem("thuis:vast")) || PIN_DEFAULT; } catch { /* oud formaat */ }
  return { knoppen: [], pins, meer: MEER_DEFAULT };
};

export function useKnoppen() {
  const [st, setSt] = useState(read);
  useEffect(() => {
    getJson("/api/thuis/knoppen")
      .then((r) => { if (r.stored) { const v = { knoppen: r.knoppen || [], pins: r.pins || [], meer: r.meer || MEER_DEFAULT }; setSt(v); localStorage.setItem(KEY, JSON.stringify(v)); } })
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
  // Plek van een actie: "nu" (vast op Nu én hier), "hier" (direct op Acties) of "meer" (achter doorklikken).
  const setPlace = (id, place) => {
    const pins = place === "nu" ? [...st.pins.filter((x) => x !== id), id].slice(-MAX_PIN) : st.pins.filter((x) => x !== id);
    const m = place === "meer" ? [...meer.filter((x) => x !== id), id] : meer.filter((x) => x !== id);
    persist({ ...st, pins, meer: m });
  };
  return {
    knoppen: st.knoppen,
    pins: st.pins,
    meer,
    setPlace,
    placeOf: (id) => (st.pins.includes(id) ? "nu" : meer.includes(id) ? "meer" : "hier"),
    togglePin: (id) => setPin(id, !st.pins.includes(id)),
    saveKnop: (k, onNu) => {
      const knoppen = [...st.knoppen.filter((x) => x.id !== k.id), k];
      const pins = onNu ? [...st.pins.filter((x) => x !== k.id), k.id].slice(-MAX_PIN) : st.pins.filter((x) => x !== k.id);
      persist({ ...st, knoppen, pins, meer });
    },
    deleteKnop: (id) => persist({ knoppen: st.knoppen.filter((x) => x.id !== id), pins: st.pins.filter((x) => x !== id), meer: meer.filter((x) => x !== id) }),
  };
}
