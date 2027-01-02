// Meetstekker (#huis/stekker): kies welk apparaat erin zit, zie wat het gebruikt en houd bij welke al gemeten zijn.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { nf, euro, time, nlDate } from "../format.js";
import { nlTs } from "../../../api/_lib/nltime.js";
import { DAG, MAX_NAAM, WEEK, getal, inLijst, inWinter, sleutel, uitkomst } from "../../../api/_lib/stekker.js";
import { useStekker, begin, leesAf, stop, wijzig, verwijder } from "../stekker.js";
import { watt } from "../aan.js";
import { Q } from "../viz.jsx";

const k = (v) => nf(v, v < 10 ? 2 : 1);
const dagTxt = (ts) => new Date(ts).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
const duur = (dagen) => (dagen * 24 < 1 ? "minder dan een uur" : dagen < 1 ? `${nf(dagen * 24)} uur` : `${nf(dagen, dagen < WEEK && dagen % 1 > 0.05 ? 1 : 0)} ${dagen >= 0.95 && dagen < 1.05 ? "dag" : "dagen"}`);
const tekst = (v) => (v == null ? "" : String(Math.round(v * 1000) / 1000).replace(".", ","));

const Kwh = ({ label, v, zet, hint }) => (
  <div className="bt-tijd een"><label>{label}<input inputMode="decimal" autoComplete="off" value={v} placeholder="Bijv. 12,34" onChange={(e) => zet(e.target.value)} />{hint && <small>{hint}</small>}</label></div>
);
const Moment = ({ label, dag, tijd, zetDag, zetTijd }) => (
  <div className="bt-tijd">
    <label>{label}<input type="date" value={dag} max={nlDate()} onChange={(e) => zetDag(e.target.value)} /></label>
    <label>Tijd<input type="time" value={tijd} onChange={(e) => zetTijd(e.target.value)} /></label>
  </div>
);
// Een minuut heeft geen seconden: "nu" mag niet voor een net ingevulde tijd liggen, dus alleen een echte wijziging telt.
const ts = (dag, tijd, was) => (dag && tijd ? (was != null && dag === nlDate(was) && tijd === time(was) ? was : nlTs(dag, tijd)) : null);

// Alleen bij een eigen naam: van de apparaten in de lijst weet de app het al.
const Altijd = ({ aan, zet, uit }) => (
  <div className="st-altijd"><span>Staat altijd aan<small>Blijft dan met een gemiddelde bij Nu in huis staan</small></span>
    <button className="switch" aria-label="Staat altijd aan" aria-pressed={aan} disabled={uit} onClick={() => zet(!aan)}><span /></button></div>
);

function useVerstuur(klaar) {
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const doe = async (werk) => {
    setBezig(true); setFout(null);
    try { await werk(); klaar(); } catch (e) { setFout(e.message); setBezig(false); }
  };
  return { bezig, fout, setFout, doe };
}
const Knoppen = ({ s, op, klaar, tekst: t = "Bewaar", uit }) => (
  <>
    {s.fout && <p className="rc-fout" role="alert">{s.fout}</p>}
    <div className="rc-weg">
      <button className="pill on" disabled={s.bezig || uit} onClick={op}>{s.bezig ? "Bezig…" : t}</button>
      {klaar && <button className="pill" onClick={klaar}>Annuleer</button>}
    </div>
  </>
);

