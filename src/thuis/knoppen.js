// Eigen knoppen + vastgezette acties op Nu. Lokaal bewaard en, ingelogd, ook op de server
// (zelfde knoppen op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";

const KEY = "thuis:knoppen";
export const PIN_DEFAULT = ["laden-nu", "voorverwarmen", "weg", "alles-uit"];
export const MAX_PIN = 4;
const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v) return v;
  } catch { /* leeg */ }
  let pins = PIN_DEFAULT;
  try { pins = JSON.parse(localStorage.getItem("thuis:vast")) || PIN_DEFAULT; } catch { /* oud formaat */ }
  return { knoppen: [], pins };
};

export function useKnoppen() {
  const [st, setSt] = useState(read);
  useEffect(() => {
    getJson("/api/thuis/knoppen")
      .then((r) => { if (r.stored) { const v = { knoppen: r.knoppen || [], pins: r.pins || [] }; setSt(v); localStorage.setItem(KEY, JSON.stringify(v)); } })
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
  return {
    knoppen: st.knoppen,
    pins: st.pins,
    togglePin: (id) => setPin(id, !st.pins.includes(id)),
    saveKnop: (k, onNu) => {
      const knoppen = [...st.knoppen.filter((x) => x.id !== k.id), k];
      const pins = onNu ? [...st.pins.filter((x) => x !== k.id), k.id].slice(-MAX_PIN) : st.pins.filter((x) => x !== k.id);
      persist({ knoppen, pins });
    },
    deleteKnop: (id) => persist({ knoppen: st.knoppen.filter((x) => x.id !== id), pins: st.pins.filter((x) => x !== id) }),
  };
}
