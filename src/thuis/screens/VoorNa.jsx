// Inzicht > Gas: gas per dag voor en na een wijziging, omgerekend naar hetzelfde weer. Het rekenwerk staat in api/_lib/voorna.js.
import { useState } from "react";
import { nf, euro } from "../format.js";
import { IJK_GRAAD, NA_MIN } from "../../../api/_lib/voorna.js";
import { periodesUitLink } from "../gasperiodes.js";
import { linkWeg } from "../notities.js";
import { Voorstel } from "./Notities.jsx";
import Uitklap from "./Uitklap.jsx";

const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" }).replace(".", "");
const m3 = (v) => `${nf(v, 1)} m³`;
const dagen = (n) => `${n} ${n === 1 ? "dag" : "dagen"}`;
const Periode = ({ p }) => <span className="nt-tekst"><b>{m3(p.m3)}</b><small>{datum(p.van)}{p.vanaf ? ` (vanaf ${p.vanaf})` : ""} t/m {datum(p.tot)}</small></span>;

const Cijfer = ({ naam, v, eenheid, sub }) => <div><span>{naam}</span><b className="num">{v}<small> {eenheid}</small></b><small>{sub}</small></div>;

export default function VoorNa({ vn, notities, prijs, eigen }) {
  const { gp, data, op, setKies, r } = vn, [voorstel, setVoorstel] = useState(periodesUitLink), [weg, setWeg] = useState(null), [fout, setFout] = useState(null);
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
        {klaar && r.zeker && prijs != null && <p>{r.perJaar < 0 ? "Scheelt" : "Kost extra"} ongeveer <b>{euro(Math.abs(r.perJaar) * prijs, 0)}</b> per jaar bij normaal weer.</p>}
        <details className="va-uitleg"><summary>Uitleg</summary>
          <p className="note">Alles is omgerekend naar een dag van {IJK_GRAAD} °C, want op een koude dag stook je altijd meer. Daarom wijken deze cijfers af van je meter. De losse dagen zie je bij Gas en buitentemperatuur.</p>
          <p className="note">De dag van de wijziging telt niet mee. Pas na {NA_MIN} hele dagen staat er een verschil. "Kan toeval zijn" betekent dat het verschil niet groter is dan hoe je verbruik van dag tot dag al schommelt. Alles wat je in dezelfde weken veranderde telt samen, en een deel van het gas is warm water; {eigen ? "dat komt uit je gas in juli." : "dat aandeel is een aanname."}</p>
          {gp.fout && <p className="note">Eerdere metingen laden lukt nu niet: {gp.fout}</p>}
          {fout && <p className="dl-fout" role="alert">{fout}</p>}
          {gp.lijst?.length > 0 && <><p className="note"><b>Overgenomen metingen</b></p>{gp.lijst.map((p) => <div className="nt-rij" key={p.van}><span className="nt-toon"><Periode p={p} /></span><button className="nt-wijzig" onClick={() => verwijder(p.van)}>{weg === p.van ? "Echt weg?" : "Verwijder"}</button></div>)}</>}
        </details>
      </>}
    </Uitklap>
  );
}