// Nieuw apparaat in de stekker. Zit er nog een in, dan stopt die op dezelfde tijd en met dezelfde stand.
function Kies({ st, naam: naam0, klaar }) {
  const [naam, setNaam] = useState(naam0 || "");
  const [anders, setAnders] = useState(false);
  const [nu0] = useState(Date.now);
  const [dag, setDag] = useState(nlDate(nu0));
  const [tijd, setTijd] = useState(time(nu0));
  const [kwh, setKwh] = useState("");
  const [altijd0, setAltijd] = useState(null); // null = niet aangeraakt: wat de app al wist
  const eigen = naam.trim() !== "" && !inLijst(naam), altijd = altijd0 ?? [st.app, ...st.klaar].some((a) => a?.altijd && sleutel(a.naam) === sleutel(naam));
  const [zelf, setZelf] = useState(false); // stand zelf invullen, ook al leest de app hem
  const s = useVerstuur(klaar || (() => {})), leest = st.kwh != null && !zelf;
  const op = () => {
    const start = ts(dag, tijd, nu0), v = getal(kwh);
    if (!start) return s.setFout("Vul de dag en tijd in");
    if (!leest && v == null) return s.setFout("Vul de stand van de stekker in");
    return s.doe(() => begin({ naam, start: start === nu0 ? Date.now() : start, begin: leest ? undefined : v, ...(eigen && { altijd }) }).catch((e) => { if (/Vul de stand/.test(e.message)) setZelf(true); throw e; }));
  };
  return (
    <div className="bt-form">
      <h2 className="h2b">Wat zit er in de stekker?</h2>
      <div className="st-kies" role="group" aria-label="Apparaat">
        {st.todo.map((x) => <button key={x} aria-pressed={!anders && x === naam} onClick={() => { setNaam(x); setAnders(false); }}>{x}</button>)}
        {naam && !anders && !st.todo.includes(naam) && <button aria-pressed>{naam}</button>}
        <button aria-pressed={anders} onClick={() => { setNaam(""); setAnders(true); }}>Iets anders</button>
      </div>
      {anders && <div className="bt-tijd een"><label>Welk apparaat?<input value={naam} maxLength={MAX_NAAM} placeholder="Bijv. aquarium" onChange={(e) => setNaam(e.target.value)} /></label></div>}
      {eigen && <Altijd aan={altijd} zet={setAltijd} />}
      <Moment label="Sinds" dag={dag} tijd={tijd} zetDag={setDag} zetTijd={setTijd} />
      {leest ? <p className="note">De app leest de stand zelf. <button className="act-link" onClick={() => setZelf(true)}>Zelf invullen ›</button></p>
        : <Kwh label="Stand van de stekker op dat moment (kWh)" v={kwh} zet={setKwh} hint={st.metingen.length ? null : "Staat in de app van de stekker. Een nieuwe stekker begint op 0."} />}
      {st.nu && <p className="note">{st.nu.naam} stopt dan op deze tijd{leest ? "" : " en met deze stand"}.</p>}
      <Knoppen s={s} op={op} klaar={klaar} tekst="Start meten" uit={!naam.trim()} />
    </div>
  );
}

// Alleen de stand invullen: tussendoor, of als de stekker eruit gaat.
function Stand({ m, eruit, klaar }) {
  const [kwh, setKwh] = useState("");
  const s = useVerstuur(klaar);
  const op = () => { const v = getal(kwh); return v == null ? s.setFout("Vul de stand van de stekker in") : s.doe(() => (eruit ? stop : leesAf)(m.id, v)); };
  return <div className="bt-form"><Kwh label={eruit ? "Laatste stand van de stekker (kWh)" : "Stand van de stekker nu (kWh)"} v={kwh} zet={setKwh} hint={`Bij het begin was het ${tekst(m.begin)}`} /><Knoppen s={s} op={op} klaar={klaar} tekst={eruit ? "Stop meten" : "Bewaar"} /></div>;
}

function Wijzig({ m, klaar }) {
  const [f, setF] = useState({ naam: m.naam, altijd: m.altijd, d1: nlDate(m.start), t1: time(m.start), begin: tekst(m.begin), ...(m.eind && { d2: nlDate(m.eind), t2: time(m.eind), stand: tekst(m.stand) }) });
  const [zeker, setZeker] = useState(false);
  const s = useVerstuur(klaar), zet = (n) => (v) => setF((x) => ({ ...x, [n]: v }));
  const getalOf = (t, was) => (t === tekst(was) ? was : getal(t)); // niet aangeraakt: de precieze waarde houden
  const op = () => s.doe(() => wijzig(m.id, { naam: f.naam, ...(f.altijd != null && { altijd: f.altijd }), start: ts(f.d1, f.t1, m.start), begin: getalOf(f.begin, m.begin), ...(m.eind && { eind: ts(f.d2, f.t2, m.eind), stand: getalOf(f.stand, m.stand) }) }));
  return (
    <div className="bt-form">
      <div className="bt-tijd een"><label>Apparaat<input value={f.naam} maxLength={MAX_NAAM} onChange={(e) => zet("naam")(e.target.value)} /></label></div>
      {!m.eind && f.naam.trim() && !inLijst(f.naam) && <Altijd aan={!!f.altijd} zet={zet("altijd")} />}
      <Moment label="Begin" dag={f.d1} tijd={f.t1} zetDag={zet("d1")} zetTijd={zet("t1")} />
      <Kwh label="Stand bij het begin (kWh)" v={f.begin} zet={zet("begin")} />
      {m.eind && <><Moment label="Einde" dag={f.d2} tijd={f.t2} zetDag={zet("d2")} zetTijd={zet("t2")} /><Kwh label="Stand bij het einde (kWh)" v={f.stand} zet={zet("stand")} /></>}
      <Knoppen s={s} op={op} klaar={klaar} />
      <button className={`pill${zeker ? " bt-weg" : ""}`} disabled={s.bezig} onClick={() => (zeker ? s.doe(() => verwijder(m.id)) : setZeker(true))}>{zeker ? "Echt verwijderen?" : "Verwijder deze meting"}</button>
    </div>
  );
}

