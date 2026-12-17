// Aansluit-checklist: per bron wat er al staat en wat nog moet. Met Home Assistant
// gekoppeld zie je per entity of hij gevonden is, en kies je zo nodig de juiste.
import { useEffect, useState } from "react";
import { getJson, postJson } from "../api.js";

const TONE = { ok: ["var(--good)", "✓"], mist: ["var(--bad)", "!"], onbereikbaar: ["var(--sun)", "!"], wacht: ["var(--pm)", "·"] };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const STATUS_NL = { ok: "gevonden", mist: "niet gevonden", onbereikbaar: "onbereikbaar", wacht: "wacht op HA" };

function Dot({ ok, warn }) {
  const c = ok ? "var(--good)" : warn ? "var(--sun)" : "var(--pm)";
  return (
    <span style={{ width: 26, height: 26, borderRadius: 13, flex: "none", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, color: ok ? "#fff" : c, background: ok ? c : "transparent", border: ok ? 0 : `1.5px solid ${c}` }}>
      {ok ? "✓" : warn ? "!" : ""}
    </span>
  );
}

function Ring({ done, total }) {
  const p = total ? done / total : 0;
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r="36" fill="none" stroke="var(--chip)" strokeWidth="8" />
      <circle cx="42" cy="42" r="36" fill="none" stroke="var(--good)" strokeWidth="8" strokeLinecap="round" pathLength="100" strokeDasharray={`${p * 100} 100`} transform="rotate(-90 42 42)" />
      <text x="42" y="47" textAnchor="middle" fontSize="17" fontWeight="600" fill="var(--ink)" style={{ fontFamily: "Geist Mono, monospace" }}>{Math.round(p * 100)}%</text>
    </svg>
  );
}

function Item({ it, onMap, busy }) {
  const [c, sym] = TONE[it.status];
  return (
    <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
      <span style={{ width: 20, height: 20, borderRadius: 10, flex: "none", marginTop: 1, display: "grid", placeItems: "center", fontSize: 11, fontWeight: 700, color: it.status === "ok" ? "#fff" : c, background: it.status === "ok" ? c : "transparent", border: it.status === "ok" ? 0 : `1.5px solid ${c}` }}>{sym}</span>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500 }}>{it.label}</span>
          <span className="mute" style={{ fontSize: 12, flex: "none" }}>{it.status === "ok" && it.state != null ? it.state : STATUS_NL[it.status]}</span>
        </div>
        <span className="num mute" style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {it.actual}{it.mapped ? ` (app: ${it.canon})` : ""}
        </span>
        {it.status === "mist" && it.candidates.length > 0 && (
          <select disabled={busy} defaultValue="" onChange={(e) => e.target.value && onMap(it.canon, e.target.value)}
            style={{ font: "inherit", fontSize: 13, marginTop: 4, padding: "8px 10px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)" }}>
            <option value="">Kies de juiste uit HA…</option>
            {it.candidates.map((c) => <option key={c.id} value={c.id}>{c.name ? `${c.name} · ${c.id}` : c.id}</option>)}
          </select>
        )}
        {it.mapped && (
          <button onClick={() => onMap(it.canon, null)} disabled={busy} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, color: "var(--grid)", fontSize: 12, cursor: "pointer" }}>Koppeling herstellen</button>
        )}
      </div>
    </div>
  );
}

export default function Koppelen({ d, go }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => getJson("/api/thuis/check").then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const onMap = async (canon, actual) => {
    setBusy(true);
    try { await postJson("/api/thuis/check", { canon, actual }); await load(); d.reload(); } catch (e) { d.say(e.message); }
    setBusy(false);
  };
  if (err) return <div className="banner err">{err}</div>;
  if (!data) return <div className="card mute">Even kijken wat er al staat…</div>;
  if (!Array.isArray(data.groups) || !Array.isArray(data.steps)) return <div className="banner err">Kon de checklist niet laden.</div>;

  const ents = data.groups.flatMap((g) => g.items);
  const stepsOk = data.steps.filter((s) => s.ok).length;
  const done = stepsOk + ents.filter((i) => i.status === "ok").length;
  const total = data.steps.length + ents.length;
  const copy = () => {
    const lines = ["Thuis-app: nog niet gekoppeld", ...data.steps.filter((s) => !s.ok).map((s) => `- ${s.label}: ${s.detail || s.how}`), ...data.groups.flatMap((g) => g.items.filter((i) => i.status !== "ok").map((i) => `- ${g.label} / ${i.label}: ${i.actual} (${STATUS_NL[i.status]})`))];
    navigator.clipboard?.writeText(lines.join("\n")).then(() => d.say("Lijst gekopieerd"));
  };

  return (
    <>
      <button onClick={() => go("instellingen")} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", color: "var(--grid)", font: "inherit", fontSize: 15, cursor: "pointer" }}>‹ Instellingen</button>
      <div className="card" style={{ display: "flex", gap: 18, alignItems: "center" }}>
        <Ring done={done} total={total} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em" }}>{done === total ? "Alles is gekoppeld" : `Nog ${total - done} te doen`}</span>
          <span className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>
            {data.ha ? "Home Assistant is bereikbaar. Wat niet gevonden is, kies je hieronder uit HA." : "De app is klaar. Zodra Home Assistant draait, vink je hier per onderdeel af wat er werkt."}
          </span>
        </div>
      </div>

      <div className="card" style={{ padding: "6px 18px" }}>
        {data.steps.map((s) => (
          <div key={s.key} className="row" style={{ alignItems: "flex-start", gap: 12 }}>
            <Dot ok={s.ok} warn={!s.ok && s.key === "ha" && !!s.detail && !s.detail.startsWith("HA_URL")} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{s.label}</span>
              <span className="mute" style={{ fontSize: 12, lineHeight: 1.45 }}>{s.ok ? s.detail || "In orde" : s.detail ? `${cap(s.detail)}. ${s.how}` : s.how}</span>
            </div>
          </div>
        ))}
      </div>

      {data.groups.map((g) => (
        <div key={g.key} className="card" style={{ padding: "4px 18px" }}>
          <button onClick={() => setOpen(open === g.key ? null : g.key)} aria-expanded={open === g.key}
            style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "14px 0" }}>
            <Dot ok={data.ha && g.ok === g.total} warn={data.ha && g.ok < g.total} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{g.label}</span>
              <span className="mute" style={{ fontSize: 12 }}>{data.ha ? `${g.ok} van ${g.total} gevonden` : `${g.total} onderdelen`}</span>
            </div>
            <span className="mute" style={{ fontSize: 18, transform: open === g.key ? "rotate(90deg)" : "none", transition: "transform .2s" }}>›</span>
          </button>
          {open === g.key && (
            <div style={{ paddingBottom: 10 }}>
              <p className="note" style={{ fontSize: 12, marginBottom: 4 }}>{g.how}</p>
              {g.items.map((it) => <Item key={it.canon} it={it} onMap={onMap} busy={busy} />)}
            </div>
          )}
        </div>
      ))}

      <button className="pill" onClick={copy}>Kopieer wat nog mist</button>
    </>
  );
}
