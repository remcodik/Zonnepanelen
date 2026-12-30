// Onder de gasgrafiek: wat er aan de verwarming veranderd is. Elke notitie is een streepje in de grafiek.
import { useState } from "react";
import { nlDate, dayLabel } from "../format.js";
import { notitiesUitLink, linkWeg } from "../notities.js";
import { leesNotitie, MAX_TEKST } from "../../../api/_lib/notities.js";
import Uitklap from "./Uitklap.jsx";

export const Notitie = ({ n }) => <span className="nt-tekst"><b>{n.tekst}</b><small>{dayLabel(n.date)}{n.tijd ? `, ${n.tijd}` : ""}</small></span>;

function Formulier({ begin, bewaar, weg, sluit }) {
  const [f, setF] = useState({ date: nlDate(), tijd: "", tekst: "", ...begin, ...(begin && { tijd: begin.tijd || "" }) });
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

export default function Notities({ nt, toon }) {
  const { lijst, fout, bewaar, weg } = nt;
  const [voorstel, setVoorstel] = useState(notitiesUitLink);
  const [open, setOpen] = useState(null); // id van de notitie die je wijzigt, of "nieuw"
  const sluitVoorstel = () => { setVoorstel(null); linkWeg(); };
  const sluit = () => setOpen(null);
  return (
    <Uitklap titel="Wat je hebt veranderd" open stil={!voorstel} sub={fout ? "Nu niet te laden" : !lijst ? "Laden…" : lijst.length ? "Streepjes in de grafiek" : "Nog geen notities"}>
      {fout && <p className="note">{fout}</p>}
      {voorstel ? <Voorstel lijst={voorstel} bewaar={bewaar} sluit={sluitVoorstel} uitleg="Aanpassen kan daarna." rij={(n) => <Notitie n={n} />} /> : lijst && <>
        {lijst.map((n) => (open === n.id ? <Formulier key={n.id} begin={n} bewaar={bewaar} weg={weg} sluit={sluit} /> : (
          <div className="nt-rij" key={n.id}>
            <button className="nt-toon" onClick={() => toon(n)}><Notitie n={n} /></button>
            <button className="nt-wijzig" aria-label={`Wijzig ${n.tekst}`} onClick={() => setOpen(n.id)}>Wijzig</button>
          </div>
        )))}
        {open === "nieuw" ? <Formulier bewaar={bewaar} sluit={sluit} /> : <button className="pill dl-wijzig" onClick={() => setOpen("nieuw")}>Notitie toevoegen</button>}
      </>}
    </Uitklap>
  );
}
