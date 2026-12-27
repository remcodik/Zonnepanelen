// Wat laden oplevert: zon en net apart, met de vergoeding van het werk. Twee uitkomsten:
// "over" (zon is gratis) en "netto" (min wat die zon anders had opgebracht).
import { useState } from "react";
import { euro, nf, nlDate } from "../format.js";
import { opbrengst } from "../sessies.js";
import { Maatlijn } from "../viz.jsx";
import { tariffFor, zonWaarde, SALDERING_END } from "../../calc.js";

const MAAND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const min = (v) => (v == null ? "–" : v < 0 ? `−${euro(-v)}` : euro(v));
const af = (v) => min(v ? -v : v);
const kleur = (v) => ({ color: v < -0.005 ? "var(--bad)" : "var(--good)" });
const naam = (k) => (k.length === 4 ? k : `${MAAND[+k.slice(5) - 1]} ${k.slice(0, 4)}`);

// Tabel zon / net / samen voor een lijst sessies (uit enrich()).
export function Verdeling({ list, go }) {
  const o = opbrengst(list);
  if (!list.length) return null;
  const na = list.some((s) => s.day >= SALDERING_END), voor = list.some((s) => s.day < SALDERING_END);
  const tarief = <button className="act-link" onClick={() => go("instellingen", "tarieven")}>Tarieven invullen ›</button>;
  if (!o) return <p className="note">Voor deze periode staan er nog geen tarieven in de app. {tarief}</p>;
  const rij = (l, c, kwh, verg, kost, over) => (
    <div className="ob-rij"><span><i style={{ background: c }} />{l}<small>{nf(kwh, 0)} kWh</small></span><span className="num">{euro(verg)}</span><span className="num">{kost}</span><b className="num">{min(over)}</b></div>
  );
  return (
    <div className="ob">
      <div className="ob-rij kop"><span /><span>vergoed</span><span>kost</span><span>over</span></div>
      {rij("Zon", "var(--sunf)", o.zon, o.zonVergoed, "gratis", o.zonVergoed)}
      {rij("Net", "var(--car)", o.net, o.netVergoed, euro(o.netKost), o.netVergoed - o.netKost)}
      <div className="ob-som"><span>Over, met zon als gratis</span><b className="num" style={kleur(o.over)}>{min(o.over)}</b></div>
      <div className="ob-som licht"><span>{na && voor ? "Had je zon anders opgebracht" : na ? "Had je zon bij terugleveren opgebracht" : "Had je zon met salderen opgebracht"}</span><span className="num">{af(o.gemist)}</span></div>
      <div className="ob-som"><span>Netto verdiend</span><b className="num" style={o.netto == null ? null : kleur(o.netto)}>{o.netto == null ? "onbekend" : min(o.netto)}</b></div>
      {o.mist > 0 && <p className="note">{o.mist} van de {list.length} laadbeurten tellen niet mee, want daar mist een tarief. {tarief}</p>}
      {o.gemist == null && <p className="note">Het teruglevertarief vanaf 1 januari 2027 is nog niet ingevuld. Daarom is netto onbekend. {tarief}</p>}
    </div>
  );
}

// Wat er per 2027 verandert, per kWh. Alleen zolang salderen nog geldt.
function Straks({ tariffs, go }) {
  const nu = tariffFor(tariffs, nlDate()), straks = tariffFor(tariffs, SALDERING_END);
  if (nlDate() >= SALDERING_END || nu?.laad == null) return null;
  const a = zonWaarde(nu, nlDate()), b = zonWaarde(straks, SALDERING_END);
  if (b == null) return <p className="note"><b>Vanaf 2027</b> stopt salderen. Je teruglevertarief vanaf 1 januari 2027 is nog leeg. Zonder dat tarief blijft netto vanaf dan onbekend. <button className="act-link" onClick={() => go("instellingen", "tarieven")}>Invullen ›</button></p>;
  if (a == null || straks.laad == null) return null;
  return <p className="note"><b>Vanaf 2027</b> houd je netto {min(straks.laad - b)} over per kWh zon in de auto. Nu is dat {min(nu.laad - a)}: een kWh zon levert met salderen {euro(a)} op{nu.kost ? ", na aftrek van terugleverkosten" : ""}.</p>;
}

