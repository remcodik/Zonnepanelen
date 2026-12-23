// Kleine visuele verdicts in plaats van zinnen: percentage groot, kleur zegt beter/slechter.
import { useId } from "react";
import { euro, hh } from "./format.js";

const sign = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
// better: "lower" = minder is beter (verbruik), "higher" = meer is beter (opbrengst)
export const tone = (pct, better = "lower") => (pct == null || pct === 0 ? "var(--mute)" : (pct < 0) === (better === "lower") ? "var(--good)" : "var(--bad)");

// Pijl-chip: ▼ 7%
export function DeltaChip({ pct, better = "lower", size = 13 }) {
  if (pct == null) return null;
  const c = tone(pct, better);
  return (
    <span className="num" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: `${size * 0.25}px ${size * 0.6}px`, borderRadius: 999, fontSize: size, fontWeight: 600, color: c, background: `color-mix(in srgb, ${c} 14%, transparent)`, whiteSpace: "nowrap" }}>
      <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 10 10" aria-hidden="true" style={{ transform: pct > 0 ? "rotate(180deg)" : "none" }}><path d="M5 9 1 3h8z" fill="currentColor" /></svg>
      {Math.abs(pct)}%
    </span>
  );
}

// Schuif rond een nullijn (= vergelijking). Vulling vanaf het midden naar de waarde; doel als stippellijn.
export function DeltaBar({ pct, better = "lower", goal = null, range = 30, base = "vorig jaar", label, demo, big = false }) {
  const c = tone(pct, better);
  const pos = (v) => 50 + (Math.max(-range, Math.min(range, v)) / range) * 50;
  const p = pct == null ? 50 : pos(pct);
  const left = Math.min(50, p), width = Math.abs(p - 50);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {(label || pct != null) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: big ? 15 : 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            {label}{demo && <i title="voorbeeld" style={{ width: 6, height: 6, borderRadius: 3, background: "var(--pm)", flex: "none" }} />}
          </span>
          <span className="num" style={{ fontSize: big ? 30 : 20, fontWeight: 600, color: c, lineHeight: 1, letterSpacing: "-.04em" }}>{pct == null ? "–" : `${sign(pct)}${Math.abs(pct)}%`}</span>
        </div>
      )}
      <div style={{ position: "relative", height: big ? 14 : 10, borderRadius: 999, background: "var(--chip)", overflow: "visible" }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 999, background: `linear-gradient(90deg, color-mix(in srgb, ${better === "lower" ? "var(--good)" : "var(--bad)"} 22%, transparent), transparent 45%, transparent 55%, color-mix(in srgb, ${better === "lower" ? "var(--bad)" : "var(--good)"} 22%, transparent))` }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: `${left}%`, width: `${width}%`, background: c, borderRadius: 999, transition: "all .6s cubic-bezier(.2,.8,.2,1)", boxShadow: `0 0 12px color-mix(in srgb, ${c} 55%, transparent)` }} />
        <div style={{ position: "absolute", left: "50%", top: -4, bottom: -4, width: 2, marginLeft: -1, background: "var(--ink)", borderRadius: 1, opacity: 0.55 }} />
        {goal != null && <div title={`doel ${sign(goal)}${Math.abs(goal)}%`} style={{ position: "absolute", left: `${pos(goal)}%`, top: -5, bottom: -5, width: 0, borderLeft: "2px dashed var(--ink)", opacity: 0.8 }} />}
        {pct != null && <div style={{ position: "absolute", left: `${p}%`, top: "50%", width: big ? 22 : 16, height: big ? 22 : 16, marginLeft: big ? -11 : -8, marginTop: big ? -11 : -8, borderRadius: "50%", background: "var(--card)", border: `3px solid ${c}`, transition: "left .6s cubic-bezier(.2,.8,.2,1)" }} />}
      </div>
      <div className="mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
        <span>{better === "lower" ? "zuiniger" : "minder"}</span>
        <span>{base}</span>
        <span>{better === "lower" ? "meer" : "beter"}</span>
      </div>
    </div>
  );
}

// Ring met percentage in het midden; optioneel doel als streepje op de ring.
export function Ring({ value, max = 100, size = 96, stroke = 10, color = "var(--good)", goal = null, children, track = "var(--chip)" }) {
  const id = useId().replace(/:/g, "");
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, value / max));
  const g = goal != null ? Math.max(0, Math.min(1, goal / max)) : null;
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ transform: "rotate(-90deg)", overflow: "visible" }}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".55" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#g${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${f * C} ${C}`} style={{ transition: "stroke-dasharray .8s cubic-bezier(.2,.8,.2,1)", filter: `drop-shadow(0 0 6px color-mix(in srgb, ${color} 50%, transparent))` }} />
        {g != null && (() => { const a = g * 2 * Math.PI; const x1 = size / 2 + (r - stroke) * Math.cos(a), y1 = size / 2 + (r - stroke) * Math.sin(a), x2 = size / 2 + (r + stroke) * Math.cos(a), y2 = size / 2 + (r + stroke) * Math.sin(a); return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />; })()}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>{children}</div>
    </div>
  );
}

