// Deurbel op Huis › Rond het huis: laatst aangebeld, per dag wat er de afgelopen week was, en gong en bewegingsdetectie.
import { useEffect, useState } from "react";
import { getJson, haService } from "../api.js";
import { DEVICES } from "../../../api/_lib/thuis-config.js";
import { Icon, P } from "../icons.jsx";
import { sinds, time, nlDate, addDays } from "../format.js";
import { perDag } from "../deurbel.js";

const LAAG = 20; // % batterij
const MAX = 6; // zoveel bewegingen per dag meteen in beeld

const dagNaam = (dag) => (dag === nlDate() ? "Vandaag" : dag === addDays(nlDate(), -1) ? "Gisteren"
  : new Date(`${dag}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).replace(/^./, (c) => c.toUpperCase()));

function Dag({ x }) {
  const [alles, setAlles] = useState(false);
  const meer = x.beweging.length - MAX;
  return (
    <section className="deurbel-dag">
      <h4>{dagNaam(x.dag)}</h4>
      {x.bel.length > 0 && <p className="bel"><span><Icon d={P.bel} size={16} sw={2} />Aangebeld</span><b className="num">{x.bel.map(time).join(" · ")}</b></p>}
      {x.beweging.length > 0 && (
        <p><span><i />Beweging</span>
          <span className="num">{(alles ? x.beweging : x.beweging.slice(0, MAX)).map(time).join(" · ")}
            {meer > 0 && <button className="act-link" onClick={() => setAlles(!alles)}>{alles ? "minder" : `nog ${meer}`}</button>}</span></p>
      )}
      {!x.bel.length && !x.beweging.length && <p className="mute">Niets</p>}
    </section>
  );
}

export default function Deurbel({ d }) {
  const b = d.doorbell;
  const [open, setOpen] = useState(false);
  const [hist, setHist] = useState(null);
  const [fout, setFout] = useState(null);
  const [wacht, setWacht] = useState({}); // net geschakeld, tot HA het bevestigt

  useEffect(() => {
    if (!open || d.weg) return;
    let weg = false;
    getJson("/api/thuis/deurbel").then((r) => { if (!weg) { setHist(r); setFout(null); } }).catch((e) => !weg && setFout(e.message));
    return () => { weg = true; };
  }, [open, b.aangebeld, b.beweging, d.weg]);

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

  const dagen = hist ? perDag(hist) : [];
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
          <div className="deurbel-hist">
            {fout ? <span>{fout}</span> : d.weg ? <span>Niet op te halen: de Pi is niet bereikbaar</span> : !hist ? <span>Even kijken…</span>
              : dagen.length ? dagen.map((x) => <Dag key={x.dag} x={x} />) : <span>Nog niets gemeten</span>}
            {!fout && !d.weg && dagen.length > 0 && dagen.length < 7 && <span className="mute">Gemeten sinds {new Date(`${dagen.at(-1).dag}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" })}.</span>}
          </div>
          <div>
            {schakelaar("gong", "Gong in huis")}
            {schakelaar("detectie", "Bewegingsdetectie")}
          </div>
        </>
      )}
      <button className="act-link" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Minder ▴" : "Afgelopen week en instellingen ▾"}</button>
    </div>
  );
}