function Nu({ st, kies }) {
  const { nu: m, app, dag, w } = st, [open, setOpen] = useState(null); // 'stand' | 'stop' | 'wijzig'
  const s = useVerstuur(() => setOpen(null)), dicht = () => setOpen(null);
  const u = uitkomst(m, st.kwh);
  const zelf = st.kwh == null; // de app kan de stand nu niet zelf lezen
  const eruit = () => s.doe(() => stop(m.id)).catch(() => {});
  return (
    <section className="bt-loopt" style={{ "--bc": "var(--good)" }}>
      <div className="bt-kop"><Icon d={P.stekker} size={24} /><span><b>{m.naam}</b><small>Sinds {dagTxt(m.start)} {time(m.start)}</small></span>
        {w != null && <span className="bt-kwh num">{watt(w)}<small>nu</small></span>}</div>
      <div><div className="dl-baan" role="img" aria-label={`Dag ${dag} van ${WEEK}`}><i className={st.weekVol ? "ok" : ""} style={{ width: `${Math.min(100, ((Date.now() - m.start) / (WEEK * DAG)) * 100)}%` }} /></div>
        <div className="dl-sub"><span>{st.weekVol ? "Een week gemeten" : `Dag ${dag} van ${WEEK}`}</span>{st.weekVol && <span className="dl-klaar">Klaar voor het volgende</span>}</div></div>
      {u?.lager ? <p className="rc-fout">De stekker staat nu lager dan bij het begin. Klopt de beginstand? Tik op Wijzig.</p> : u ? (
        <div className="grid2">
          <div className="va-groot"><span>Tot nu</span><b className="num">{k(u.kwh)} <small>kWh</small></b><span className="mute">{app.perDag != null ? `${k(app.perDag)} per dag` : (u.dagen * 24 < 1 ? "net begonnen" : `na ${duur(u.dagen)}`)}</span></div>
          <div className="va-groot"><span>Per jaar</span><b className="num">{app.eur != null ? euro(app.eur, 0) : app.perJaar != null ? `${nf(app.perJaar)} kWh` : "–"}</b><span className="mute">{app.perJaar == null ? "na 1 dag meten" : `${app.eur != null ? `${nf(app.perJaar)} kWh` : "nog geen tarief"}${app.vast ? "" : ", voorlopig"}`}</span></div>
        </div>
      ) : <p className="note">Nog geen verbruik. Lees de stand af in de app van de stekker, liefst na een dag.</p>}
      {zelf && u && !u.lager && <p className="note">Stand van {dagTxt(u.op)} {time(u.op)}.</p>}
      {open === "wijzig" ? <Wijzig m={m} klaar={dicht} /> : open ? <Stand key={open} m={m} eruit={open === "stop"} klaar={dicht} /> : (
        <>
          <button className="pill on" onClick={kies}>Volgend apparaat</button>
          <div className="st-knoppen">
            {zelf && <button className="pill" onClick={() => setOpen("stand")}>Stand invullen</button>}
            <button className="pill" disabled={s.bezig} onClick={() => (zelf && !st.gekoppeld ? setOpen("stop") : eruit())}>Stekker is eruit</button>
            <button className="pill" onClick={() => setOpen("wijzig")}>Wijzig</button>
          </div>
          {s.fout && <p className="rc-fout" role="alert">{s.fout}{/Vul de stand/.test(s.fout) && <button className="act-link" onClick={() => { s.setFout(null); setOpen("stop"); }}>Invullen ›</button>}</p>}
        </>
      )}
    </section>
  );
}

// Achteraf aangeven, bij de nieuwste meting van dit apparaat.
function AltijdRij({ a }) {
  const m = a.metingen.at(-1), [bezig, setBezig] = useState(false), [fout, setFout] = useState(null);
  const zet = async (altijd) => {
    setBezig(true); setFout(null);
    try { await wijzig(m.id, { naam: m.naam, start: m.start, begin: m.begin, eind: m.eind, stand: m.stand, altijd }); } catch (e) { setFout(e.message); }
    setBezig(false);
  };
  return <><Altijd aan={a.altijd} zet={zet} uit={bezig} />{fout && <p className="rc-fout" role="alert">{fout}</p>}</>;
}

