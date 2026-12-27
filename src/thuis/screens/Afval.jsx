// Afvalkalender Lingewaard: welke bak morgen aan de weg, en wanneer de rest komt.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";

const dagTxt = (x) => (x.days === 0 ? "vandaag" : x.days === 1 ? "morgen" : new Date(`${x.date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));

export default function Afval({ d }) {
  const a = d.daily.afval;
  const [open, setOpen] = useState(false);
  const rest = (a.upcoming || []).filter((x) => x.date !== a.date);
  const kleur = a.soorten?.[0]?.color || "var(--good)";
  const urgent = a.days != null && a.days <= 1;
  const kop = a.days === 0 ? `Vandaag ${a.what}` : a.days === 1 ? `Morgen ${a.what}` : a.days != null ? `${a.what} ${a.when}` : a.what;
  const sub = a.live
    ? a.days === 1 ? `Vanavond ${a.soorten.map((x) => x.bak).join(" en ")} aan de straat` : a.days === 0 ? "Voor 7:30 aan de straat" : "Je krijgt de avond ervoor een melding"
    : `${d.live ? "" : "Voorbeeld · "}${a.reason || "afvalkalender nog niet geladen"}`;
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12, ...(urgent ? { borderColor: kleur } : null) }}>
      <div className="afv-next">
        <span className="afv-big" style={{ background: kleur }}><Icon d={P.afval} size={26} /></span>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span className="mute" style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".02em", textTransform: "uppercase" }}>Afval</span>
          <b style={{ fontSize: 19, fontWeight: 650, letterSpacing: "-.01em" }}>{kop}</b>
          <span className="mute" style={{ fontSize: 13 }}>{sub}</span>
        </div>
      </div>
      {open && rest.length > 0 && (
        <div className="afv-list">
          {rest.map((x) => (
            <div key={x.key}>
              <span className="afv-bin" style={{ background: x.color }} />
              <span>{x.label}</span>
              <span className="mute num">{dagTxt(x)}</span>
            </div>
          ))}
        </div>
      )}
      {rest.length > 0 && (
        <button className="act-link" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Minder ▴" : "Alle ophaaldagen ▾"}
        </button>
      )}
    </div>
  );
}
