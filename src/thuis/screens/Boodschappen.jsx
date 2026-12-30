// Huis > Boodschappen (#huis/boodschappen): zien, toevoegen, wijzigen, afvinken en verwijderen.
import { useEffect, useRef, useState } from "react";
import { useBoodschappen } from "../boodschappen.js";
import { Icon, P } from "../icons.jsx";

const EERDER = 8; // zoveel eerder gekochte dingen staan er klaar; typen zoekt in alle
const TERUG = 8000; // zo lang kun je iets terugzetten; daarna verdwijnt de balk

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
      <details className="rc-tekst"><summary>Hoe werkt dit?</summary><p className="note">Dit is dezelfde lijst als Boodschappenlijst op je iPhone. Wat je hier wijzigt, staat daar zodra de Home Assistant-app op je iPhone bijwerkt. Dat gaat niet altijd meteen; die app openen helpt. Tik op een regel om hem af te vinken, op het potlood om hem te wijzigen, op × om hem te verwijderen. Bij Eerder gekocht staat wat je al eens afvinkte, het vaakst bovenaan.</p></details>
    </div>
  );
}
