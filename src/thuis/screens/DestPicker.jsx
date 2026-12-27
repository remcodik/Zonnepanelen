// Bestemming kiezen zoals in Google Maps: typ een bedrijfsnaam, kies een suggestie.
import { useEffect, useMemo, useRef, useState } from "react";
import { chooseDest, searchPlaces, weekday, HOME, homeWakeTime } from "../werkweek.js";

const WD = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

export default function DestPicker({ date, week, onClose }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState({ suggestions: [] });
  const [busy, setBusy] = useState(false);
  const [every, setEvery] = useState(!week.dest?.[weekday(date)]);
  const session = useMemo(() => Math.random().toString(36).slice(2) + Date.now().toString(36), []);
  const timer = useRef();
  const input = useRef();
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 3) return setRes((r) => ({ ...r, suggestions: [] }));
    timer.current = setTimeout(() => {
      setBusy(true);
      searchPlaces(q.trim(), session)
        .then(setRes)
        .catch((e) => setRes({ suggestions: [], error: e.message }))
        .finally(() => setBusy(false));
    }, 350);
    return () => clearTimeout(timer.current);
  }, [q, session]);

  const pick = (p) => { chooseDest(date, { id: p.id, name: p.name, sub: p.sub || "" }, every); onClose(); };
  const list = q.trim().length >= 3 ? res.suggestions : week.places || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "4px 0 14px" }}>
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Zoek bedrijf of adres"
        aria-label="Zoek bestemming"
        style={{ font: "inherit", fontSize: 16, color: "var(--ink)", background: "var(--chip)", border: 0, borderRadius: 12, padding: "12px 14px", outline: "none" }}
      />
      <div className="seg" role="group" aria-label="Geldt voor" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
        <button aria-pressed={!every} onClick={() => setEvery(false)}>Alleen deze dag</button>
        <button aria-pressed={every} onClick={() => setEvery(true)}>Elke {WD[weekday(date)]}</button>
      </div>
      {q.trim().length < 3 && (
        <button onClick={() => { chooseDest(date, HOME, every); onClose(); }} style={{ display: "flex", gap: 12, alignItems: "center", textAlign: "left", background: "transparent", border: 0, padding: "8px 2px", cursor: "pointer", color: "var(--ink)" }}>
          <span style={{ width: 32, height: 32, flex: "none", borderRadius: 16, background: "color-mix(in srgb, var(--good) 20%, transparent)", color: "var(--good)", display: "grid", placeItems: "center" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" /></svg>
          </span>
          <span style={{ display: "flex", flexDirection: "column" }}>
            <b style={{ fontSize: 14, fontWeight: 500 }}>Thuiswerken</b>
            <span className="mute" style={{ fontSize: 12 }}>Geen rit en geen voorverwarmen, laden op zon, {week.homeWake ? `wekker ${homeWakeTime(week)}` : "geen wekker"}</span>
          </span>
        </button>
      )}
      {q.trim().length < 3 && list.length > 0 && <span className="mute" style={{ fontSize: 11 }}>Favorieten</span>}
      {list.map((p) => (
        <button key={p.id} onClick={() => pick(p)} style={{ display: "flex", gap: 12, alignItems: "center", textAlign: "left", background: "transparent", border: 0, padding: "8px 2px", cursor: "pointer", color: "var(--ink)" }}>
          <span style={{ width: 32, height: 32, flex: "none", borderRadius: 16, background: "var(--chip)", display: "grid", placeItems: "center" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
          </span>
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <b style={{ fontSize: 14, fontWeight: 500 }}>{p.name}</b>
            {p.sub && <span className="mute" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.sub}</span>}
          </span>
        </button>
      ))}
      {busy && <span className="mute" style={{ fontSize: 12 }}>Zoeken…</span>}
      {res.configured === false && <span style={{ fontSize: 12, color: "var(--sun)" }}>Zoeken werkt zodra de Google-sleutel in Vercel staat.</span>}
      {res.error && <span style={{ fontSize: 12, color: "var(--bad)" }}>{res.error}</span>}
      <button className="badge" style={{ border: 0, cursor: "pointer" }} onClick={onClose}>Annuleer</button>
    </div>
  );
}
