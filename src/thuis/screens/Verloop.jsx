// Verloop van één doel: per dag een stip, het gemiddelde als dikke lijn, met je doel en het gemiddelde van één persoon erbij.
// De as begint niet op 0, anders is een verbetering niet te zien; hij beslaat wel altijd minstens 40% van het doel,
// zodat kleine schommelingen klein blijven. Tik of sleep om een dag te kiezen.
import { useState } from "react";
import { addDays, nf } from "../format.js";

const B = 318, H = 136, L = 4, R = 66, T = 10, O = 20; // breedte, hoogte en randen (rechts staan de namen van de lijnen)
const MIN_DAGEN = 14; // korter laat de grafiek ruimte rechts, dan zie je dat hij nog groeit
const dagNr = (iso) => Date.parse(`${iso}T12:00:00Z`) / 86400000;
const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" }).replace(".", "");

export default function Verloop({ punten, doel, gem: gem0, dec, eenheid, naam }) {
  const [kies, setKies] = useState(null);
  const eerste = punten[0], laatste = punten.at(-1), d0 = dagNr(eerste.date), span = Math.max(MIN_DAGEN - 1, dagNr(laatste.date) - d0);
  // gem is een vast getal, of een functie van de datum (stroom gaat mee met het seizoen): dan een lijn met een trapje per maand.
  const gemLijn = typeof gem0 === "function" ? Array.from({ length: Math.round(span) + 1 }, (_, i) => { const date = addDays(eerste.date, i); return { date, v: gem0(date) }; }) : null;
  const gem = gemLijn ? gem0(laatste.date) : gem0;
  const w = [doel, gem, ...(gemLijn || []).map((p) => p.v), ...punten.flatMap((p) => [p.dag, p.lijn])].filter((x) => x != null);
  const hoog = Math.max(...w), laag = Math.min(...w), bereik = Math.max(hoog - laag, doel * 0.4), max = (hoog + laag + bereik) / 2;
  const X = (p) => L + ((dagNr(p.date) - d0) / span) * (B - L - R), Y = (v) => T + ((max - v) / bereik) * (H - O - 6 - T);
  const lijn = punten.filter((p) => p.lijn != null), sel = punten.find((p) => p.date === kies), eind = lijn.at(-1);
  const pad = lijn.map((p, i) => `${i ? "L" : "M"}${X(p).toFixed(1)} ${Y(p.lijn).toFixed(1)}`).join("");
  // Namen rechts mogen elkaar niet raken: liggen de lijnen dicht bij elkaar, dan schuiven ze uit elkaar.
  let yd = Y(doel) + 4, yg = gem ? Y(gem) + 4 : null;
  if (yg != null && Math.abs(yd - yg) < 14) { const m = (yd + yg) / 2, op = yd <= yg ? -7 : 7; yd = m + op; yg = m - op; }
  const raak = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * B;
    setKies(punten.reduce((a, p) => (Math.abs(X(p) - x) < Math.abs(X(a) - x) ? p : a)).date);
  };
  const g = (v) => nf(v, dec);
  return (
    <div className="vl">
      <svg viewBox={`0 0 ${B} ${H}`} role="img" onPointerDown={raak} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && raak(e)} onPointerLeave={(e) => e.pointerType === "mouse" && setKies(null)}
        aria-label={`${naam}, verloop van ${datum(eerste.date)} tot ${datum(laatste.date)}${eind ? `: van ${g(lijn[0].lijn)} naar ${g(eind.lijn)} ${eenheid}` : ""}, doel ${g(doel)}${gem ? `, gemiddeld voor 1 persoon ${g(gem)}` : ""}`}>
        <path d={`M${L} ${H - O} H${B - R}`} style={{ stroke: "var(--line)" }} />
        {sel && <path className="kies" d={`M${X(sel)} ${T} V${H - O}`} />}
        {gem > 0 && <path className="gem" d={gemLijn ? `${gemLijn.map((p, i) => (i ? `H${X(p).toFixed(1)}V${Y(p.v).toFixed(1)}` : `M${L} ${Y(p.v).toFixed(1)}`)).join("")}H${B - R + 4}` : `M${L} ${Y(gem)} H${B - R + 4}`} />}
        <path className="doel" d={`M${L} ${Y(doel)} H${B - R + 4}`} />
        {punten.map((p) => p.dag != null && <circle key={p.date} className="stip" cx={X(p)} cy={Y(p.dag)} r={punten.length > 30 ? 2.2 : 3.2} />)}
        {lijn.length > 1 && <path className="lijn" d={pad} />}
        {eind && <circle className="punt" cx={X(sel?.lijn != null ? sel : eind)} cy={Y((sel?.lijn != null ? sel : eind).lijn)} r="5" />}
        <text className="nm" x={B - R + 9} y={yd}>doel {g(doel)}</text>
        {gem > 0 && <text className="nm" x={B - R + 9} y={yg}>gem. {g(gem)}</text>}
        <text x={L} y={H - 4}>{datum(eerste.date)}</text>
        <text x={B - R} y={H - 4} textAnchor="end">{datum(addDays(eerste.date, span))}</text>
      </svg>
      {sel && <p><span>{datum(sel.date)}{sel.dag != null && <>: <b className="num">{g(sel.dag)}</b> die dag</>}</span>{sel.lijn != null && <span>lijn <b className="num">{g(sel.lijn)}</b></span>}</p>}
    </div>
  );
}
