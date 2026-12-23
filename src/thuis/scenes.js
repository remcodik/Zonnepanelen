// Eigen scènes: per lamp aan/uit, helderheid en kleur óf wittint.
// Lokaal bewaard en, als je ingelogd bent, ook op de server (zelfde scènes op iPhone en iPad).
import { useEffect, useState } from "react";
import { getJson, postJson } from "./api.js";
import { LAMPS, SCENES } from "../../api/_lib/thuis-config.js";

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
  // Wijzig één scène (vast of eigen) en houd de plek in de lijst vast. Nieuwe scènes komen achteraan.
  const patchScene = (id, patch) => {
    const all = alleScenes(list);
    const cur = all.find((s) => s.id === id);
    const entry = { ...entryOf(cur || { id }), ...patch };
    persist(all.map((s) => (s.id === id ? entry : entryOf(s))).concat(cur ? [] : [entry]).filter(keep));
  };
  return {
    customScenes: list,
    scenes: alleScenes(list),
    saveScene: (scene) => patchScene(scene.id, scene),
    patchScene,
    // Eigen scène: weg. Vaste scène: verbergen (terug te zetten met Herstel).
    deleteScene: (id) => (VAST.has(id) ? patchScene(id, { verborgen: true }) : persist(list.filter((s) => s.id !== id))),
    // Vaste scène terug naar de standaard (naam, kleur, lampen); plek en favoriet blijven.
    resetScene: (id) => patchScene(id, { ...BASIS[id], lights: {}, verborgen: false }),
    moveScene: (id, dir) => {
      const all = alleScenes(list).map(entryOf);
      const i = all.findIndex((s) => s.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= all.length) return;
      [all[i], all[j]] = [all[j], all[i]];
      persist(all.filter(keep));
    },
  };
}

const VAST = new Set(SCENES.map((s) => s.id));
const BASIS = Object.fromEntries(SCENES.map((s) => [s.id, { label: s.label, dot: s.dot }]));
// Wat we opslaan per scène. Een vaste scène zonder aanpassing hoeft niet in de lijst, maar
// zodra de volgorde telt bewaren we hem toch (anders springt hij terug naar voren).
const entryOf = (s) => ({ id: s.id, label: s.label, dot: s.dot, lights: s.lights || {}, ...(s.fav !== undefined ? { fav: s.fav } : {}), ...(s.verborgen ? { verborgen: true } : {}) });
const keep = (s) => VAST.has(s.id) || Object.keys(s.lights || {}).length;

// Alle scènes in de volgorde van de app: vaste scènes zonder eigen regel eerst, dan de opgeslagen lijst.
// vast = uit de app zelf; eigen = door jou vastgelegd (met datum); aangepast = vaste scène met andere naam/kleur/lampen.
export function alleScenes(custom = []) {
  const byId = new Map(custom.map((s) => [s.id, s]));
  const basis = (b) => ({ ...b, vast: true, fav: true, lights: {} });
  const merge = (s) => {
    const b = SCENES.find((x) => x.id === s.id);
    if (!b) return { ...s, eigen: true, fav: s.fav ?? false, gemaakt: gemaakt(s.id) };
    const lights = s.lights || {};
    return { ...b, ...s, lights, vast: true, fav: s.fav ?? true, aangepast: s.label !== b.label || s.dot !== b.dot || Object.keys(lights).length > 0 };
  };
  return [...SCENES.filter((b) => !byId.has(b.id)).map(basis), ...custom.map(merge)];
}

// Eigen scènes hebben id eigen-<tijd in base36>: daaruit de datum van vastleggen.
function gemaakt(id) {
  const m = /^eigen-([0-9a-z]+)$/.exec(id);
  const t = m && parseInt(m[1], 36);
  return t > 1.6e12 && t < 4e12 ? new Date(t) : null;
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
