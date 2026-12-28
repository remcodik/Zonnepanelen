// Deurbel op Huis › Rond het huis: laatst aangebeld, de keren van de afgelopen week, en gong en bewegingsdetectie.
import { useEffect, useState } from "react";
import { getJson, haService } from "../api.js";
import { DEVICES } from "../../../api/_lib/thuis-config.js";
import { Icon, P } from "../icons.jsx";
import { sinds } from "../format.js";

const LAAG = 20; // % batterij

export default function Deurbel({ d }) {
  const b = d.doorbell;
  const [open, setOpen] = useState(false);
  const [keren, setKeren] = useState(null);
  const [fout, setFout] = useState(null);
  const [wacht, setWacht] = useState({}); // net geschakeld, tot HA het bevestigt

  useEffect(() => {
    if (!open || d.weg) return;
    let weg = false;
    getJson("/api/thuis/deurbel").then((r) => { if (!weg) { setKeren(r.keren); setFout(null); } }).catch((e) => !weg && setFout(e.message));
    return () => { weg = true; };
  }, [open, b.aangebeld, d.weg]);

  const zet = async (wat, naam) => {
    if (d.weg) return d.say("De Pi is niet bereikbaar. Er is niets geschakeld.");
    const aan = !b[wat];
    setWacht((w) => ({ ...w, [wat]: aan }));
    try {
      await haService("switch", aan ? "turn_on" : "turn_off", DEVICES.deurbel[wat]);
      d.say(`${naam} ${aan ? "aan" : "uit"}`);
      await d.loadHa();
    } catch (e) {
      d.say(`${naam}: ${e.message}`);
    }
    setWacht((w) => ({ ...w, [wat]: undefined }));
  };
  const schakelaar = (wat, naam) => {
    if (b[wat] == null) return null;
    const bezig = wacht[wat] !== undefined;
    return (
      <div className="deurbel-rij">
        <span>{naam}</span>
        <button className="switch sm" aria-label={naam} aria-pressed={bezig ? wacht[wat] : b[wat]} disabled={bezig} onClick={() => zet(wat, naam)}><span /></button>
      </div>
    );
  };

  const sub = [
    b.beweging && `Beweging ${sinds(b.beweging)}`,
    b.batterij != null && (b.batterij <= LAAG ? `batterij bijna leeg: ${b.batterij}%` : `batterij ${b.batterij}%`),
  ].filter(Boolean).join(" · ");

  return (
    <div className="card deurbel">
      <div className="afv-next">
        <span className="afv-big" style={{ background: "var(--grid)" }}><Icon d={P.bel} size={26} /></span>
        <div className="deurbel-kop">
          <span className="mute">Deurbel</span>
          <b>{b.aangebeld ? `Aangebeld ${sinds(b.aangebeld)}` : "Nog niet aangebeld"}</b>
          {sub && <span className="mute">{sub}</span>}
        </div>
      </div>
      {b.stuk && !d.stil && <p className="note">Home Assistant krijgt nu niets door van de deurbel. Kijk daar bij Ring.</p>}
      {open && (
        <>
          <div>
            {schakelaar("gong", "Gong in huis")}
            {schakelaar("detectie", "Bewegingsdetectie")}
          </div>
          <div className="deurbel-keren">
            <span className="mute">Aangebeld, afgelopen 7 dagen</span>
            {fout ? <span>{fout}</span> : d.weg ? <span>Niet op te halen: de Pi is niet bereikbaar</span> : !keren ? <span>Even kijken…</span> : !keren.length ? <span>Niemand</span>
              : keren.slice(0, 20).map((t) => <span key={t} className="num">{sinds(t)}</span>)}
          </div>
        </>
      )}
      <button className="act-link" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Minder ▴" : "Meer ▾"}</button>
    </div>
  );
}
