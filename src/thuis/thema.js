// Licht of donker, voor de app en de widgets. Zonder eigen keuze ("Automatisch") volgt alles het toestel.
// De keuze staat op het toestel zelf; een widget los op het beginscherm heeft van iOS een eigen opslag en dus een eigen keuze.
import { useSyncExternalStore } from "react";

const KEY = "thuis:theme", mq = window.matchMedia("(prefers-color-scheme: dark)"), html = document.documentElement;
let eigen = null; // vangnet als opslaan niet mag
const lees = () => { try { const k = localStorage.getItem(KEY); return k === "light" || k === "dark" ? k : null; } catch { return eigen; } };
const horen = new Set();
const stand = () => { const k = lees(); return k ? `vast-${k}` : `auto-${mq.matches ? "dark" : "light"}`; };

export function pasToe() {
  const donker = stand().endsWith("dark");
  html.classList.toggle("dark", donker);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(html).getPropertyValue("--bg").trim() || (donker ? "#080C1E" : "#F3F1EA"));
  horen.forEach((f) => f());
}
mq.addEventListener("change", pasToe);
window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) pasToe(); });

// null = automatisch, anders "light" of "dark"
export function zetThema(k) {
  eigen = k;
  try { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); } catch { /* geldt dan tot je de pagina sluit */ }
  pasToe();
}

const luister = (f) => { horen.add(f); return () => horen.delete(f); };
export function useThema() {
  const s = useSyncExternalStore(luister, stand);
  return { auto: s.startsWith("auto"), dark: s.endsWith("dark") };
}
