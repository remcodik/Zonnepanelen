// Afspraken uit Google Agenda (/api/thuis/agenda) voor op het scherm.
import { nlDate, addDays } from "./format.js";

const nogTeGaan = (x, now) => x.end > now || x.start >= now;

// Hoofdscherm: wat vanaf vandaag begint en nog niet voorbij is. Een vakantie die al loopt en
// verborgen titels staan alleen in de volledige lijst.
export function komende(items, now) {
  const today = nlDate(now);
  return (items || []).filter((x) => !x.hidden && x.date >= today && nogTeGaan(x, now));
}

export function dagNaam(date, now, lang) {
  const today = nlDate(now);
  if (date <= today) return "vandaag";
  if (date === addDays(today, 1)) return "morgen";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", lang ? { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } : { weekday: "short", timeZone: "UTC" });
}

// "07:30", "morgen 07:00", "vr hele dag"
export function wanneer(x, now) {
  const dag = dagNaam(x.date, now);
  const tijd = x.time || "hele dag";
  return dag === "vandaag" ? (x.time ? tijd : "vandaag") : `${dag} ${tijd}`;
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
