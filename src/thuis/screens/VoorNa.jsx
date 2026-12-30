// Inzicht > Gas: gas per dag voor en na een wijziging, omgerekend naar hetzelfde weer. Het rekenwerk staat in api/_lib/voorna.js.
import { useMemo, useState } from "react";
import { nf, euro } from "../format.js";
import { voorNa, IJK_GRAAD, NA_MIN } from "../../../api/_lib/voorna.js";
import { useGasPeriodes, periodesUitLink } from "../gasperiodes.js";
import { linkWeg } from "../notities.js";
import { Voorstel } from "./Notities.jsx";
import Uitklap from "./Uitklap.jsx";

const B = 318, H = 156, L = 4, R = 58, T = 14, O = 20;
const dagNr = (iso) => Date.parse(`${iso}T12:00:00Z`) / 86400000;
const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" }).replace(".", "");
const m3 = (v) => `${nf(v, 1)} m³`;
const dagen = (n) => `${n} ${n === 1 ? "dag" : "dagen"}`;
const Periode = ({ p }) => <span className="nt-tekst"><b>{m3(p.m3)}</b><small>{datum(p.van)}{p.vanaf ? ` (vanaf ${p.vanaf})` : ""} t/m {datum(p.tot)}</small></span>;

function Grafiek({ r, op }) {
  const o = dagNr(op), d0 = Math.min(o - 7, ...r.punten.map((p) => dagNr(p.van))) - 0.5, d1 = Math.max(o + NA_MIN, ...r.punten.map((p) => dagNr(p.tot))) + 0.5;
  const w = r.punten.map((p) => p.v), hoog = Math.max(...w), laag = Math.min(...w), bereik = Math.max(hoog - laag, r.voor.m3 * 0.5), max = (hoog + laag + bereik) / 2;
  const X = (n) => L + ((n - d0) / (d1 - d0)) * (B - L - R), Y = (v) => T + 6 + ((max - v) / bereik) * (H - O - T - 14);
  const naLijn = r.pct != null, eind = X(d1);
  let yv = Y(r.voor.m3) + 4, yn = naLijn ? Y(r.na.m3) + 4 : null;
  if (yn != null && Math.abs(yv - yn) < 14) { const m = (yv + yn) / 2, s = yv <= yn ? -7 : 7; yv = m + s; yn = m - s; }
  return (
    <div className="vl vn">
      <svg viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`Gas per dag bij ${IJK_GRAAD} graden: voor ${datum(op)} ${m3(r.voor.m3)}${naLijn ? `, erna ${m3(r.na.m3)}` : ""}`}>
        <path d={`M${L} ${H - O} H${B - R}`} style={{ stroke: "var(--line)" }} />
        {r.punten.map((p) => (p.dag
          ? <circle key={p.van} className={p.na ? "na" : "voor"} cx={X(dagNr(p.van))} cy={Y(p.v)} r="3.4"><title>{`${datum(p.van)}: ${m3(p.v)}`}</title></circle>
          : <rect key={p.van} className={p.na ? "na" : "voor"} x={X(dagNr(p.van) - 0.4)} width={X(dagNr(p.tot) + 0.4) - X(dagNr(p.van) - 0.4)} y={Y(p.v) - 3} height="6" rx="3"><title>{`${datum(p.van)} t/m ${datum(p.tot)}: ${m3(p.v)} per dag`}</title></rect>))}
        <path className="voor" d={`M${X(d0)} ${Y(r.voor.m3)} H${naLijn ? X(o) : eind}`} strokeDasharray={naLijn ? undefined : "5 5"} />
        {naLijn && <path className="na" d={`M${X(o)} ${Y(r.na.m3)} H${eind}`} />}
        <path className="merk" d={`M${X(o)} 8 V${H - O}`} /><circle className="merk" cx={X(o)} cy="8" r="5" />
        <text className="nm" x={B - R + 7} y={yv}>voor {nf(r.voor.m3, 1)}</text>
        {naLijn && <text className="nm" x={B - R + 7} y={yn}>na {nf(r.na.m3, 1)}</text>}
        <text x={L} y={H - 4}>{datum(r.punten[0].van)}</text>
        <text x={X(o)} y={H - 4} textAnchor="middle">{datum(op)}</text>
      </svg>
    </div>
  );
}

const Cijfer = ({ naam, v, eenheid, sub }) => <div><span>{naam}</span><b className="num">{v}<small> {eenheid}</small></b><small>{sub}</small></div>;