// Twee balken onder elkaar: zonder → met (bv. eigen verbruik zonder en met laden op zon).
export function BeforeAfter({ a, b, la, lb, color = "var(--sunf)" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {[[a, la, 0.35], [b, lb, 1]].map(([v, l, o], i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "78px 1fr 44px", alignItems: "center", gap: 10 }}>
          <span className="mute" style={{ fontSize: 12 }}>{l}</span>
          <div style={{ height: 12, borderRadius: 6, background: "var(--chip)", overflow: "hidden" }}>
            <div style={{ width: `${v}%`, height: "100%", borderRadius: 6, background: color, opacity: o, transition: "width .8s cubic-bezier(.2,.8,.2,1)" }} />
          </div>
          <span className="num" style={{ fontSize: 15, fontWeight: 600, textAlign: "right", color: i ? color : "var(--mute)" }}>{v}%</span>
        </div>
      ))}
    </div>
  );
}

// Waar staat de prijs nu tussen goedkoopst en duurst? Kleurverloop groen → oranje → rood.
export function PriceRange({ pr }) {
  const span = Math.max(0.001, pr.hi - pr.lo);
  const at = (p) => ((p - pr.lo) / span) * 100;
  const save = pr.now ? pr.now.price - pr.min.price : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="mute" style={{ fontSize: 12 }}>Laagste beursprijs om {hh(pr.min.hour)}:00{pr.min.tomorrow ? " morgen" : ""}, tegen nu</span>
          <span className="num" style={{ fontSize: 30, fontWeight: 600, lineHeight: 1, letterSpacing: "-.04em", color: save > 0.005 ? "var(--good)" : "var(--mute)" }}>
            {save == null ? "–" : save > 0.005 ? `−${euro(save)}` : "nu al goedkoop"}
          </span>
        </span>
        <span className="mute" style={{ fontSize: 12, textAlign: "right" }}>per kWh</span>
      </div>
      <div style={{ position: "relative", height: 16, marginTop: 14 }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 8, background: "linear-gradient(90deg, var(--good), var(--sunf) 55%, var(--bad))", opacity: 0.9 }} />
        {[["min", pr.min.price, "var(--good)"], ["max", pr.max.price, "var(--bad)"]].map(([k, p, c]) => (
          <div key={k} style={{ position: "absolute", left: `${at(p)}%`, top: -3, bottom: -3, width: 3, marginLeft: -1.5, borderRadius: 2, background: "var(--card)", boxShadow: `0 0 0 1px ${c}` }} />
        ))}
        {pr.now && (
          <div style={{ position: "absolute", left: `${at(pr.now.price)}%`, top: "50%", transform: "translate(-50%,-50%)" }}>
            <div className="num" style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", padding: "2px 6px", borderRadius: 6, background: "var(--ink)", color: "var(--bg)" }}>nu {euro(pr.now.price)}</div>
            <div style={{ width: 24, height: 24, borderRadius: 12, background: "var(--card)", border: "4px solid var(--ink)", boxShadow: "0 2px 8px rgba(0,0,0,.25)" }} />
          </div>
        )}
      </div>
      <div className="num mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
        <span style={{ color: "var(--good)" }}>{euro(pr.lo)}</span>
        <span style={{ color: "var(--bad)" }}>{euro(pr.hi)}</span>
      </div>
    </div>
  );
}

// Deel van de stroom in je huis die van de zon komt, als gestapelde balk.
export function SelfBar({ zon, huis }) {
  const fromSun = huis > 0 ? Math.max(0, Math.min(100, Math.round((Math.min(zon, huis) / huis) * 100))) : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span className="mute" style={{ fontSize: 12 }}>Je huis draait nu op</span>
        <span className="num" style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.04em" }}>
          <span style={{ color: "var(--sunf)" }}>{fromSun}%</span> <span className="mute" style={{ fontSize: 13, fontWeight: 500 }}>zon</span>
        </span>
      </div>
      <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "var(--chip)", gap: 2 }}>
        <div style={{ width: `${fromSun}%`, background: "var(--sunf)", transition: "width .8s" }} />
        <div style={{ flex: 1, background: "var(--grid)", opacity: 0.75 }} />
      </div>
      <div className="legend" style={{ fontSize: 11 }}>
        <span><i style={{ background: "var(--sunf)" }} />zon</span>
        <span><i style={{ background: "var(--grid)", opacity: 0.75 }} />net {100 - fromSun}%</span>
      </div>
    </div>
  );
}

// Herkomst van een getal: gemeten | berekend | geschat | demo | ontbreekt.
export const Q_NL = { gemeten: "gemeten", afgeleid: "afgeleid", berekend: "berekend", geschat: "geschat", demo: "voorbeeld", ontbreekt: "ontbreekt" };
export const Q_UITLEG = {
  gemeten: "Rechtstreeks van een meter (P1, Envoy, Enphase, laadpaal, meetstekker).",
  berekend: "Uitgerekend uit gemeten getallen, bijvoorbeeld woning = zon + net − auto.",
  afgeleid: "Geleerd uit de sprong in je woningverbruik als een apparaat aan gaat (gemiddelde van eerdere keren).",
  geschat: "Aanname of gemiddelde, omdat er (nog) geen meter is.",
  demo: "Voorbeeldwaarde tot de bron gekoppeld is.",
  ontbreekt: "De bron gaf niets door.",
};
export function Q({ q, title, style }) {
  const k = q?.q || q;
  if (!k) return null;
  return <span className={`q q-${k}`} title={title || q?.src} style={style}>{Q_NL[k] || k}</span>;
}
