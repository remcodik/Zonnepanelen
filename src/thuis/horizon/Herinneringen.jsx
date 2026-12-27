// Eén regel op Dag met de taken die daar horen. Tik = die lijst klapt uit over het scherm, want Dag scrolt niet.
// Niets voor Dag of nog niet gekoppeld: geen regel. Alle taken staan op Huis.
import { useEffect, useRef, useState } from "react";
import { useHerinneringen, wanneer } from "../herinneringen.js";
import { TaakLijst } from "../screens/Taken.jsx";

export default function Herinneringen({ d, now, go }) {
  const [open, setOpen] = useState(false);
  const h = useHerinneringen(d, open);
  const [bij, setBij] = useState([]); // wat er stond bij het openklappen: weghalen van Dag laat de regel nog even staan
  const el = useRef();
  useEffect(() => {
    if (!open) return;
    const buiten = (e) => !el.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", buiten); document.removeEventListener("keydown", esc); };
  }, [open]);

  const dag = h.openstaand.filter(h.opDag), n = dag.length;
  if (!h.er || (!open && !n && !(h.fout && !h.geladen))) return null;
  const lijst = h.alles.filter((x) => bij.includes(x.uid) || h.opDag(x)), rest = h.openstaand.filter((x) => !lijst.includes(x)).length;
  const eerste = dag[0], w = eerste && wanneer(eerste.due, now);
  return (
    <div className="hz-her" ref={el}>
      {open && (
        <div className="dag-meer her-paneel" role="dialog" aria-label="Taken op Dag">
          <TaakLijst h={h} taken={lijst} now={now} />
          {h.fout && <p>{h.fout}</p>}
          {!h.fout && !n && <p>Niets meer voor Dag.</p>}
          {rest > 0 && <button className="her-rest" onClick={() => go("huis", "taken")}>Nog {rest} {rest === 1 ? "andere taak" : "andere taken"} op Huis ›</button>}
        </div>
      )}
      <button className="her-regel" aria-expanded={open} onClick={() => { setBij(dag.map((x) => x.uid)); setOpen(!open); }}>
        <span>Taken{n > 0 && <sup>{n}</sup>}</span>
        <b>{eerste ? eerste.titel : h.fout ? "niet geladen" : "klaar voor vandaag"}</b>
        {w?.tekst && <em className={w.rang === 0 ? "laat" : ""}>{w.tekst}</em>}
        <i aria-hidden="true">{open ? "▾" : "▴"}</i>
      </button>
    </div>
  );
}
