// Huis: alle knoppen per apparaat, eigen knoppen, afval, wie er thuis is en onderaan ingeklapt de regels en wat nog niet werkt.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { nf } from "../format.js";
import Afval from "./Afval.jsx";
import Apparaten from "./Apparaten.jsx";
import Uitklap from "./Uitklap.jsx";
import { EigenKnoppen, IphoneUitleg, useAlles } from "./Acties.jsx";
import Taken from "./Taken.jsx";
import { ReceptenRij } from "./Recepten.jsx";
import { useRoomba } from "../roomba.js";

// Nog niet te bedienen vanuit de app, met wat ervoor nodig is.
function Later({ icon, naam, status, children }) {
  return (
    <div className="ap-later">
      <span className="ap-ic"><Icon d={icon} size={20} /></span>
      <span><b>{naam}</b><small>{status}</small><small>{children}</small></span>
    </div>
  );
}

export default function Huis({ d, ctx, auth, go, sub }) {
  const { all } = useAlles(d, ctx);
  useRoomba(d.live);
  const live = d.live;
  // person.* in HA: "home", "not_home", een zone-naam, of unknown/unavailable als de HA-app niets doorgeeft.
  const pr = d.devices.presence;
  const home = pr === "home";
  const onbekend = !pr || ["unknown", "unavailable"].includes(pr);
  const waar = home ? "Remco is thuis" : onbekend ? "Onbekend of je thuis bent" : pr === "not_home" ? "Remco is weg" : `Remco is bij ${pr}`;
  const actief = d.rules.filter((r) => r.on && r.known).length;

  return (
    <>
      <Apparaten d={d} ctx={ctx} all={all} go={go} sub={sub} />
      <EigenKnoppen all={all} go={go} />
      <Afval d={d} />
      <Taken d={d} open={sub === "taken"} />
      <div className="hs-thuis">
        <i style={{ background: home ? "var(--good)" : onbekend ? "transparent" : "var(--bar)" }} className={onbekend ? "leeg" : ""} />
        <span>{waar}{live ? "" : <small> · voorbeeld</small>}</span>
        {live && onbekend && <button className="act-link" onClick={() => go("instellingen", "koppelen")}>Aansluiten ›</button>}
      </div>
      {live && onbekend && <p className="note">De HA-app op je iPhone geeft geen locatie door. Log in de HA-app in op de Pi en zet Locatie op Altijd.</p>}
      {d.doorbell && <Deurbel d={d} />}
      <ReceptenRij go={go} />

      <Uitklap titel="Slimme regels" sub={`${actief} ${actief === 1 ? "staat" : "staan"} aan${live ? "" : " · voorbeeld"}`} id="hs-regels" open={sub === "regels"}>
        {d.rules.map((r) => (
          <div key={r.id} className="row" style={{ opacity: r.known ? 1 : 0.5 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, flex: "none", background: r.c }} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{r.t}</span>
              <span className="mute" style={{ fontSize: 13, lineHeight: 1.35 }}>{r.s}{r.known ? "" : " · nog niet in Home Assistant"}</span>
            </div>
            <button className="switch sm" aria-label={r.t} aria-pressed={r.on && r.known} onClick={() => d.toggleRule(r)}>
              <span />
            </button>
          </div>
        ))}
      </Uitklap>
      <IphoneUitleg />
      <Uitklap titel="Nog niet gekoppeld" sub={`${d.doorbell ? "" : "Deurbel, "}slot, thermostaat en iPad`}>
        {!d.doorbell && <Later icon={P.info} naam="Deurbel" status="Wacht op de Ring in Home Assistant">Bij elke druk op de bel komt hier een foto, zonder abonnement, 30 dagen bewaard.</Later>}
        <Later icon={P.weg} naam="Bold-slot" status="Deur achter de garage">Straks alleen kijken: wie er wanneer binnenkwam en of de batterij nog goed is. Openen blijft bewust in de Bold-app.</Later>
        <Later icon={P.nefit} naam="Thermostaat" status="Oude Nefit zonder wifi">Pas te koppelen met een slimme thermostaat, bijvoorbeeld Nefit Easy of Tado.</Later>
        <Later icon={P.ipad} naam="iPad aan de muur" status={`Woonkamer · accu ${nf(d.devices.ipad)}%`}>Zet de wandstand aan bij Instellingen: dan keert hij vanzelf terug naar Dag. Een slimme stekker laadt hem alleen tussen 20 en 80%.</Later>
      </Uitklap>
      {auth?.required ? null : <p className="note" style={{ padding: "12px 0" }}>Inloggen staat nog uit. Zodra APP_PASSWORD in Vercel staat, vraagt de app om je wachtwoord en kan hij lampen en de auto bedienen.</p>}
    </>
  );
}

// Ring-deurbel zonder abonnement: Home Assistant maakt bij elke druk op de bel een
// foto (packages/deurbel.yaml). Bestandsnaam = tijdstip: 20261217-071502.jpg.
const fotoTijd = (f) => {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(f);
  if (!m) return f;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short" });
  return `${d} · ${m[4]}:${m[5]}`;
};
function Deurbel({ d }) {
  const [open, setOpen] = useState(null);
  const files = [...d.doorbell.files].reverse();
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 14, display: "grid", placeItems: "center", flex: "none", background: "var(--chip)", color: "var(--grid)", fontSize: 22 }}>🔔</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Deurbel</span>
          <span className="mute" style={{ fontSize: 13 }}>{files.length ? `Laatst aangebeld: ${fotoTijd(files[0])}` : "Nog niemand aangebeld"}</span>
        </div>
      </div>
      {open && (
        <button onClick={() => setOpen(null)} style={{ border: 0, padding: 0, background: "none", cursor: "zoom-out", display: "flex", flexDirection: "column", gap: 6 }}>
          <img src={`/api/thuis/deurbel?f=${encodeURIComponent(open)}`} alt={`Deurbel ${fotoTijd(open)}`} style={{ width: "100%", borderRadius: 16, background: "var(--chip)" }} />
          <span className="mute" style={{ fontSize: 12 }}>{fotoTijd(open)} · tik om te sluiten</span>
        </button>
      )}
      {files.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>
          {files.slice(0, 9).map((f) => (
            <button key={f} onClick={() => setOpen(f)} style={{ border: 0, padding: 0, background: "none", cursor: "zoom-in", display: "flex", flexDirection: "column", gap: 3 }}>
              <img loading="lazy" src={`/api/thuis/deurbel?f=${encodeURIComponent(f)}`} alt="" style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 10, background: "var(--chip)", outline: f === open ? "2px solid var(--grid)" : "none" }} />
              <span className="mute num" style={{ fontSize: 10, textAlign: "left" }}>{fotoTijd(f)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
