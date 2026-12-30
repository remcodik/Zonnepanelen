// Taken (iPhone-herinneringen): de lijst met afvinken en per taak een schakelaar "Dag". Gebruikt op Dag
// (alleen de taken die daar horen) en bij de agenda (alles).
import { useState } from "react";
import { useHerinneringen, wanneer } from "../herinneringen.js";

const nuNodig = (x, now) => wanneer(x.due, now).rang <= 1;

function Taak({ h, x, now }) {
  const af = Boolean(h.klaar[x.uid]), w = wanneer(x.due, now), dag = h.opDag(x);
  return (
    <li>
      <button className="tk-taak" role="checkbox" aria-checked={af} onClick={() => h.zet(x, !af)}>
        <i aria-hidden="true">{af ? "✓" : ""}</i>
        <span><b>{x.titel}</b>{w.tekst && <small><em className={w.rang === 0 && !af ? "laat" : ""}>{w.tekst}</em></small>}</span>
      </button>
      {!af && <button className="tk-dag" aria-pressed={dag} aria-label={`${x.titel}: ${dag ? "staat op Dag, haal weg" : "zet op Dag"}`} onClick={() => h.zetDag(x, !dag)}>Dag</button>}
      {x.notitie && !af && <details><summary aria-label={`Uitleg bij ${x.titel}`}>Uitleg</summary><p>{x.notitie}</p></details>}
    </li>
  );
}

// Eerst wat nu moet (te laat of vandaag), dan wat straks kan. De notitie bij een taak zit achter "Uitleg".
export function TaakLijst({ h, taken, now }) {
  const groepen = [["Nu doen", taken.filter((x) => nuNodig(x, now))], ["Straks", taken.filter((x) => !nuNodig(x, now))]].filter(([, l]) => l.length);
  return (
    <div className="tk">
      {groepen.map(([naam, l]) => (
        <section key={naam} aria-label={naam}><h4>{naam}</h4><ul>{l.map((x) => <Taak key={x.uid} h={h} x={x} now={now} />)}</ul></section>
      ))}
    </div>
  );
}

export default function Taken({ d, go }) {
  const [now] = useState(Date.now);
  const h = useHerinneringen(d, true);
  if (!h.er) return (
    <section className="hz-sec">
      <div className="hz-sh"><h2>Taken</h2><button className="act-link" onClick={() => go("instellingen", "herinneringen")}>Koppelen ›</button></div>
      <p className="note">Je herinneringen van de iPhone zijn nog niet gekoppeld.</p>
    </section>
  );
  const n = h.openstaand.length, nu = h.openstaand.filter((x) => nuNodig(x, now)).length;
  return (
    <section className="hz-sec" aria-label="Taken">
      <div className="hz-sh"><h2>Taken</h2><span className="mute">{h.fout && !h.geladen ? "Niet geladen" : n ? [nu && `${nu} nu`, n > nu && `${n - nu} straks`].filter(Boolean).join(", ") : "Alles gedaan"}</span></div>
      {h.fout && <p className="note">{h.fout}</p>}
      <TaakLijst h={h} taken={h.alles} now={now} />
      <details className="va-uitleg"><summary>Hoe werkt dit?</summary><p className="note">"Nu doen" is te laat of vandaag, de rest is "Straks". Een notitie bij de herinnering op je iPhone verschijnt hier als uitleg bij die taak. Taken zonder datum staan vanzelf op Dag, taken met een datum vanaf een week van tevoren. Met de knop "Dag" zet je een taak er zelf op of haal je hem weg. Boodschappen zijn een aparte lijst; op Dag staat alleen het karretje met het aantal.</p></details>
    </section>
  );
}
