// Eigen scènes: per lamp aan/uit, helderheid en kleur óf wittint.
// Lokaal bewaard en, als je ingelogd bent, ook op de server (zelfde scènes op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";
import { LAMPS } from "../../api/_lib/thuis-config.js";

const KEY = "thuis:scenes";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

export function useScenes() {
  const [list, setList] = useState(read);
  useEffect(() => {
    getJson("/api/thuis/scenes")
      .then((r) => { if (Array.isArray(r.scenes) && r.stored) { setList(r.scenes); localStorage.setItem(KEY, JSON.stringify(r.scenes)); } })
      .catch(() => {});
  }, []);
  const persist = (next) => {
    setList(next);
    localStorage.setItem(KEY, JSON.stringify(next));
    postJson("/api/thuis/scenes", { scenes: next }).catch(() => {}); // zonder inlog: alleen lokaal
  };
  return {
    customScenes: list,
    saveScene: (scene) => persist([...list.filter((s) => s.id !== scene.id), scene]),
    deleteScene: (id) => persist(list.filter((s) => s.id !== id)),
  };
}

// Vaste scène -> stand per entity. Onbereikbare lampen (off) slaan we over.
export function sceneTargets(scene, ent) {
  const out = {};
  for (const l of LAMPS) {
    if (scene.blijf.includes(l.id)) continue;
    for (const e of l.entities) if (!ent[e]?.off) out[e] = { ...(scene.lampen[l.id] || scene.rest) };
  }
  return out;
}

// Kleur van het bolletje: gemiddelde van de lampen die aan staan.
export function sceneDot(lights) {
  const on = Object.values(lights).filter((v) => v.on && v.c);
  if (!on.length) return "#5F636A";
  const rgb = [0, 0, 0];
  for (const v of on) { const n = parseInt(v.c.slice(1), 16); rgb[0] += (n >> 16) & 255; rgb[1] += (n >> 8) & 255; rgb[2] += n & 255; }
  return "#" + rgb.map((x) => Math.round(x / on.length).toString(16).padStart(2, "0")).join("");
}
