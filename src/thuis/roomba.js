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
