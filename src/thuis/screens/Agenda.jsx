// Agenda (onder de taken op #nu/agenda): alle afspraken van de komende twee weken. Per titel kies je of hij op het hoofdscherm
// mag; dat geldt voor alle toestellen. Zonder koppeling staan hier de stappen.
import { useState } from "react";
import { postJson } from "../api.js";
import { perDag, dagNaam } from "../agenda.js";
import { time } from "../format.js";

const kort = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" });

function Koppel({ reden }) {
  return (
    <div className="card ag-stappen">
      <h2 className="h2">Google Agenda koppelen</h2>
      <p className="note">Eenmalig, op je laptop. De app kan je agenda alleen lezen.</p>
      <ol>
        <li>Open Google Agenda, tandwiel rechtsboven, <b>Instellingen</b>.</li>
        <li>Kies links je agenda en dan <b>Agenda integreren</b>.</li>
        <li>Kopieer <b>Geheim adres in iCal-indeling</b>. Deel het met niemand.</li>
        <li>Zet het in Vercel (Production) als <b>AGENDA_ICAL_URL</b> en deploy opnieuw. Meer agenda's? Zet de adressen achter elkaar met een spatie ertussen.</li>
      </ol>
      {reden && <p className="note">Nu: {reden}.</p>}
    </div>
  );
}

export default function Agenda({ d, now }) {
  const a = d.agenda;
  const [bezig, setBezig] = useState(null);
  if (!a) return <div className="card mute">{d.loading ? "Agenda laden…" : "Nog geen agenda geladen."}</div>;
  if (a.error) return <div className="banner err">Agenda: {a.error}</div>;
  if (a.none) return <Koppel reden={a.reason} />;
  const wissel = async (x) => {
    setBezig(x.title);
    try { await postJson("/api/thuis/agenda", { title: x.title, hidden: !x.hidden }); await d.loadAgenda(); } catch (e) { d.say(e.message); }
    setBezig(null);
  };
  const dagen = perDag(a.items, now);
  return (
    <>
      {a.warning && <div className="banner">Agenda: {a.warning}. {a.stale ? `Je ziet de stand van ${time(a.at)}.` : "Een van je agenda's ontbreekt nu."}</div>}
      <div className="hz-sh ag-kop"><h2>Afspraken</h2></div>
      {!dagen.length && <div className="card mute">Geen afspraken in de komende twee weken.</div>}
      {dagen.map(([dag, items]) => (
        <section key={dag} className="card ag-dag">
          <h2 className="h2">{dagNaam(dag, now, true)}</h2>
          {items.map((x) => (
            <div key={`${x.start}${x.title}`} className={`ag-rij${x.hidden ? " weg" : ""}`}>
              <span className="num">{x.date < dag ? "loopt" : x.time || "hele dag"}</span>
              <div>
                <b>{x.title}</b>
                {(x.place || x.lastDate > x.date || x.endTime) && <small>{[x.lastDate > x.date ? `t/m ${kort(x.lastDate)}` : x.endTime && `tot ${x.endTime}`, x.place].filter(Boolean).join(", ")}</small>}
              </div>
              <button className="pill" disabled={bezig === x.title} onClick={() => wissel(x)} aria-label={x.hidden ? `${x.title} weer op het hoofdscherm tonen` : `${x.title} niet op het hoofdscherm tonen`}>{x.hidden ? "Toon" : "Verberg"}</button>
            </div>
          ))}
        </section>
      ))}
      <p className="note">Verberg haalt elke afspraak met die naam van je hoofdscherm. In deze lijst en in Google blijft hij staan.</p>
    </>
  );
}
