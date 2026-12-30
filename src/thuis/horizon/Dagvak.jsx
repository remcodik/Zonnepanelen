// Het vlak op Dag met de eerste afspraken en de eerste taak. Het staat er altijd, ook als er niets is:
// een tik opent "Agenda en taken" (#nu/agenda). Staat er iets op de boodschappenlijst, dan staat het karretje
// met het aantal ernaast; een tik daarop opent die lijst.
import { useState } from "react";
import { opDag, wanneer } from "../agenda.js";
import { useHerinneringen } from "../herinneringen.js";
import { aantalOpLijst } from "../boodschappen.js";
import { Icon, P } from "../icons.jsx";
import Sein from "./Sein.jsx";
import Herinneringen from "./Herinneringen.jsx";

// Wat er staat als er geen afspraken zijn. `taak` = er staat al een taak onder.
function leeg(a, h, taak) {
  if (!a) return "Agenda en taken";
  if (a.error) return "Agenda niet bereikbaar";
  if (a.none) return "Agenda nog koppelen";
  if (taak || !h.geladen) return "Geen afspraken";
  const n = h.openstaand.length;
  return n ? `Geen afspraken, ${n} ${n === 1 ? "taak" : "taken"} voor later` : "Geen afspraken of taken";
}

export default function Dagvak({ d, now, go }) {
  const [open, setOpen] = useState(false);
  const h = useHerinneringen(d, open);
  const a = d.agenda, afspraken = a?.items ? opDag(a.items, now, 2) : [];
  const n = aantalOpLijst(d);
  return (
    <div className="hz-dagvak">
      <div className="hz-agrij">
      <button className="hz-agenda" onClick={() => go("nu", "agenda")} aria-label="Agenda en taken, tik voor alles">
        {afspraken.map((x) => <span key={`${x.start}${x.title}`}><i>{wanneer(x, now)}</i><b>{x.title}</b></span>)}
        {!afspraken.length && <span className="leeg"><b>{leeg(a, h, h.openstaand.some(h.opDag))}</b></span>}
        {(a?.stale || a?.warning) && <small>Agenda niet bijgewerkt</small>}
      </button>
      {n > 0 && <button className="hz-bs" onClick={() => go("huis", "boodschappen")} aria-label={`Boodschappenlijst, ${n} op je lijst`}><Icon d={P.kar} size={22} /><b>{n}</b></button>}
      </div>
      <Sein d={d} now={now} go={go} />
      <Herinneringen h={h} open={open} setOpen={setOpen} now={now} go={go} />
    </div>
  );
}
