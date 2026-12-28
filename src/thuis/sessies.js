// Laadsessies: ophalen, filteren, exporteren en een CSV-export (bv. E-Flux) inlezen.
import { TZ } from "./format.js";
import { tariffFor, zonWaarde } from "../calc.js";
import { xlsxBlob, download } from "./xlsx.js";

const parts = (ts) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(ts).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
};
export const nlDay = (ts) => { const p = parts(ts); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; };
export const nlClock = (ts) => { const p = parts(ts); return `${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`; };
const wall = (ts) => { const p = parts(ts); return new Date(p.y, p.m - 1, p.d, p.h, p.mi); };
export const duration = (s) => (s.end ? Math.round((s.end - s.start) / 60000) : null);
export const fmtDur = (min) => (min == null ? "–" : `${Math.floor(min / 60)}u${String(min % 60).padStart(2, "0")}`);

// Vergoeding en kosten met de tarieven die golden op de dag van de sessie (Instellingen).
// netKost = betaalde netstroom; gemist = wat de zon in de auto anders had opgebracht.
export function enrich(list, tariffs) {
  return list.map((s) => {
    const day = nlDay(s.start), t = tariffFor(tariffs, day), rate = t?.laad ?? null;
    const sun = s.sun ?? null, grid = sun == null ? null : s.kwh - sun, zon = zonWaarde(t, day);
    return {
      ...s, day, rate, grid,
      amount: rate == null ? null : Math.round(s.kwh * rate * 100) / 100,
      netKost: grid == null || t?.stroom == null ? null : grid * t.stroom,
      gemist: sun === 0 ? 0 : sun == null || zon == null ? null : sun * zon,
    };
  });
}

// Wat laden opbrengt. over = vergoeding min netstroom (zon is gratis); netto = ook min
// wat die zon anders had opgebracht (null als het teruglevertarief ontbreekt).
// Sessies zonder laad- of stroomtarief of zon/net-verdeling tellen niet mee.
export function opbrengst(list) {
  const ok = list.filter((s) => s.amount != null && s.netKost != null);
  if (!ok.length) return null;
  const som = (f) => ok.reduce((n, s) => n + f(s), 0);
  const zon = som((s) => s.sun), net = som((s) => s.grid);
  const vergoed = som((s) => s.amount), zonVergoed = som((s) => s.sun * s.rate), netKost = som((s) => s.netKost), gemist = ok.some((s) => s.gemist == null) ? null : som((s) => s.gemist);
  return {
    zon, net, vergoed, zonVergoed, netVergoed: vergoed - zonVergoed, netKost, gemist,
    over: vergoed - netKost, netto: gemist == null ? null : vergoed - netKost - gemist,
    mist: list.length - ok.length,
  };
}

export function totals(list) {
  const kwh = list.reduce((n, s) => n + s.kwh, 0);
  const amount = list.every((s) => s.amount != null) ? list.reduce((n, s) => n + s.amount, 0) : null;
  const min = list.reduce((n, s) => n + (duration(s) || 0), 0);
  return { count: list.length, kwh, amount, min };
}

const bron = (s) => ({ import: "ingelezen", ha: "geschat" })[s.source] || "voorbeeld";
export const opmerking = (s) => [s.loopt && "laadt mogelijk nog", s.onvolledig && "meting onvolledig", s.heelUur && "tijd op hele uren"].filter(Boolean).join(", ");
const oudNieuw = (list) => [...list].sort((a, b) => a.start - b.start);

