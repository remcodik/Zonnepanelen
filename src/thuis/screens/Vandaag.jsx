// Sobere "Vandaag"-kaart: regen (echt, Buienradar), afval, agenda + reistijd.
import { nf } from "../format.js";

export function rainSummary(rain) {
  const pts = rain?.points || [];
  if (!pts.length) return null;
  const wet = pts.filter((p) => p.mm > 0.1);
  const max = Math.max(0, ...pts.map((p) => p.mm));
  if (!wet.length) return { text: `Droog tot ${pts[pts.length - 1].t}`, max, pts };
  if (pts[0].mm > 0.1) {
    const dry = pts.find((p) => p.mm <= 0.1);
    return { text: dry ? `Regen, droog vanaf ${dry.t}` : "Regen, de komende 2 uur", max, pts, wet: true };
  }
  return { text: `Regen vanaf ${wet[0].t}`, max, pts, wet: true };
}

function leaveAt(start, min) {
  const m = /^(\d{1,2}):(\d{2})/.exec(start?.includes("T") ? start.split("T")[1] : start || "");
  if (!m || min == null) return null;
  const t = Number(m[1]) * 60 + Number(m[2]) - min - 5;
  return `${String(Math.floor(((t + 1440) % 1440) / 60)).padStart(2, "0")}:${String(((t % 60) + 60) % 60).padStart(2, "0")}`;
}

const afvalText = (a) => (a.days === 0 ? `Vandaag ${a.what}` : a.days === 1 ? `Morgen ${a.what} aan de weg` : a.days != null ? `${a.what} over ${a.days} dagen` : a.what);

function Row({ k, v, demo, children }) {
  return (
    <div className="row" style={{ padding: "11px 0" }}>
      <span className="mute" style={{ fontSize: 13, width: 64, flex: "none" }}>{k}</span>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 500, minWidth: 0 }}>
        {v}
        {demo && <span className="mute" style={{ fontSize: 11, fontWeight: 400 }}> · voorbeeld</span>}
      </span>
      {children}
    </div>
  );
}

export default function Vandaag({ d }) {
  const r = rainSummary(d.rain);
  const { agenda, reistijd, afval } = d.daily;
  const leave = leaveAt(agenda.start, reistijd.min);
  return (
    <div className="card" style={{ padding: "6px 20px" }}>
      <Row k="Regen" v={r ? r.text : d.rain?.place === null ? "Woonplaats invullen" : "–"}>
        {r && (
          <span style={{ display: "flex", gap: 1, alignItems: "flex-end", height: 18, width: 72 }} aria-hidden="true">
            {r.pts.map((p, i) => (
              <span key={i} style={{ flex: 1, borderRadius: 1, background: p.mm > 0.1 ? "var(--grid)" : "var(--chip)", height: Math.max(2, Math.min(18, 3 + p.mm * 4)) }} />
            ))}
          </span>
        )}
      </Row>
      <Row k="Afval" v={afvalText(afval)} demo={!afval.live} />
      <Row k="Agenda" v={`${agenda.start?.includes("T") ? agenda.start.split("T")[1].slice(0, 5) : agenda.start} ${agenda.title}`} demo={!agenda.live} />
      <Row k="Reistijd" v={`${nf(reistijd.min)} min naar werk${leave ? ` · vertrek ${leave}` : ""}`} demo={!reistijd.live} />
    </div>
  );
}
