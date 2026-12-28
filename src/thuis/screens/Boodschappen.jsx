// Huis > Boodschappen (#huis/boodschappen): zien, toevoegen, afvinken en verwijderen.
import { useRef, useState } from "react";
import { useBoodschappen } from "../boodschappen.js";

function Rij({ x, af, b, haalWeg }) {
  return (
    <li>
      <button className="tk-taak" role="checkbox" aria-checked={af} disabled={x.onderweg} onClick={() => b.zet(x, !af)}>
        <i aria-hidden="true">{af ? "✓" : ""}</i>
        <span><b>{x.titel}</b>{x.notitie && <small>{x.notitie}</small>}</span>
      </button>
      <button className="bs-weg" disabled={x.onderweg} aria-label={`Verwijder ${x.titel}`} onClick={() => haalWeg(x)}>×</button>
    </li>
  );
}

export default function Boodschappen({ d, go }) {
  const b = useBoodschappen(d);
  const [v, setV] = useState("");
  const [net, setNet] = useState(null); // net verwijderd, om terug te zetten
  const vak = useRef(null);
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
  const haalWeg = async (x) => { setNet(x); if (!(await b.verwijder(x))) setNet((n) => (n === x ? null : n)); };
  return (
    <div className="rc">
      <form className="rc-voeg" onSubmit={voeg}>
        <input ref={vak} value={v} maxLength="200" onChange={(e) => setV(e.target.value)} aria-label="Boodschap toevoegen" placeholder="Bijv. melk" enterKeyHint="done" autoComplete="off" />
        <button className="pill">Voeg toe</button>
      </form>
      {net && <div className="bs-terug" role="status"><span>{net.titel} verwijderd</span><button className="act-link" onClick={() => { b.voeg(net.titel); setNet(null); }}>Zet terug</button></div>}
      {b.fout && <p className="rc-fout" role="alert">{b.geladen ? `Bijwerken lukt niet: ${b.fout}` : b.fout}</p>}
      {!b.geladen && !b.fout && <p className="note">Boodschappen laden…</p>}
      {b.geladen && !b.open.length && <p className="rc-zin">{b.klaar.length ? "Alles is afgevinkt." : "Je lijst is leeg."}</p>}
      <div className="tk">
        {b.open.length > 0 && <ul aria-label="Nog te halen">{b.open.map((x) => <Rij key={x.uid} x={x} af={false} b={b} haalWeg={haalWeg} />)}</ul>}
        {b.klaar.length > 0 && <section aria-label="Afgevinkt"><h4>Afgevinkt</h4><ul>{b.klaar.map((x) => <Rij key={x.uid} x={x} af b={b} haalWeg={haalWeg} />)}</ul></section>}
      </div>
      <details className="rc-tekst"><summary>Hoe werkt dit?</summary><p className="note">Dit is dezelfde lijst als Boodschappenlijst op je iPhone. Wat je hier wijzigt, staat daar zodra de Home Assistant-app op je iPhone bijwerkt. Dat gaat niet altijd meteen; die app openen helpt. Tik op een regel om hem af te vinken, op × om hem te verwijderen.</p></details>
    </div>
  );
}
