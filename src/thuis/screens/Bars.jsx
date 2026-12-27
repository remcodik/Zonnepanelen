// Eenvoudige staafgrafiek in de stijl van het ontwerp. Tik op een staaf voor
// de waarde. bars: [{ key, label, value, prev?, dim?, title }]
import { useState } from "react";
import { Maatlijn } from "../viz.jsx";

export default function Bars({ bars, height = 150, fmt = (v) => v, maat, color = "var(--sunf)", showEvery = 1 }) {
  const [sel, setSel] = useState(null);
  const max = Math.max(1, ...bars.flatMap((b) => [b.value || 0, b.prev || 0]));
  const hasPrev = bars.some((b) => b.prev != null);
  const s = bars.find((b) => b.key === sel);
  return (
    <div>
      <div className="mute" style={{ fontSize: 12, minHeight: 18 }}>
        {s ? (
          <span>
            <b style={{ color: "var(--ink)", fontWeight: 500 }}>{s.title || s.label}:</b> {fmt(s.value)}
            {s.prev != null ? ` (vorig jaar ${fmt(s.prev)})` : ""}
          </span>
        ) : (
          "Tik op een staaf voor het getal"
        )}
      </div>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${bars.length},minmax(0,1fr))`, gap: bars.length > 20 ? 2 : 4, alignItems: "end", height, marginTop: 8, borderBottom: "1px solid var(--line)" }}>
        {maat && <Maatlijn max={max * (height / (height - 6))} fmt={maat} />}
        {bars.map((b) => (
          <button
            key={b.key}
            onClick={() => setSel(sel === b.key ? null : b.key)}
            aria-label={`${b.title || b.label}: ${fmt(b.value)}`}
            style={{ display: "flex", gap: 2, alignItems: "flex-end", justifyContent: "center", height: "100%", border: 0, padding: 0, background: "transparent", cursor: "pointer" }}
          >
            {hasPrev && <span style={{ flex: 1, maxWidth: 9, borderRadius: "3px 3px 1px 1px", height: Math.max(2, Math.round(((b.prev || 0) / max) * (height - 6))), background: "var(--bar)" }} />}
            <span
              style={{
                flex: 1,
                maxWidth: hasPrev ? 9 : 22,
                borderRadius: "3px 3px 1px 1px",
                height: b.value == null ? 0 : Math.max(2, Math.round((b.value / max) * (height - 6))),
                background: color,
                opacity: b.dim ? 0.55 : 1,
                outline: sel === b.key ? "2px solid var(--ink)" : "none",
                outlineOffset: 1,
              }}
            />
          </button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${bars.length},minmax(0,1fr))`, gap: bars.length > 20 ? 2 : 4, marginTop: 6 }}>
        {bars.map((b, i) => (
          <span key={b.key} className="mute" style={{ fontSize: 10, textAlign: "center", whiteSpace: "nowrap", overflow: "visible" }}>
            {i % showEvery === 0 ? b.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
