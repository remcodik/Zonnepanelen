// Energiestroom: zon boven, huis midden, net links, auto rechts.
import { power, kwh } from "../format.js";
import { Q } from "../viz.jsx";

const cls = (w, dir) => (!w ? "flow off" : `flow ${dir}${Math.abs(w) > 3000 ? " fast" : ""}`);
const arc = (w, max) => `${Math.min(100, (Math.abs(w || 0) / max) * 100).toFixed(1)} 100`;

export default function Flow({ e, todayWh, autoLabel }) {
  const z = power(e.zon), h = power(e.huis), n = power(e.net), a = power(e.auto);
  return (
    <div style={{ position: "relative", width: 356, height: 378, margin: "0 auto", maxWidth: "100%" }}>
      <svg width="356" height="378" viewBox="0 0 356 378" style={{ position: "absolute", inset: 0 }} aria-hidden="true">
        <path d="M178 86 L178 122" stroke="var(--line)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path d="M86 254 L136 214" stroke="var(--line)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path d="M270 254 L220 214" stroke="var(--line)" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        <path className={cls(e.zon, "in")} d="M178 86 L178 122" style={{ stroke: "var(--sunf)" }} />
        <path className={cls(e.net, e.net > 0 ? "in" : "out")} d="M86 254 L136 214" style={{ stroke: "var(--grid)" }} />
        <path className={cls(e.auto, "out")} d="M270 254 L220 214" style={{ stroke: "var(--car)" }} />
        {[
          [178, 48, "var(--sunf)", arc(e.zon, 6480)],
          [58, 278, "var(--grid)", arc(e.net, 17250)],
          [298, 278, "var(--car)", arc(e.auto, 11040)],
        ].map(([cx, cy, col, da]) => (
          <g key={cx}>
            <circle cx={cx} cy={cy} r="37" style={{ fill: "var(--bg)", stroke: "var(--line)" }} />
            <circle cx={cx} cy={cy} r="37" pathLength="100" fill="none" style={{ stroke: col }} strokeWidth="3" strokeLinecap="round" strokeDasharray={da} transform={`rotate(-90 ${cx} ${cy})`} />
          </g>
        ))}
        <circle cx="178" cy="176" r="56" style={{ fill: "var(--bg)", stroke: "var(--line)" }} />
        <circle cx="178" cy="176" r="64" fill="none" style={{ stroke: "var(--line)" }} strokeDasharray="1 5" />
        <g transform="translate(166 36)" fill="none" style={{ stroke: "var(--sunf)" }} strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </g>
        <g transform="translate(46 266)" fill="none" style={{ stroke: "var(--grid)" }} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2 7 22M12 2l5 20M8.6 8h6.8M7.3 14h9.4M5 22h14" />
        </g>
        <g transform="translate(286 266)" fill="none" style={{ stroke: "var(--car)" }} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 16.5V13l2-5.2A2 2 0 0 1 7.9 6.5h8.2A2 2 0 0 1 18 7.8l2 5.2v3.5M3 16.5h18M6.5 16.5v2.5M17.5 16.5v2.5M7.5 12.5h.01M16.5 12.5h.01" />
        </g>
      </svg>
      <div style={{ position: "absolute", left: 226, top: 22, display: "flex", flexDirection: "column", gap: 1 }}>
        <span className="mute" style={{ fontSize: 12, fontWeight: 500 }}>Zon <Q q={e.q?.zon} /></span>
        <span className="num" style={{ fontSize: 22, fontWeight: 500 }}>
          {z.v}
          <span className="mute" style={{ fontSize: 13, marginLeft: 3 }}>{z.u}</span>
        </span>
      </div>
      <div style={{ position: "absolute", left: 20, top: 22, display: "flex", flexDirection: "column", gap: 1 }}>
        <span className="mute" style={{ fontSize: 12, fontWeight: 500 }}>Vandaag</span>
        <span className="num" style={{ fontSize: 15, fontWeight: 500 }}>{kwh(todayWh)} kWh</span>
      </div>
      <div style={{ position: "absolute", left: 122, top: 128, width: 112, height: 96, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z" />
        </svg>
        <span className="num" style={{ fontSize: 30, fontWeight: 500, lineHeight: 1.1, marginTop: 2 }}>{h.v}</span>
        <span className="mute" style={{ fontSize: 11, letterSpacing: ".04em" }}>{h.u} · WONING</span>
        <Q q={e.q?.huis} style={{ marginTop: 3 }} />
      </div>
      <div style={{ position: "absolute", left: 8, top: 322, width: 100, textAlign: "center", display: "flex", flexDirection: "column", gap: 1 }}>
        <span className="mute" style={{ fontSize: 12, fontWeight: 500 }}>{e.net > 0 ? "Net · import" : "Net · export"}</span>
        <span className="num" style={{ fontSize: 18, fontWeight: 500 }}>
          {n.v}
          <span className="mute" style={{ fontSize: 12, marginLeft: 3 }}>{n.u}</span>
        </span>
        <span><Q q={e.q?.net} /></span>
      </div>
      <div style={{ position: "absolute", left: 248, top: 322, width: 100, textAlign: "center", display: "flex", flexDirection: "column", gap: 1 }}>
        <span className="mute" style={{ fontSize: 12, fontWeight: 500 }}>{autoLabel}</span>
        <span className="num" style={{ fontSize: 18, fontWeight: 500 }}>
          {a.v}
          <span className="mute" style={{ fontSize: 12, marginLeft: 3 }}>{a.u}</span>
        </span>
        <span><Q q={e.q?.auto} /></span>
      </div>
    </div>
  );
}
