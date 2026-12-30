// Roomba: maximaal 3 dagen per week, één keer per dag. Bron: Home Assistant (historie);
// zonder HA telt de app de starts op dit toestel, als voorbeeld.
import { useEffect, useState } from "react";
import { getJson } from "./api.js";
import { nlDate, addDays } from "./format.js";
import { DEVICES } from "../../api/_lib/thuis-config.js";

export const ROOMBA_MAX = DEVICES.roomba.maxPerWeek;
const KEY = "thuis:roomba";
const monday = () => { const t = nlDate(); return addDays(t, -((new Date(`${t}T12:00:00Z`).getUTCDay() + 6) % 7)); };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

let days = read();
const subs = new Set();
const set = (next) => {
  days = [...new Set(next)].sort();
  localStorage.setItem(KEY, JSON.stringify(days));
  subs.forEach((f) => f());
};

export function roombaWeek() {
  const from = monday();
  const list = days.filter((x) => x >= from);
  const today = list.includes(nlDate());
  return { n: list.length, max: ROOMBA_MAX, today, mag: !today && list.length < ROOMBA_MAX };
}
export const roombaGestart = () => set([...days.filter((x) => x >= monday()), nlDate()]);

// Wat is hij aan het doen? { tekst, kort, kleur, let } of null als de stand onbekend is; op het dock: { dock: true }.
// `x` = de stofzuiger uit Home Assistant (discoverDevices). `let` = hij heeft je nodig, `kort` = voor de widget.
// Zo geeft de iRobot-koppeling het door: paused = gestopt midden in een beurt, idle = beurt voorbij maar niet op het dock.
// Een fase die de koppeling niet kent wordt "error" zonder foutcode; dan zegt `status` wat er echt is.
const FOUT = [
  [[1, 3, 13, 60, 67], "wiel van de vloer"], [[4, 5, 7, 10, 78, 79], "wiel vast"], [[2, 1000, 1001], "borstel vast"], [[8, 11], "probleem met de bak"], [[14], "bak ontbreekt"], [[36], "bak vol"],
  [[6, 12], "bij een afstapje"], [[9, 16], "bumper vast"], [[17, 33, 48], "weg geblokkeerd"], [[18, 20, 85, 86], "komt niet op het dock"], [[19], "komt niet van het dock"],
  [[21, 22, 24, 40, 42, 43, 58, 69, 75, 88, 99], "is de weg kwijt"], [[46], "accu leeg"], [[23, 101, 106, 107, 108, 109, 110, 111, 114, 115, 118, 120, 123], "accuprobleem"], [[15, 25, 31, 34, 39, 47], "opnieuw opstarten"],
];
const DOCK = { tekst: "op het dock", dock: true };
const KLAAR = { tekst: "klaar, niet op dock", kort: "niet op dock", kleur: "var(--sunf)", let: true };
const ZUIGT = { tekst: "zuigt", kleur: "var(--good)" };
export function roombaStand(x) {
  const st = x?.stand ?? (x?.w >= 10 ? "cleaning" : x ? "docked" : null);
  if (st === "docked") return DOCK;
  if (st === "cleaning") return ZUIGT;
  if (st === "returning") return { tekst: "rijdt terug", kleur: "var(--good)" };
  if (!["idle", "paused", "error"].includes(st)) return null;
  if (st === "error" && !x.fout) {
    if (x.status === "Mission Complete") return KLAAR;
    if (x.status === "Spot Cleaning") return ZUIGT;
  }
  if (st === "error" || x.fout) {
    const wat = x.status === "Base Unplugged" ? "dock heeft geen stroom" : FOUT.find(([codes]) => codes.includes(x.fout))?.[1];
    return { tekst: wat ? `storing, ${wat}` : "storing", kort: "storing", kleur: "var(--bad)", let: true };
  }
  return st === "idle" ? KLAAR : { tekst: "staat stil", kleur: "var(--sunf)", let: true };
}

export function useRoomba(live) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    return () => subs.delete(f);
  }, []);
  useEffect(() => {
    if (live) getJson("/api/thuis/roomba").then((r) => { if (r.mode === "live") set(r.days); }).catch(() => {});
  }, [live]);
  return roombaWeek();
}
