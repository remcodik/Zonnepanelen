// Huis, per onderdeel: Knoppen, Apparaten (met Meten) en Rond het huis (afval, wie er thuis is, deurbel). Recepten is een
// eigen scherm; de rij met onderdelen staat in Horizon.jsx. Slimme regels en uitleg staan bij Instellingen.
import Afval from "./Afval.jsx";
import Apparaten from "./Apparaten.jsx";
import { BeurtRij } from "./Beurten.jsx";
import { StekkerRij } from "./Stekker.jsx";
import Deurbel from "./Deurbel.jsx";
import { EigenKnoppen, useAlles } from "./Acties.jsx";
import { useRoomba } from "../roomba.js";

export default function Huis({ d, ctx, auth, go, sub, deel }) {
  const { all } = useAlles(d, ctx);
  useRoomba(d.live);
  if (deel === "knoppen") return <EigenKnoppen all={all} go={go} />;
  if (deel === "apparaten") return <><Apparaten d={d} ctx={ctx} all={all} go={go} sub={sub} /><BeurtRij d={d} go={go} /><StekkerRij d={d} go={go} /></>;
  const live = d.live;
  // person.* in HA: "home", "not_home", een zone-naam, of unknown/unavailable als de HA-app niets doorgeeft.
  const pr = d.devices.presence;
  const home = pr === "home";
  const onbekend = !pr || ["unknown", "unavailable"].includes(pr);
  const waar = home ? "Remco is thuis" : onbekend ? "Onbekend of je thuis bent" : pr === "not_home" ? "Remco is weg" : `Remco is bij ${pr}`;

  return (
    <>
      <Afval d={d} />
      <div className="hs-thuis">
        <i style={{ background: home ? "var(--good)" : onbekend ? "transparent" : "var(--bar)" }} className={onbekend ? "leeg" : ""} />
        <span>{waar}{live ? "" : <small> · voorbeeld</small>}</span>
        {live && !d.stil && onbekend && <button className="act-link" onClick={() => go("instellingen", "koppelen")}>Aansluiten ›</button>}
      </div>
      {live && !d.stil && onbekend && <p className="note">De HA-app op je iPhone geeft geen locatie door. Log in de HA-app in op de Pi en zet Locatie op Altijd.</p>}
      {d.doorbell && <Deurbel d={d} />}
      {auth?.required ? null : <p className="note" style={{ padding: "12px 0" }}>Inloggen staat nog uit. Zodra APP_PASSWORD in Vercel staat, vraagt de app om je wachtwoord en kan hij lampen en de auto bedienen.</p>}
    </>
  );
}
