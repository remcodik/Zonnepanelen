// Vaste werkweek: per weekdag aan/uit, aankomsttijd en marges. Gedeeld via localStorage
// zodat de werkweek-kaart en de laadplanner altijd hetzelfde rooster zien.
import { useSyncExternalStore } from "react";
import { addDays, nlDate } from "./format.js";

const KEY = "thuis:werkweek";
// days: index = JS getDay (0 = zondag).
export const WEEK_DEFAULT = {
  on: true,
  days: [false, true, true, true, true, true, false],
  arrive: "07:30",
  buffer: 10, // minuten marge op de reistijd (file, parkeren, lopen)
  preheat: 15, // minuten voorverwarmen vóór vertrek
  readyBefore: 15, // laden klaar zoveel minuten vóór het voorverwarmen
  offUntil: null, // vakantie/vrij t/m deze datum (YYYY-MM-DD)
  skip: [], // losse vrije dagen (YYYY-MM-DD)
};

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
  cache = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  subs.forEach((f) => f());
}
export function useWerkweek() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read);
}

export const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const fromMin = (m) => { const t = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export function isWorkday(week, date) {
  if (!week.on) return false;
  if (week.offUntil && date <= week.offUntil) return false;
  if (week.skip.includes(date)) return false;
  return Boolean(week.days[new Date(`${date}T12:00:00Z`).getUTCDay()]);
}

// Terugrekenen vanaf aankomst. Vertrek afgerond naar beneden op 5 minuten.
export function dayPlan(week, travelMin) {
  const arrive = toMin(week.arrive);
  const depart = Math.floor((arrive - travelMin - week.buffer) / 5) * 5;
  const preheat = depart - week.preheat;
  const ready = preheat - week.readyBefore;
  return { arrive: week.arrive, depart: fromMin(depart), preheat: fromMin(preheat), ready: fromMin(ready), travel: travelMin };
}

// Eerstvolgende werkdagen vanaf nu (een dag telt niet meer zodra het vertrek voorbij is).
export function upcoming(week, travelMin, count = 5, nowMin) {
  const p = dayPlan(week, travelMin);
  const today = nlDate();
  const out = [];
  for (let i = 0; i < 21 && out.length < count; i++) {
    const date = addDays(today, i);
    if (!isWorkday(week, date)) continue;
    if (i === 0 && nowMin != null && nowMin >= toMin(p.depart)) continue;
    out.push({ date, dayOffset: i, ...p });
  }
  return out;
}