// Csv voor Nederlands Excel: puntkomma's en decimale komma's. Voorbeeldsessies gaan er nooit in.
export function csvText(list) {
  const cel = (v) => { const t = v == null ? "" : String(v); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const getal = (v, n = 2) => (v == null ? "" : v.toFixed(n).replace(".", ","));
  const datum = (ts) => nlDay(ts).split("-").reverse().join("-");
  const kop = ["Datum", "Start", "Einddatum", "Eind", "Duur (u:mm)", "kWh", "Tarief euro/kWh", "Vergoeding euro", "Laadpas", "Bron", "Opmerking"];
  const rows = oudNieuw(list).filter((s) => s.source !== "demo").map((s) => {
    const min = duration(s);
    return [datum(s.start), nlClock(s.start), s.end ? datum(s.end) : "", s.end ? nlClock(s.end) : "", min == null ? "" : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`,
      getal(s.kwh), getal(s.rate, 4), getal(s.amount), s.card, bron(s), opmerking(s)];
  });
  return `\ufeff${[kop, ...rows].map((r) => r.map(cel).join(";")).join("\r\n")}\r\n`;
}
export const exportCsv = (list, from, to) => download(new Blob([csvText(list)], { type: "text/csv;charset=utf-8" }), `laadsessies_${from}_${to}.csv`);

export function exportXlsx(list, from, to) {
  const cols = [
    { h: "Datum", w: 12, fmt: "date" },
    { h: "Start", w: 8, fmt: "time" },
    { h: "Eind", w: 8, fmt: "time" },
    { h: "Duur (u:mm)", w: 11, fmt: "dur" },
    { h: "kWh", w: 9, fmt: "kwh" },
    { h: "Tarief €/kWh", w: 12, fmt: "euro" },
    { h: "Vergoeding", w: 12, fmt: "euro" },
    { h: "Laadpas", w: 14 },
    { h: "Bron", w: 10 },
    { h: "Opmerking", w: 30 },
  ];
  const rows = oudNieuw(list).map((s) => [
    wall(s.start), wall(s.start), s.end ? wall(s.end) : null, duration(s) == null ? null : duration(s) / 1440, s.kwh, s.rate, s.amount, s.card || "", bron(s), opmerking(s),
  ]);
  const t = totals(list);
  rows.push([], ["Totaal", null, null, t.min / 1440, Math.round(t.kwh * 100) / 100, null, t.amount == null ? null : Math.round(t.amount * 100) / 100]);
  download(xlsxBlob("Laadsessies", cols, rows), `laadsessies_${from}_${to}.xlsx`);
}

// ---------- CSV inlezen ----------
// Kolomnamen verschillen per portal; we zoeken op trefwoorden (NL en EN).
const FIND = {
  start: /(start|begin|gestart|aanvang)/,
  end: /(eind|einde|end|stop|gestopt)/,
  kwh: /(kwh|energie|energy|volume|verbruik)/,
  cost: /(bedrag|kosten|cost|amount|prijs|price|totaal|total)/,
  card: /(pas|card|token|tag|uid)/,
};
function splitLine(line, sep) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === sep && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
const num = (v) => { if (v == null || v === "") return NaN; let t = String(v).replace(/[€\s]|kwh/gi, ""); if (/,\d{1,3}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else t = t.replace(/,/g, ""); return Number(t); };
// NL-wandtijd naar ms (zomer-/wintertijd goed).
function nlTs(y, m, d, h = 0, mi = 0, s = 0) {
  const guess = Date.UTC(y, m - 1, d, h, mi, s);
  for (const off of [1, 2]) { const ts = guess - off * 3600000; const p = parts(ts); if (p.h === h && p.d === d) return ts; }
  return guess - 3600000;
}
export function parseDate(v) {
  const t = String(v || "").trim();
  if (!t) return NaN;
  if (/\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(t)) return Date.parse(t);
  let m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (m) return nlTs(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})[ T,]*(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t);
  if (m) return nlTs(+m[3], +m[2], +m[1], +m[4], +m[5], +(m[6] || 0));
  return NaN;
}
export function parseCsv(text) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { sessions: [], error: "Leeg bestand" };
  const sep = [";", ",", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const head = splitLine(lines[0], sep).map((h) => h.toLowerCase());
  const col = {};
  for (const [k, re] of Object.entries(FIND)) col[k] = head.findIndex((h, i) => re.test(h) && !Object.values(col).includes(i) && !(k === "card" && /kwh|bedrag/.test(h)));
  if (col.start < 0 || col.kwh < 0) return { sessions: [], error: `Kolommen niet herkend (gevonden: ${head.join(", ")}). Nodig: start en kWh.` };
  const sessions = lines.slice(1).map((l) => splitLine(l, sep)).map((r) => ({
    start: parseDate(r[col.start]), end: col.end >= 0 ? parseDate(r[col.end]) : null, kwh: num(r[col.kwh]), cost: col.cost >= 0 ? num(r[col.cost]) : null, card: col.card >= 0 ? r[col.card] : null,
  })).filter((s) => Number.isFinite(s.start) && s.kwh > 0);
  return { sessions, skipped: lines.length - 1 - sessions.length, columns: Object.fromEntries(Object.entries(col).filter(([, i]) => i >= 0).map(([k, i]) => [k, head[i]])) };
}
