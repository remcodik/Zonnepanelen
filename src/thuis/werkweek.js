// Vaste werkweek: per weekdag aan/uit, aankomsttijd en marges. Gedeeld via localStorage
// zodat de werkweek-kaart en de laadplanner altijd hetzelfde rooster zien.
import { useEffect, useState, useSyncExternalStore } from "react";
import { addDays, nlDate } from "./format.js";
import { getJson, postJson } from "./api.js";
import { WEEK_DEFAULT, toMin, isWorkday, destFor, dayPlan, weekday, holidayOff, nightOf } from "../../api/_lib/week.js";
export { WEEK_DEFAULT, toMin, fromMin, isWorkday, weekday, destFor, dayPlan, HOME, isHomeDay, holidayOff, nightOf } from "../../api/_lib/week.js";

const KEY = "thuis:werkweek";
let cache;
const subs = new Set();
function read() {
  if (cache) return cache;
  try { cache = { ...WEEK_DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { cache = { ...WEEK_DEFAULT }; }
  return cache;
}
export function setWeek(patch) {
  const next = { ...read(), ...(typeof patch === "function" ? patch(read()) : patch) };
  next.skip = (next.skip || []).filter((d) => d >= nlDate()); // oude uitzonderingen opruimen
  next.work = (next.work || []).filter((d) => d >= nlDate());
  next.destOn = Object.fromEntries(Object.entries(next.destOn || {}).filter(([d]) => d >= nlDate()));
  next.nights = (next.nights || []).filter((d) => d >= addDays(nightOf(), -1)); // vannacht en gisternacht tellen nog mee
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  localStorage.setItem(AT, String(Date.now()));
  subs.forEach((f) => f());
  push();
}

// Server-kopie (voor de wekker en later HA). Laatste wijziging wint; mislukt stil als je niet ingelogd bent.
const AT = "thuis:werkweek:at";
let pushT;
function push() {
  clearTimeout(pushT);
  pushT = setTimeout(() => postJson("/api/thuis/week", { week: read(), at: Number(localStorage.getItem(AT)) || Date.now() }).catch(() => {}), 800);
}
let synced;
export function syncWeek() {
  synced ||= getJson("/api/thuis/week")
    .then((r) => {
      const localAt = Number(localStorage.getItem(AT)) || 0;
      if (r.week && r.at > localAt) {
        cache = { ...WEEK_DEFAULT, ...r.week };
        localStorage.setItem(KEY, JSON.stringify(cache));
        localStorage.setItem(AT, String(r.at));
        subs.forEach((f) => f());
      } else if (localAt > r.at || !r.stored) push();
      return r;
    })
    .catch(() => ({}));
  return synced;
}
export function useWerkweek() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read);
}

// Slaap je die nacht thuis of niet? Aan/uit.
export function toggleNight(date) {
  setWeek((w) => ({ nights: w.nights.includes(date) ? w.nights.filter((x) => x !== date) : [...w.nights, date].sort() }));
}

// Bestemming kiezen: voor één datum of elke week op die weekdag. Bewaart als favoriet.
export function chooseDest(date, place, everyWeek) {
  setWeek((w) => {
    if (!place) { const destOn = { ...w.destOn }; delete destOn[date]; return { destOn }; }
    const places = place.home ? w.places || [] : [place, ...(w.places || []).filter((p) => p.id !== place.id)].slice(0, 8);
    if (everyWeek) {
      const destOn = { ...w.destOn };
      delete destOn[date];
      return { places, destOn, dest: { ...w.dest, [weekday(date)]: place } };
    }
    return { places, destOn: { ...w.destOn, [date]: place } };
  });
}

// Eerstvolgende werkdagen vanaf nu (een dag telt niet meer zodra het vertrek voorbij is).
// travel: { [date]: {min, km} } uit Google; anders `fallback` minuten.
// Thuiswerkdagen tellen alleen mee met withHome (werkweek-lijst); planner en wekker slaan ze over.
export function upcoming(week, travel, fallback, count = 5, nowMin, withHome = false) {
  const today = nlDate();
  const out = [];
  for (let i = 0; i < 21 && out.length < count; i++) {
    const date = addDays(today, i);
    if (!isWorkday(week, date)) continue;
    const dest = destFor(week, date);
    if (dest?.home) {
      if (withHome) out.push({ date, dayOffset: i, dest, home: true });
      continue;
    }
    const t = dest ? travel?.[date] : null;
    const p = dayPlan(week, t?.min ?? fallback);
    if (i === 0 && nowMin != null && nowMin >= toMin(p.depart)) continue;
    out.push({ date, dayOffset: i, dest, google: Boolean(t?.min), km: t?.km, ...p });
  }
  return out;
}

// Feestdagen in de komende `days` dagen die anders een werkdag waren: [{date, dayOffset, name}].
export function comingHolidays(week, days = 21) {
  const today = nlDate();
  return Array.from({ length: days }, (_, i) => ({ date: addDays(today, i), dayOffset: i }))
    .map((x) => ({ ...x, name: holidayOff(week, x.date) }))
    .filter((x) => x.name && !week.skip.includes(x.date) && !(week.offUntil && x.date <= week.offUntil));
}

// Rijtijd per werkdag via /api/thuis/travel (Google, verwacht verkeer op dat tijdstip).
// Gedeelde cache in de module: kaart en planner vragen hetzelfde op, één verzoek.
const tCache = new Map();
const tSubs = new Set();
export function useTravel(week) {
  const dates = upcoming(week, null, 30, 5).filter((u) => u.dest);
  const q = dates.map((u) => `${u.date}:${u.dest.id}`).join(",");
  const key = `${week.arrive}|${q}`;
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    tSubs.add(f);
    return () => tSubs.delete(f);
  }, []);
  useEffect(() => {
    if (!q) return;
    const hit = tCache.get(key);
    if (hit && (hit.p || Date.now() - hit.at < 10 * 60000)) return;
    const entry = { at: Date.now(), data: hit?.data };
    entry.p = getJson(`/api/thuis/travel?arrive=${encodeURIComponent(week.arrive)}&q=${encodeURIComponent(q)}`)
      .then((r) => { entry.data = r; })
      .catch(() => {})
      .finally(() => { entry.p = null; entry.at = Date.now(); tSubs.forEach((f) => f()); });
    tCache.set(key, entry);
  }, [key]);
  const r = tCache.get(key)?.data;
  const map = Object.fromEntries((r?.days || []).filter((x) => x.min).map((x) => [x.date, x]));
  return { map, configured: r?.configured, missing: r?.missing || [] };
}

// Suggesties zoals Google Maps; sessietoken bundelt de tikken van één zoekactie.
export async function searchPlaces(q, session) {
  return getJson(`/api/thuis/places?q=${encodeURIComponent(q)}&s=${session}`);
}
