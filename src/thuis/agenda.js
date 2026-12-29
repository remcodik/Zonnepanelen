// Afspraken uit Google Agenda (/api/thuis/agenda) voor op het scherm.
import { nlDate, addDays } from "./format.js";

const nogTeGaan = (x, now) => x.end > now || x.start >= now;

// Wat vanaf vandaag begint en nog niet voorbij is, zonder verborgen titels.
export function komende(items, now) {
  const today = nlDate(now);
  return (items || []).filter((x) => !x.hidden && x.date >= today && nogTeGaan(x, now));
}

// Hoofdscherm: de eerste n afspraken. Wat al eerder begon (een vakantie) staat eronder en wijkt alleen
// voor afspraken van vandaag en morgen.
export function opDag(items, now, n) {
  const today = nlDate(now), morgen = addDays(today, 1);
  const straks = komende(items, now).slice(0, n);
  const loopt = (items || []).filter((x) => !x.hidden && x.date < today && x.end > now);
  const plek = Math.max(1, n - straks.filter((x) => x.date <= morgen).length);
  const erbij = straks.length < n || straks.at(-1).date > morgen ? loopt.slice(0, plek) : [];
  return [...straks.slice(0, n - erbij.length), ...erbij];
}

// Kort is alleen de weekdag ("vr"); vanaf 7 dagen vooruit met datum ("wo 20 jan"), anders lijkt het deze week.
export function dagNaam(date, now, lang) {
  const today = nlDate(now);
  if (date <= today) return "vandaag";
  if (date === addDays(today, 1)) return "morgen";
  const d = new Date(`${date}T12:00:00Z`), stijl = lang ? "long" : "short";
  if (!lang && date < addDays(today, 7)) return d.toLocaleDateString("nl-NL", { weekday: "short", timeZone: "UTC" });
  return d.toLocaleDateString("nl-NL", { weekday: stijl, day: "numeric", month: stijl, timeZone: "UTC" });
}

// "07:30", "morgen 07:00", "vr hele dag", "wo 20 jan 08:00", en voor wat al eerder begon "t/m 4 jan"
export function wanneer(x, now) {
  const today = nlDate(now);
  if (x.date < today) return x.lastDate > today ? `t/m ${new Date(`${x.lastDate}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" })}` : "loopt nog";
  const dag = dagNaam(x.date, now);
  if (dag === "vandaag") return x.time || dag;
  if (!x.time && x.date >= addDays(today, 7)) return dag; // de datum zegt genoeg
  return `${dag} ${x.time || "hele dag"}`;
}

// Volledige lijst, per dag; wat eerder begon staat onder vandaag.
export function perDag(items, now) {
  const today = nlDate(now), out = new Map();
  for (const x of (items || []).filter((q) => nogTeGaan(q, now))) {
    const k = x.date < today ? today : x.date;
    out.set(k, [...(out.get(k) || []), x]);
  }
  return [...out];
}
