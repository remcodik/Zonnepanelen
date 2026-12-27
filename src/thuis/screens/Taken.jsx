// Taken (iPhone-herinneringen): de lijst met afvinken en per taak een schakelaar "Dag". Gebruikt op Dag
// (alleen de taken die daar horen) en op Huis (alles).
import { useState } from "react";
import { useHerinneringen, wanneer } from "../herinneringen.js";
import Uitklap from "./Uitklap.jsx";

export function TaakLijst({ h, taken, now }) {
  return (
    <ul className="tk">
      {taken.map((x) => {
        const af = Boolean(h.klaar[x.uid]), w = wanneer(x.due, now), dag = h.opDag(x);
        return (
          <li key={x.uid}>
            <button className="tk-taak" role="checkbox" aria-checked={af} onClick={() => h.zet(x, !af)}>
              <i aria-hidden="true">{af ? "✓" : ""}</i>
              <span><b>{x.titel}</b>{(w.tekst || x.notitie) && <small>{w.tekst && <em className={w.rang === 0 && !af ? "laat" : ""}>{w.tekst}</em>}{w.tekst && x.notitie ? " · " : ""}{x.notitie}</small>}</span>
            </button>
            {!af && <button className="tk-dag" aria-pressed={dag} aria-label={`${x.titel}: ${dag ? "staat op Dag, haal weg" : "zet op Dag"}`} onClick={() => h.zetDag(x, !dag)}>Dag</button>}
          </li>
        );
      })}
    </ul>
  );
}

export default function Taken({ d, open }) {
  const [now] = useState(Date.now);
  const h = useHerinneringen(d, true);
  if (!h.er) return null;
  const n = h.openstaand.length, dag = h.openstaand.filter(h.opDag).length;
  return (
    <Uitklap titel="Taken" id="hs-taken" open={open} sub={h.fout && !h.geladen ? "Niet geladen" : n ? `${n} open, ${dag} op Dag` : "Alles gedaan"}>
      {h.fout && <p className="note">{h.fout}</p>}
      <TaakLijst h={h} taken={h.alles} now={now} />
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">Te laat, vandaag en morgen staan vanzelf op Dag, de rest alleen hier. Met de knop "Dag" zet je een taak er zelf op of haal je hem weg. Boodschappen zijn een aparte lijst en komen nooit op Dag.</p></details>
    </Uitklap>
  );
}
