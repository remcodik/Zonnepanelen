// Onder de grafiek van stroom en van gas: alles wat er veranderd is. De lijst is op beide plekken dezelfde; een notitie is een
// streepje in de grafiek waar hij bij hoort.
import { useState } from "react";
import { nlDate, dayLabel } from "../format.js";
import { notitiesUitLink, linkWeg } from "../notities.js";
import { leesNotitie, bijVan, BIJ, MAX_TEKST } from "../../../api/_lib/notities.js";
import Uitklap from "./Uitklap.jsx";

const NAAM = { stroom: "stroom", gas: "gas", beide: "stroom en gas" };
export const Notitie = ({ n, metBij }) => <span className="nt-tekst"><b>{n.tekst}</b><small>{dayLabel(n.date)}{n.tijd ? `, ${n.tijd}` : ""}{metBij && ` · ${NAAM[bijVan(n)]}`}</small></span>;

function Formulier({ soort, begin, bewaar, weg, sluit }) {
  const [f, setF] = useState({ date: nlDate(), tijd: "", tekst: "", bij: soort, ...begin, ...(begin && { tijd: begin.tijd || "", bij: bijVan(begin) }) });
  const [bezig, setBezig] = useState(false);
  const [zeker, setZeker] = useState(false);
  const [fout, setFout] = useState(null);
  const doe = async (werk) => {
    setBezig(true);
    setFout(null);
    try { await werk(); sluit(); } catch (e) { setFout(e.message); setBezig(false); }
  };
  const op = (e) => {
    e.preventDefault();
    const r = leesNotitie(f, nlDate());
    if (!r.ok) return setFout(r.fout);
    return doe(() => bewaar([r.v]));
  };
  const zet = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="bt-form" onSubmit={op}>
      <div className="bt-tijd een"><label>Wat heb je veranderd?<input value={f.tekst} maxLength={MAX_TEKST} placeholder="Bijv. thermostaat 1 graad lager" onChange={zet("tekst")} /></label></div>
      <div className="bt-tijd">
        <label>Dag<input type="date" value={f.date} max={nlDate()} onChange={zet("date")} /></label>
        <label>Tijd (mag leeg)<input type="time" value={f.tijd} onChange={zet("tijd")} /></label>
      </div>
      <div className="seg" role="group" aria-label="Hoort bij" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {Object.entries(BIJ).map(([k, l]) => <button key={k} type="button" aria-pressed={k === f.bij} onClick={() => setF({ ...f, bij: k })}>{l}</button>)}
      </div>
      {fout && <p className="dl-fout" role="alert">{fout}</p>}
      <div className="dl-kn">
        {begin && <button type="button" className={`pill${zeker ? " bt-weg" : ""}`} disabled={bezig} onClick={() => (zeker ? doe(() => weg(begin.id)) : setZeker(true))}>{zeker ? "Echt weg?" : "Verwijder"}</button>}
        <button type="button" className="pill" onClick={sluit}>Annuleer</button>
        <button className="pill on" disabled={bezig}>{bezig ? "Opslaan…" : "Opslaan"}</button>
      </div>
    </form>
  );
}

// Uit een link: laten zien wat erin staat en pas bewaren na een tik.
export function Voorstel({ lijst, bewaar, sluit, rij, uitleg }) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const op = async () => {
    setBezig(true);
    setFout(null);
    try { await bewaar(lijst); sluit(); } catch (e) { setFout(e.message); setBezig(false); }
  };
  return (
    <div className="bt-form">
      <p className="note"><b>Voorstel, nog niet opgeslagen.</b> {uitleg}</p>
      {lijst.map((x, i) => <div className="nt-rij" key={i}>{rij(x)}</div>)}
      {fout && <p className="dl-fout" role="alert">{fout}</p>}
      <div className="dl-kn"><button className="pill" onClick={sluit}>Annuleer</button><button className="pill on" disabled={bezig} onClick={op}>{bezig ? "Opslaan…" : "Opslaan"}</button></div>
    </div>
  );
}

export default function Notities({ nt, toon, soort }) {
  const { lijst, fout, bewaar, weg } = nt;
  const [voorstel, setVoorstel] = useState(notitiesUitLink);
  const [open, setOpen] = useState(null); // id van de notitie die je wijzigt, of "nieuw"
  const sluitVoorstel = () => { setVoorstel(null); linkWeg(); };
  const sluit = () => setOpen(null);
  return (
    <Uitklap titel="Wat je hebt veranderd" open stil={!voorstel} sub={fout ? "Nu niet te laden" : !lijst ? "Laden…" : lijst.length ? `Wat bij ${NAAM[soort]} hoort, is een streepje in de grafiek` : "Nog geen notities"}>
      {fout && <p className="note">{fout}</p>}
      {voorstel ? <Voorstel lijst={voorstel} bewaar={bewaar} sluit={sluitVoorstel} uitleg="Aanpassen kan daarna." rij={(n) => <Notitie n={n} metBij />} /> : lijst && <>
        {lijst.map((n) => (open === n.id ? <Formulier key={n.id} soort={soort} begin={n} bewaar={bewaar} weg={weg} sluit={sluit} /> : (
          <div className="nt-rij" key={n.id}>
            <button className="nt-toon" onClick={() => { toon(n); document.querySelector(".gf-staven")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}><Notitie n={n} metBij /></button>
            <button className="nt-wijzig" aria-label={`Wijzig ${n.tekst}`} onClick={() => setOpen(n.id)}>Wijzig</button>
          </div>
        )))}
        {open === "nieuw" ? <Formulier soort={soort} bewaar={bewaar} sluit={sluit} /> : <button className="pill dl-wijzig" onClick={() => setOpen("nieuw")}>Notitie toevoegen</button>}
      </>}
    </Uitklap>
  );
}