function maanden(n) {
  const [y, m] = nlDate().split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - n + i, 15)).toISOString().slice(0, 7));
}

export default function Opbrengst({ d, list, demo, go }) {
  const [jaar, setJaar] = useState(false);
  const [gekozen, setGekozen] = useState(null);
  const tariffs = d.settings?.tariffs;
  const kop = <span className="mute" style={{ fontSize: 14 }}>Wat laden oplevert{demo ? " · voorbeeld" : ""}</span>;
  if (!list.length) return <div className="card ob-kaart">{kop}<p className="note">Nog geen laadsessies.</p></div>;
  const keys = jaar ? [...new Set(list.map((s) => s.day.slice(0, 4)))].sort() : maanden(12);
  const groep = keys.map((k) => ({ k, items: list.filter((s) => s.day.startsWith(k)) }))
    .map((g) => ({ ...g, kwh: g.items.reduce((n, s) => n + s.kwh, 0), sun: g.items.reduce((n, s) => n + (s.sun || 0), 0) }));
  const sel = groep.find((g) => g.k === gekozen) || [...groep].reverse().find((g) => g.items.length) || groep.at(-1);
  const max = Math.max(1, ...groep.map((g) => g.kwh));
  const o = opbrengst(sel.items);
  return (
    <div className="card ob-kaart">
      {kop}
      <h2 className="h2b">{o ? <>{min(o.over)} over in {naam(sel.k)}</> : sel.items.length ? `${nf(sel.kwh, 0)} kWh in ${naam(sel.k)}` : `Niet geladen in ${naam(sel.k)}`}</h2>
      <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={!jaar} onClick={() => { setJaar(false); setGekozen(null); }}>Per maand</button>
        <button aria-pressed={jaar} onClick={() => { setJaar(true); setGekozen(null); }}>Per jaar</button>
      </div>
      <div className="ob-staven" role="group" aria-label="Kies een periode">
        <Maatlijn max={max} eenheid="kWh" onder={25} />
        {groep.map((g) => (
          <button key={g.k} aria-pressed={g === sel} aria-label={`${naam(g.k)}: ${nf(g.kwh, 0)} kWh, waarvan ${nf(g.sun, 0)} zon`} onClick={() => setGekozen(g.k)}>
            <span><i style={{ height: `${((g.kwh - g.sun) / max) * 100}%`, background: "var(--car)" }} /><i style={{ height: `${(g.sun / max) * 100}%`, background: "var(--sunf)" }} /></span>
            <em>{jaar ? g.k : MAAND[+g.k.slice(5) - 1][0]}</em>
          </button>
        ))}
      </div>
      <div className="legend"><span><i style={{ background: "var(--sunf)" }} />kWh zon</span><span><i style={{ background: "var(--car)" }} />kWh net</span></div>
      <Verdeling list={sel.items} go={go} />
      <Straks tariffs={tariffs} go={go} />
      <Herkomst list={sel.items} demo={demo} />
    </div>
  );
}

export function Herkomst({ list, demo }) {
  if (demo) return <p className="note">Dit zijn voorbeeldbeurten met je eigen tarieven. Ze verdwijnen zodra je echte laadsessies inleest.</p>;
  if (list.some((s) => s.sunQ !== "gemeten")) return <p className="note">Het deel zon is (deels) geschat uit je dagopbrengst en een gemiddeld huis. Het wordt gemeten zodra Home Assistant de meter uitleest.</p>;
  return list.length ? <p className="note">Zon en net zijn per uur gemeten met je slimme meter. Je huis gaat voor, wat overblijft gaat naar de auto.</p> : null;
}
