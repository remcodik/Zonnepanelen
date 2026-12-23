import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { nf } from "../format.js";
import Afval from "./Afval.jsx";
import { useRoomba } from "../roomba.js";

const chip = (c) => ({ flex: "none", fontSize: 11, fontWeight: 600, padding: "3px 8px", borderRadius: 8, whiteSpace: "nowrap", color: c, background: `color-mix(in srgb,${c} 14%,transparent)` });

const ROOMBA = { docked: "Gedockt", cleaning: "Zuigt", returning: "Terug naar dock", idle: "Staat stil", paused: "Gepauzeerd", error: "Storing" };
const VAAT = { ready: "Klaar voor gebruik", run: "Draait", stop: "Gestopt", pause: "Gepauzeerd", end: "Klaar", finished: "Klaar", inactive: "Uit", delayedstart: "Start later", actionrequired: "Actie nodig", error: "Storing" };
// Home Connect geeft soms "BSH.Common.EnumType.OperationState.Run": neem het laatste stuk.
const vaatTxt = (v) => { const k = String(v || "").split(".").pop().toLowerCase(); return VAAT[k] || v; };

function Device({ name, icon, col, status, action, onAct, active, tag, tagColor, note }) {
  return (
    <div className="card" style={{ borderRadius: 24, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 14, display: "grid", placeItems: "center", flex: "none", background: "var(--chip)", color: col }}>
          <Icon d={icon} size={22} sw={1.7} />
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>{name}</span>
          <span className="mute" style={{ fontSize: 13 }}>{status}</span>
        </div>
        {action && (
          <button className="act-link" style={{ fontSize: 13, fontWeight: 600, color: active ? "var(--good)" : "var(--mute)" }} onClick={onAct}>
            {action}
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
        <span style={chip(tagColor)}>{tag}</span>
        <span className="mute" style={{ fontSize: 12, lineHeight: 1.4 }}>{note}</span>
      </div>
    </div>
  );
}

export default function Huis({ d, auth, go }) {
  const dv = d.devices;
  const car = d.car;
  const live = d.live;
  const rw = useRoomba(live);
  // person.* in HA: "home", "not_home", een zone-naam, of unknown/unavailable als de HA-app niets doorgeeft.
  const pr = dv.presence;
  const home = pr === "home";
  const onbekend = !pr || ["unknown", "unavailable"].includes(pr);
  const waar = home ? "Remco is thuis" : onbekend ? "Onbekend of je thuis bent" : pr === "not_home" ? "Remco is weg" : `Remco is bij ${pr}`;
  const uitleg = !live ? "Voorbeeld · via de HA-app op je iPhone"
    : onbekend ? "De HA-app op je iPhone geeft geen locatie door. Log in de HA-app in op de Pi en zet Locatie op Altijd; koppel je persoon in Huis > Aansluiten."
    : "Via de HA-app op je iPhone";

  const roombaBusy = live && dv.roomba === "cleaning";
  const tvOn = live && dv.tv === "on";

  return (
    <>
      <div className="card" style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 48, height: 48, borderRadius: 24, background: home ? "var(--good)" : onbekend ? "transparent" : "var(--bar)", border: onbekend ? "1.5px dashed var(--mute)" : "none", display: "grid", placeItems: "center", color: "#fff", fontWeight: 600, fontSize: 18, flex: "none" }}>R</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 17, fontWeight: 600 }}>{waar}</span>
          <span className="mute" style={{ fontSize: 13 }}>{uitleg}</span>
          {live && onbekend && <button className="act-link" style={{ alignSelf: "flex-start", marginTop: 4 }} onClick={() => go("instellingen", "koppelen")}>Aansluiten ›</button>}
        </div>
      </div>

      <Afval d={d} />

      <Deurbel d={d} />

      <Device
        name="Skoda" icon={P.laden} col="var(--car)"
        status={`${nf(car.soc)}% · ~${nf(car.range)} km${car.plugged ? " · aan de laadpaal" : ""}${car.unlocked ? " · niet op slot" : ""}`}
        action={car.climate ? "Warmt op · Auto ›" : "Auto ›"} active={car.climate} onAct={() => go("laden")}
        tag="Cloud" tagColor="var(--grid)"
        note="Officiële Škoda-integratie: accu, bereik, slot/deuren/ramen, locatie; voorverwarmen, laden en laadlimiet. Op slot doen kan niet op afstand."
      />
      <Device
        name="Roomba" icon={P.roomba} col="var(--good)"
        status={live ? ROOMBA[dv.roomba] || dv.roomba : roombaBusy ? "Zuigt woonkamer" : "Gedockt · accu 100%"}
        action="Bedienen ›" active={roombaBusy} onAct={() => go("acties", "huis")}
        tag="Lokaal" tagColor="var(--good)" note={`${rw.n} van ${rw.max} keer deze week${rw.today ? ", vandaag al geweest" : ""}. "Ik ga weg" slaat hem over zodra hij ${rw.max} keer is geweest. Zelf starten kan altijd.`}
      />
      <Device
        name="Samsung TV" icon={P.tv} col="var(--ink)"
        status={tvOn ? "Aan" : "Uit"} action="Bedienen ›" active={tvOn} onAct={() => go("acties", "huis")}
        tag="Lokaal" tagColor="var(--good)" note="Aan/uit, volume en bron. Filmavond zet meteen de Hue-lampen op de scène Film."
      />
      <Device
        name="Vaatwasser" icon={P.vaat} col="var(--gas)" status={live ? vaatTxt(dv.vaat) : "Klaar voor gebruik · voorbeeld"}
        action="Starten ›" onAct={() => go("acties", "vaat")}
        tag="Cloud" tagColor="var(--grid)" note="Siemens via Home Connect. Starten nu, op zon of in het goedkoopste uur: tik op Starten."
      />
      <Device
        name="Bold-slot" icon={P.weg} col="var(--mute)" status="Deur achter de garage · nog niet gekoppeld"
        tag="Na de Pi" tagColor="var(--sun)" note="Straks alleen kijken: wie er wanneer binnenkwam en of de batterij nog goed is. Openen blijft bewust in de Bold-app."
      />
      <Device
        name="iPad wandscherm" icon={P.ipad} col="var(--ink)" status={`Woonkamer · accu ${nf(dv.ipad)}%`}
        tag="Lokaal" tagColor="var(--good)" note="Open deze app op de iPad en zet rechtsboven de wandstand aan: dan keert hij vanzelf terug naar Dag. Een slimme stekker laadt hem alleen tussen 20 en 80%."
      />
      <Device
        name="Thermostaat" icon={P.nefit} col="var(--mute)" status="Oude Nefit · niet gekoppeld"
        tag="Niet mogelijk" tagColor="var(--bad)" note="Je Nefit heeft geen wifi. Met een slimme thermostaat (bijv. Nefit Easy of Tado) kan HA de vloerverwarming wel sturen."
      />

      <div className="card" style={{ padding: "8px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 0 6px" }}>
          <h2 className="h2">Slimme regels</h2>
          <span className="mute" style={{ fontSize: 12 }}>{d.rules.filter((r) => r.on).length} actief{live ? "" : " · voorbeeld"}</span>
        </div>
        {d.rules.map((r) => (
          <div key={r.id} className="row" style={{ opacity: r.known ? 1 : 0.5 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, flex: "none", background: r.c }} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{r.t}</span>
              <span className="mute" style={{ fontSize: 12, lineHeight: 1.35 }}>{r.s}</span>
            </div>
            <button className="switch sm" aria-label={r.t} aria-pressed={r.on} onClick={() => d.toggleRule(r)}>
              <span />
            </button>
          </div>
        ))}
      </div>
      <button className="card" onClick={() => go("instellingen")} style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer", textAlign: "left", font: "inherit", color: "inherit", border: 0 }}>
        <span style={{ width: 40, height: 40, borderRadius: 12, flex: "none", display: "grid", placeItems: "center", background: "var(--chip)", fontSize: 18 }}>⚙</span>
        <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}>
          <b style={{ fontSize: 15, fontWeight: 600 }}>Instellingen</b>
          <span className="mute" style={{ fontSize: 13 }}>Tarieven · adres · werkweek en wekker · aansluiten</span>
        </span>
        <span className="mute" style={{ fontSize: 20 }}>›</span>
      </button>
      {auth?.required ? null : (
        <span className="mute" style={{ fontSize: 11, textAlign: "center", padding: "0 16px 8px", lineHeight: 1.5 }}>Inloggen staat nog uit. Zodra APP_PASSWORD in Vercel staat, vraagt de app om je wachtwoord en kan hij lampen en de auto bedienen.</span>
      )}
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
  const files = d.doorbell ? [...d.doorbell.files].reverse() : [];
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ width: 44, height: 44, borderRadius: 14, display: "grid", placeItems: "center", flex: "none", background: "var(--chip)", color: "var(--grid)", fontSize: 22 }}>🔔</div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Deurbel</span>
          <span className="mute" style={{ fontSize: 13 }}>{d.doorbell ? (files.length ? `Laatst aangebeld: ${fotoTijd(files[0])}` : "Nog niemand aangebeld") : "Nog niet gekoppeld"}</span>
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
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
        <span style={chip("var(--grid)")}>Zonder abonnement</span>
        <span className="mute" style={{ fontSize: 12, lineHeight: 1.4 }}>Bij elke druk op de bel maakt Home Assistant een foto uit het livebeeld en bewaart die 30 dagen. Werkt zodra Home Assistant op de Pi draait en de Ring gekoppeld is.</span>
      </div>
    </div>
  );
}
