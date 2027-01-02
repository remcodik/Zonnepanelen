// Huis > Boodschappen (#huis/boodschappen): zien, toevoegen, wijzigen, afvinken en verwijderen.
import { useEffect, useRef, useState } from "react";
import { useBoodschappen } from "../boodschappen.js";
import { Icon, P } from "../icons.jsx";
import { Steps } from "./Wekker.jsx";

const EERDER = 8; // zoveel eerder gekochte dingen staan er klaar; typen zoekt in alle
const TERUG = 8000; // zo lang kun je iets terugzetten; daarna verdwijnt de balk

// Voor Apple Intelligence in Opdrachten. Twee rondes: de tweede meldt terug wat de eerste deed.
const promptLijst = (url) => `Maak een automatisering die elke keer als ik de app Herinneringen open of sluit direct wordt uitgevoerd, zonder te vragen en zonder melding.
Herhaal alles hieronder 2 keer:
1. Zoek alle herinneringen in de lijst Boodschappenlijst die niet voltooid zijn. Voeg de titels samen tot één tekst, elke titel op een nieuwe regel.
2. Zoek alle herinneringen in de lijst Boodschappenlijst die voltooid zijn en in de laatste 7 dagen zijn voltooid. Voeg ook die titels samen tot één tekst, elke titel op een nieuwe regel.
3. Haal de inhoud op van deze URL met methode POST en een JSON-verzoek met twee tekstvelden: "open" met de tekst van stap 1 en "klaar" met de tekst van stap 2:
${url}
4. Haal uit het antwoord de waarde van "erbij". Dat is een lijst. Voeg voor elk onderdeel een herinnering met die titel toe aan de lijst Boodschappenlijst.
5. Haal uit het antwoord de waarde van "af". Dat is een lijst. Zoek voor elk onderdeel de niet voltooide herinnering met precies die titel in de lijst Boodschappenlijst en markeer die als voltooid.
Doe stap 3 ook als er geen herinneringen zijn. Laat het tekstveld dan leeg.`;
const STAPPEN = [
  ["Kopieer de prompt", "Gebruik de knop hieronder."],
  ["Maak de automatisering", "Open Opdrachten, kies Automatisering, tik op + en plak de prompt."],
  ["Probeer hem", "Zet hier iets op de lijst en open Herinneringen. Vraagt je iPhone om toestemming, kies dan Sta altijd toe."],
];
const wanneer = (at) => new Date(at).toLocaleString("nl-NL", { weekday: "short", hour: "2-digit", minute: "2-digit" });

function MetIphone({ iphone, say }) {
  if (!iphone) return null;
  const l = iphone.laatst;
  const kopieer = () => navigator.clipboard?.writeText(promptLijst(iphone.url)).then(() => say("Prompt gekopieerd"), () => say("Kopiëren lukt niet"));
  return (
    <details className="rc-tekst bs-iphone"><summary>Gelijk met Herinneringen</summary>
      <p className={l && !l.ok ? "rc-fout" : "note"}>{l ? `Laatst van je iPhone, ${wanneer(l.at)}: ${l.melding}` : "Nog niet ingesteld. Met een automatisering lopen de lijsten gelijk zodra je Herinneringen opent of sluit, zonder de Home Assistant-app."}</p>
      <Steps steps={STAPPEN} />
      <button className="pill" onClick={kopieer}>Kopieer de prompt</button>
      <p className="note">In de prompt staat je eigen sleutel. Daarmee kan iemand deze lijst lezen en wijzigen, verder niets. Deel hem met niemand.</p>
    </details>
  );
}

function Rij({ x, af, b, haalWeg }) {
  const [t, setT] = useState(null); // tekst tijdens het wijzigen
  const bewaar = (e) => {
    e.preventDefault();
    const nieuw = t.trim();
    setT(null);
    if (nieuw && nieuw !== x.titel) b.hernoem(x, nieuw);
  };
  if (t != null) return (
    <li>
      <form className="bs-wijzig" onSubmit={bewaar}>
        <input autoFocus value={t} maxLength="200" onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setT(null)} aria-label={`${x.titel} wijzigen`} enterKeyHint="done" autoComplete="off" />
        <button className="pill">Bewaar</button>
      </form>
    </li>
  );
  return (
    <li className="bs-rij">
      <button className="tk-taak" role="checkbox" aria-checked={af} disabled={x.onderweg} onClick={() => b.zet(x, !af)}>
        <i aria-hidden="true">{af ? "✓" : ""}</i>
        <span><b>{x.titel}</b>{x.notitie && <small>{x.notitie}</small>}</span>
      </button>
      {!af && <button className="bs-weg" disabled={x.onderweg} aria-label={`Wijzig ${x.titel}`} onClick={() => setT(x.titel)}><Icon d={P.potlood} size={19} /></button>}
      <button className="bs-weg" disabled={x.onderweg} aria-label={`Verwijder ${x.titel}`} onClick={() => haalWeg(x)}>×</button>
    </li>
  );
}