function Rij({ a, demo, opnieuw }) {
  const [open, setOpen] = useState(false);
  const [wijzigt, setWijzigt] = useState(null);
  return (
    <div className="bt-rij">
      <button className="bt-kop" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon d={a.genoeg ? P.check : P.stekker} size={22} style={{ color: a.genoeg ? "var(--good)" : "var(--mute)" }} />
        <span><b>{a.naam}</b><small>{duur(a.dagen)}{a.perDag != null ? `, ${k(a.perDag)} kWh per dag` : ""}{a.vast || !a.genoeg ? "" : ", voorlopig"}</small></span>
        <span className={`bt-kwh num${a.vast ? "" : " vaag"}`}>{a.perJaar == null ? <>{k(a.kwh)} kWh<small>te kort gemeten</small></> : a.eur != null ? <>{euro(a.eur, 0)}<small>per jaar</small></> : <>{nf(a.perJaar)} kWh<small>per jaar</small></>}</span>
      </button>
      {open && <div className="bt-in">
        {demo && <Q q="demo" />}
        {a.perJaar != null && <p className="note">Dat is {nf(a.perJaar)} kWh per jaar, als het zo doorgaat.{inWinter(a.naam) ? " Hij staat in de garage: in de zomer gebruikt hij meer dan in de winter." : ""}</p>}
        {!inLijst(a.naam) && <AltijdRij a={a} />}
        {a.metingen.map((m) => (wijzigt === m.id ? <Wijzig key={m.id} m={m} klaar={() => setWijzigt(null)} /> : (
          <div key={m.id} className="nt-rij"><span className="nt-tekst"><b>{k(m.stand - m.begin)} kWh</b><small>{dagTxt(m.start)} {time(m.start)} tot {dagTxt(m.eind)} {time(m.eind)}</small></span><button className="nt-wijzig" aria-label={`Wijzig meting van ${dagTxt(m.start)}`} onClick={() => setWijzigt(m.id)}>Wijzig</button></div>
        )))}
        <button className="pill" onClick={opnieuw}>Nog een keer meten</button>
      </div>}
    </div>
  );
}

export default function Stekker({ d, now }) {
  const st = useStekker(d, Math.max(now, Date.now()));
  const [kies, setKies] = useState(null); // null, of { naam } van het apparaat dat klaarstaat
  if (!st.metingen) return <p className="note">{st.fout ? `Je metingen laden nu niet: ${st.fout}` : "Laden…"}</p>;
  const start = (naam) => { setKies({ naam }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <div className="bt">
      {st.demo && <div className="banner">Voorbeeld met verzonnen metingen.</div>}
      {st.fout && <div className="banner err">Bijwerken lukt nu niet: {st.fout}</div>}
      {kies || !st.nu ? <Kies key={kies?.naam || ""} st={st} naam={kies?.naam} klaar={kies ? () => setKies(null) : null} /> : <Nu key={st.nu.id} st={st} kies={() => start("")} />}
      {st.klaar.length > 0 && (
        <section className="card">
          <h2 className="h2b">Al gemeten</h2>
          {st.klaar.map((a) => <Rij key={a.naam} a={a} demo={st.demo} opnieuw={() => start(a.naam)} />)}
        </section>
      )}
      {st.todo.length > 0 && !(kies || !st.nu) && (
        <section className="card">
          <h2 className="h2b">Nog te meten</h2>
          {st.todo.map((x) => <div key={x} className="st-todo"><span>{x}</span><button className="act-link" aria-label={`Meet nu: ${x}`} onClick={() => start(x)}>Meet nu ›</button></div>)}
        </section>
      )}
      <details className="va-uitleg">
        <summary>Hoe werkt dit?</summary>
        <p className="note">De stekker weet niet welk apparaat eraan hangt, dat kies jij. Het verbruik is de stand van nu min de stand bij het begin. Per jaar is het gemiddelde per dag keer 365, tegen je stroomtarief. Laat een apparaat ongeveer een week zitten: een vriezer slaat aan en af, en een wasmachine draait niet elke dag. {st.kwh != null ? "De app leest de stekker zelf uit." : "Zit de stekker in Home Assistant, dan leest de app de stand zelf. Tot die tijd vul je hem in."}</p>
      </details>
    </div>
  );
}

// Regel op Huis en bij Inzicht > Stroom.
export function StekkerRij({ d, go }) {
  const st = useStekker(d), n = st.klaar.length;
  const sub = !st.metingen ? (st.fout ? "Nu niet te laden" : "Laden…") : [st.nu ? `${st.nu.naam}, ${st.weekVol ? "een week gemeten" : `dag ${st.dag} van ${WEEK}`}` : "Kies welk apparaat erin zit", n > 0 && `${n} al gemeten`].filter(Boolean).join(", ");
  return (
    <button className="rc-rij rc-huis" onClick={() => go("huis", "stekker")}>
      <span className="bt-ic"><Icon d={P.stekker} size={26} /></span>
      <span><b>Meetstekker</b><small>{st.demo ? "Voorbeeld: " : ""}{sub}</small></span>
      <em>Open ›</em>
    </button>
  );
}