export default function VoorNa({ g, notities, prijs }) {
  const gp = useGasPeriodes(), [voorstel, setVoorstel] = useState(periodesUitLink), [kies, setKies] = useState(null), [weg, setWeg] = useState(null), [fout, setFout] = useState(null);
  const data = [...new Set(notities.map((n) => n.date))].sort(), op = data.includes(kies) ? kies : data.at(-1);
  const r = useMemo(() => (op ? voorNa(g.dagen, gp.lijst, op) : null), [g, gp.lijst, op]);
  if (!op && !voorstel) return null;
  const klaar = r?.pct != null, pct = klaar ? Math.round(r.pct) : null;
  const sub = !op ? "Nog geen notitie" : klaar ? (pct === 0 ? "Geen verschil" : `${Math.abs(pct)}% ${pct < 0 ? "minder" : "meer"} gas bij hetzelfde weer`) : r.voorKort ? "Te weinig gemeten van ervoor" : `Nog ${dagen(r.nodig)} meten`;
  const verwijder = async (van) => {
    if (weg !== van) return setWeg(van);
    setWeg(null);
    try { await gp.weg(van); setFout(null); } catch (e) { setFout(e.message); }
  };
  return (
    <Uitklap titel="Voor en na" open stil={!voorstel} sub={sub}>
      {voorstel && <Voorstel lijst={voorstel} bewaar={gp.bewaar} sluit={() => { setVoorstel(null); linkWeg(); }} uitleg="Gas van voor de app zelf mat, om mee te vergelijken." rij={(p) => <Periode p={p} />} />}
      {op && <>
        {data.length > 1 && <div className="seg" role="group" aria-label="Wijziging" style={{ gridTemplateColumns: `repeat(${Math.min(4, data.length)},minmax(0,1fr))` }}>{data.slice(-4).map((d) => <button key={d} aria-pressed={d === op} onClick={() => setKies(d)}>{datum(d)}</button>)}</div>}
        <p className="note">{notities.filter((n) => n.date === op).map((n) => n.tekst).reverse().join(" · ")}</p>
        {r.voor && <p className="note"><b>Gas per dag, omgerekend naar {IJK_GRAAD} °C</b></p>}
        {r.voor && <div className="va-cijfers">
          <Cijfer naam="Ervoor" v={nf(r.voor.m3, 1)} eenheid="m³" sub={`${dagen(Math.round(r.voor.n))}`} />
          <Cijfer naam="Erna" v={klaar ? nf(r.na.m3, 1) : "–"} eenheid={klaar ? "m³" : ""} sub={klaar ? `${dagen(Math.round(r.na.n))}` : `${Math.floor(r.na?.n ?? 0)} van ${NA_MIN} dagen`} />
          {klaar && <Cijfer naam="Verschil" v={`${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}`} eenheid="%" sub={r.zeker ? "duidelijk" : "kan toeval zijn"} />}
        </div>}
        {r.voor && <div className="gas-staven"><Grafiek r={r} op={op} /></div>}
        {klaar && r.zeker && prijs != null && <p>{r.perJaar < 0 ? "Scheelt" : "Kost extra"} ongeveer <b>{euro(Math.abs(r.perJaar) * prijs, 0)}</b> per jaar bij normaal weer.</p>}
        <details className="va-uitleg"><summary>Uitleg</summary>
          <p className="note">Alles is omgerekend naar een dag van {IJK_GRAAD} °C, want op een koude dag stook je altijd meer. Daarom wijken deze cijfers af van je meter. Elke stip is een hele dag, een balkje is een gemiddelde over meerdere dagen. De lijnen zijn het gemiddelde ervoor en erna.</p>
          <p className="note">De dag van de wijziging telt niet mee. Pas na {NA_MIN} hele dagen staat er een verschil. "Kan toeval zijn" betekent dat het verschil niet groter is dan hoe je verbruik van dag tot dag al schommelt. Alles wat je in dezelfde weken veranderde telt samen, en een deel van het gas is warm water; dat aandeel is een aanname.</p>
          {gp.fout && <p className="note">Eerdere metingen laden lukt nu niet: {gp.fout}</p>}
          {fout && <p className="dl-fout" role="alert">{fout}</p>}
          {gp.lijst?.length > 0 && <><p className="note"><b>Overgenomen metingen</b></p>{gp.lijst.map((p) => <div className="nt-rij" key={p.van}><span className="nt-toon"><Periode p={p} /></span><button className="nt-wijzig" onClick={() => verwijder(p.van)}>{weg === p.van ? "Echt weg?" : "Verwijder"}</button></div>)}</>}
        </details>
      </>}
    </Uitklap>
  );
}
