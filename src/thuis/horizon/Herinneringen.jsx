// Eén regel op Dag met de eerste taak die daar hoort. Het rondje vinkt hem meteen af; nog een tik zet hem terug.
// Tik op de tekst = de hele lijst klapt uit over het scherm, want Dag scrolt niet.
// Niets voor Dag of nog niet gekoppeld: geen regel. Alle taken staan bij de agenda (#nu/agenda).
import { useEffect, useRef, useState } from "react";
import { useHerinneringen, wanneer } from "../herinneringen.js";
import { TaakLijst } from "../screens/Taken.jsx";

const TERUG = 5000; // zo lang blijft een afgevinkte taak staan om hem terug te zetten

export default function Herinneringen({ d, now, go }) {
  const [open, setOpen] = useState(false);
  const h = useHerinneringen(d, open);
  const [bij, setBij] = useState([]); // wat er stond bij het openklappen: weghalen van Dag laat de regel nog even staan
  const [net, setNet] = useState(null); // net afgevinkt op de regel zelf
  const el = useRef();
  useEffect(() => {
    if (!net) return;
    const x = setTimeout(() => setNet(null), TERUG);
    return () => clearTimeout(x);
  }, [net]);
  useEffect(() => {
    if (!open) return;
    const buiten = (e) => !el.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", buiten); document.removeEventListener("keydown", esc); };
  }, [open]);

  const dag = h.openstaand.filter(h.opDag), n = dag.length;
  if (!h.er || (!open && !n && !net && !(h.fout && !h.geladen))) return null;
  const lijst = h.alles.filter((x) => bij.includes(x.uid) || h.opDag(x)), rest = h.openstaand.filter((x) => !lijst.includes(x)).length;
  const eerste = net || dag[0], w = eerste && wanneer(eerste.due, now);
  const vink = () => {
    if (net) { h.zet(net, false); setNet(null); return; }
    setNet(eerste);
    h.zet(eerste, true).then((ok) => { if (!ok) setNet(null); });
  };
  const klapUit = () => { setNet(null); setBij(dag.map((x) => x.uid)); setOpen(!open); };
  return (
    <div className="hz-her" ref={el}>
      {open && (
        <div className="dag-meer her-paneel" role="dialog" aria-label="Taken op Dag">
          <TaakLijst h={h} taken={lijst} now={now} />
          {h.fout && <p>{h.fout}</p>}
          {!h.fout && !n && <p>Niets meer voor Dag.</p>}
          <button className="her-rest" onClick={() => go("nu", "agenda")}>{rest > 0 ? `Nog ${rest} ${rest === 1 ? "andere taak" : "andere taken"}, alles bekijken ›` : "Agenda en alle taken ›"}</button>
        </div>
      )}
      <div className="her-rij">
        {eerste && !open && <button className="her-vink" role="checkbox" aria-checked={Boolean(net)} aria-label={`${eerste.titel} afvinken`} onClick={vink}><i aria-hidden="true">{net ? "✓" : ""}</i></button>}
        <button className="her-regel" aria-expanded={open} aria-label={`Taken, ${n} op Dag${eerste ? `, eerste: ${eerste.titel}` : ""}`} onClick={klapUit}>
          <b>{open ? "Taken" : eerste ? eerste.titel : h.fout ? "Taken niet geladen" : "Taken klaar voor vandaag"}</b>
          {!open && (net ? <em>klaar</em> : w?.tekst && <em className={w.rang <= 1 ? "laat" : ""}>{w.tekst}</em>)}
          <i aria-hidden="true">{!open && n > 1 && !net ? `+${n - 1} ` : ""}{open ? "▾" : "▴"}</i>
        </button>
      </div>
    </div>
  );
}