export default function Boodschappen({ d, go }) {
  const b = useBoodschappen(d);
  const [v, setV] = useState("");
  const [net, setNet] = useState(null); // net verwijderd, om terug te zetten
  const vak = useRef(null);
  useEffect(() => {
    if (!net) return;
    const t = setTimeout(() => setNet(null), TERUG);
    return () => clearTimeout(t);
  }, [net]);
  if (!b.er) return (
    <div className="rc">
      <p className="rc-zin">{d.weg ? "Home Assistant is nu niet bereikbaar. Je lijst staat ook op je iPhone, in Herinneringen." : d.live ? "Je boodschappenlijst is nog niet gekoppeld." : "Je lijst komt uit Home Assistant. Zodra die verbonden is, staat hij hier."}</p>
      {d.live && !d.weg && <button className="pill" onClick={() => go("recepten", "instellen")}>Koppel je boodschappenlijst</button>}
    </div>
  );
  const voeg = (e) => {
    e.preventDefault();
    const t = v.trim();
    vak.current?.focus(); // toetsenbord blijft open voor de volgende
    if (!t) return;
    setV(""); setNet(null);
    b.voeg(t).then((ok) => { if (!ok) setV((nu) => nu || t); });
  };
  // Tik op iets van eerder: meteen op de lijst. Typ je, dan staan hier alleen de dingen die daarbij passen.
  const z = v.trim().toLowerCase();
  const eerder = (z ? b.eerder.filter((t) => t.toLowerCase().includes(z)) : b.eerder).slice(0, EERDER);
  const weer = (t) => { setV(""); setNet(null); b.voeg(t); };
  const vaak = eerder.length > 0 && <div role="group" className="bs-vaak" aria-label="Eerder gekocht"><h4>Eerder gekocht</h4><div className="rc-chips">{eerder.map((t) => <button key={t} onClick={() => weer(t)} aria-label={`${t} toevoegen`}>+ {t}</button>)}</div></div>;
  const haalWeg = async (x) => { setNet(x); if (!(await b.verwijder(x))) setNet((n) => (n === x ? null : n)); };
  return (
    <div className="rc">
      <form className="rc-voeg" onSubmit={voeg}>
        <input ref={vak} value={v} maxLength="200" onChange={(e) => setV(e.target.value)} aria-label="Boodschap toevoegen" placeholder="Bijv. melk" enterKeyHint="done" autoComplete="off" />
        <button className="pill">Voeg toe</button>
      </form>
      {z && vaak}
      {net && <div className="bs-terug" role="status"><span>{net.titel} verwijderd</span><button className="act-link" onClick={() => { b.voeg(net.titel); setNet(null); }}>Zet terug</button></div>}
      {b.fout && <p className="rc-fout" role="alert">{b.geladen ? `Bijwerken lukt niet: ${b.fout}` : b.fout}</p>}
      {!b.geladen && !b.fout && <p className="note">Boodschappen laden…</p>}
      {b.geladen && !b.open.length && <p className="rc-zin">{b.klaar.length ? "Alles is afgevinkt." : "Je lijst is leeg."}</p>}
      <div className="tk">
        {b.open.length > 0 && <ul aria-label="Nog te halen">{b.open.map((x) => <Rij key={x.uid} x={x} af={false} b={b} haalWeg={haalWeg} />)}</ul>}
        {b.klaar.length > 0 && <section aria-label="Afgevinkt"><h4>Afgevinkt</h4><ul>{b.klaar.map((x) => <Rij key={x.uid} x={x} af b={b} haalWeg={haalWeg} />)}</ul></section>}
      </div>
      {!z && vaak}
      <MetIphone iphone={b.iphone} say={d.say} />
      <details className="rc-tekst"><summary>Hoe werkt dit?</summary><p className="note">Dit is dezelfde lijst als Boodschappenlijst op je iPhone. Wat je hier wijzigt, staat daar zodra je Herinneringen opent, als je dat bij Gelijk met Herinneringen hebt ingesteld. Anders pas als je de Home Assistant-app opent. Tik op een regel om hem af te vinken, op het potlood om hem te wijzigen, op × om hem te verwijderen. Bij Eerder gekocht staat wat je al eens afvinkte, het vaakst bovenaan.</p></details>
    </div>
  );
}
