// Instellingen > Herinneringen: de lijst van de iPhone eenmalig koppelen, en wat wel en niet kan.
import { TAKEN } from "../../../api/_lib/thuis-config.js";
import { Steps } from "./Wekker.jsx";

const MAAK = "https://my.home-assistant.io/redirect/config_flow_start/?domain=local_todo";
const STAPPEN = [
  ["Maak een takenlijst in Home Assistant", "Tik op de knop hieronder en noem de lijst precies Herinneringen."],
  ["Open de Home Assistant-app op je iPhone", "Instellingen > Companion-app > Reminders Sync > voeg een lijst toe. Geef volledige toegang tot Herinneringen."],
  ["Kies je lijst", "Bij Apple Herinneringen de lijst die je wilt delen, bij Home Assistant de takenlijst Herinneringen. Richting: twee kanten op (Two-way). Andere lijsten blijven privé."],
  ["Zet verversen aan", "Op dezelfde plek: Ask iOS to sync every 15 minuten en Check Home Assistant every 1 minuut. Ververs op achtergrond moet aan staan voor de Home Assistant-app."],
];

export default function HerinneringenUitleg({ d }) {
  const st = d.states?.[TAKEN];
  const n = Number(st?.state) || 0;
  return (
    <>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 className="h2b">{st ? "Gekoppeld" : "Nog niet gekoppeld"}</h2>
        <p className="note">{st ? (n ? `${n === 1 ? "Er staat 1 herinnering" : `Er staan ${n} herinneringen`} open. Op Dag staan de taken zonder datum, en die met een datum vanaf een week van tevoren. Alles staat bij "Agenda en taken" (tik op de agenda op Dag); daar kies je per taak of hij op Dag hoort.` : "Er staat niets open. Zodra je iets toevoegt, komt de regel op Dag terug.") : "Na deze stappen staat je lijst vanzelf op Dag."}</p>
      </div>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <h2 className="h2b">Eenmalig instellen</h2>
        <Steps steps={STAPPEN} />
        <a className="pill" href={MAAK} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>Maak takenlijst in Home Assistant</a>
      </div>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 className="h2b">Goed om te weten</h2>
        <p className="note">Een nieuwe herinnering komt binnen zodra de Home Assistant-app open is. Staat die dicht, dan bepaalt iOS wanneer hij ververst. Dat kan even duren.</p>
        <p className="note">Afvinken in deze app komt op dezelfde manier terug op je iPhone. Prioriteit, labels, subtaken en herhaling gaan niet mee.</p>
      </div>
    </>
  );
}
