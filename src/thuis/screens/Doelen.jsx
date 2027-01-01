// Mijn doelen: huis per dag (zonder auto), altijd aan en gas per jaar. Vaste getallen die je zelf kiest.
// Op Stroom staan huis en altijd aan, op Gas het gasdoel; wijzigen doe je op beide plekken in hetzelfde formulier.
import { useMemo, useState } from "react";
import { euro, nf } from "../format.js";
import { standen, verloop } from "../verbruik.js";
import { useDoelen } from "../doelen.js";
import { DOELEN, leesDoel } from "../../../api/_lib/doelen.js";
import { BOUW, WONING } from "../../../api/_lib/gemiddelde.js";
import Uitklap from "./Uitklap.jsx";

const VELDEN = [["huis", "Huis, zonder auto", "kWh per dag"], ["sluip", "Altijd aan", "watt"], ["gas", "Gas", "m³ per jaar"], ["warm", "Gas in juli", "m³, dan gaat bijna alles naar warm water"]];

// Voorstel uit een link: #inzicht/zuinig/<base64url van {huis, sluip, gas, woning, bouw}>. Alleen geldige getallen komen erdoor
// en er wordt niets opgeslagen tot je op Opslaan tikt.
function leesVoorstel() {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return null;
    const o = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
    const goed = Object.keys(DOELEN).map((k) => [k, leesDoel(k, o[k])]).filter(([, r]) => r.ok && r.v != null).map(([k, r]) => [k, r.v]);
    if (Object.hasOwn(WONING, o.woning)) goed.push(["woning", o.woning]);
    if (Object.hasOwn(BOUW, o.bouw)) goed.push(["bouw", String(o.bouw)]);
    return goed.length ? Object.fromEntries(goed) : null;
  } catch { return null; }
}

// Hoeveel hoger of lager dan een week eerder, uit het verloop van dat cijfer.
function trend(punten, dec) {
  const nu = punten.at(-1), toen = punten.findLast((p) => nu && Date.parse(p.date) <= Date.parse(nu.date) - 7 * 86400000);
  if (nu?.lijn == null || toen?.lijn == null) return null;
  const d = nu.lijn - toen.lijn, t = nf(Math.abs(d), dec);
  return t === nf(0, dec) ? "gelijk aan een week eerder" : `${t} ${d < 0 ? "lager" : "hoger"} dan een week eerder`;
}

function Rij({ k, naam, s, doel, punten, voor, sinds }) {
  const { nu, dec } = s, kleur = k === "gas" ? " gas-staven" : "";
  if (nu == null) return <div className={`dl${kleur}`}><div className="dl-kop"><span>{naam}</span></div><p className="dl-sub"><span>{s.wacht}</span><span>doel {nf(doel, dec)} {s.eenheid}</span></p></div>;
  // Vergelijk wat er op het scherm staat, zodat 7,0 bij een doel van 7 ook gehaald is.
  const rond = Math.round(nu * 10 ** dec) / 10 ** dec, boven = rond - doel, klaar = boven <= 0;
  const max = Math.max(doel * 1.25, rond, voor || 0), pct = (x) => `${(x / max) * 100}%`;
  const geld = s.jaar ? boven * s.jaar : null, was = voor != null ? `was ${nf(voor, dec)} vóór ${sinds}` : trend(punten, dec);
  return (
    <div className={`dl${kleur}`}>
      <div className="dl-kop"><span>{naam}</span><b className="num">{s.circa ? "± " : ""}{nf(rond, dec)}<small> {s.eenheid}</small></b></div>
      <div className="dl-baan" role="img" aria-label={`${naam}: ${nf(rond, dec)} ${s.eenheid}, doel ${nf(doel, dec)}`}>
        <i className={klaar ? "ok" : ""} style={{ width: pct(rond) }} /><s style={{ left: pct(doel) }} />
      </div>
      <p className="dl-sub"><span>{was || s.hoe}</span><span>doel {nf(doel, dec)}</span></p>
      <p className={klaar ? "dl-klaar" : ""}>{klaar ? "✓ Doel gehaald" : <>Nog {nf(boven, dec)} {s.eenheid} eraf{geld >= 1 ? <>, dat scheelt tot <b>{euro(geld, 0)}</b> per jaar</> : ""}</>}</p>
    </div>
  );
}

function Formulier({ begin, voorstel, opslaan, sluit }) {
  const [f, setF] = useState(() => Object.fromEntries(VELDEN.map(([k]) => [k, begin?.[k] == null ? "" : String(begin[k]).replace(".", ",")])));
  const [woning, setWoning] = useState(begin?.woning || "alle");
  const [bouw, setBouw] = useState(begin?.bouw || "alle");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const bewaar = async (e) => {
    e.preventDefault();
    for (const [k, naam] of VELDEN) {
      const r = leesDoel(k, f[k]);
      if (!r.ok) return setFout(`${naam}: ${r.fout.toLowerCase()}`);
    }
    setBezig(true);
    setFout(null);
    try { await opslaan({ ...f, woning, bouw }); sluit(); } catch (err) { setFout(err.message); setBezig(false); }
  };
  return (
    <form className="dl-form" onSubmit={bewaar}>
      {voorstel && <p className="note"><b>Voorstel, nog niet opgeslagen.</b> Pas aan wat je wilt en tik op Opslaan.</p>}
      {VELDEN.map(([k, naam, eenheid]) => (
        <label key={k}><span>{naam}<small>{eenheid}</small></span><input className="set-in num" inputMode="decimal" value={f[k]} placeholder="geen" onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
      ))}
      <label className="breed"><span>Vergelijk met<small>gemiddelde voor 1 persoon</small></span><select className="set-in" value={woning} onChange={(e) => setWoning(e.target.value)}>{Object.entries(WONING).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="breed"><span>Bouwjaar</span><select className="set-in" value={bouw} onChange={(e) => setBouw(e.target.value)}>{["alle", ...Object.keys(BOUW).filter((k) => k !== "alle")].map((k) => <option key={k} value={k}>{BOUW[k]}</option>)}</select></label>
      {fout && <p className="dl-fout" role="alert">{fout}</p>}
      <div className="dl-kn"><button type="button" className="pill" onClick={sluit}>Annuleer</button><button className="pill on" disabled={bezig}>{bezig ? "Opslaan…" : "Opslaan"}</button></div>
    </form>
  );
}

export default function Doelen({ v, demo, tariffs, velden, pomp }) {
  const { doel, fout, opslaan } = useDoelen();
  const lijn = useMemo(() => verloop(v, doel?.warm), [v, doel?.warm]);
  const [voorstel, setVoorstel] = useState(leesVoorstel);
  const [bewerk, setBewerk] = useState(Boolean(voorstel));
  const rijen = VELDEN.filter(([k]) => velden.includes(k) && doel?.[k] != null);
  const sluit = () => {
    if (voorstel) { setVoorstel(null); history.replaceState(null, "", location.hash.split("/").slice(0, 2).join("/")); }
    setBewerk(false);
  };
  const s = standen(v, tariffs, doel?.warm);
  const sub = fout && !doel ? "Nu niet te laden" : !doel ? "Laden…" : rijen.length ? (demo ? "Tegen voorbeeldcijfers" : null) : "Nog geen doel ingesteld";
  return (
    <Uitklap titel={velden.length > 1 ? "Mijn doelen" : "Mijn doel"} open stil={!voorstel} sub={sub}>
      {bewerk && doel ? <Formulier begin={{ ...doel, ...voorstel }} voorstel={voorstel} opslaan={opslaan} sluit={sluit} /> : <>
        {fout && !doel && <p className="note">{fout}</p>}
        {rijen.map(([k, naam]) => <Rij key={k} k={k} naam={naam} s={s[k]} doel={doel[k]} punten={lijn[k]} voor={pomp?.[k]?.voor.v} sinds={pomp?.kort} />)}
        {doel && <button className="pill dl-wijzig" onClick={() => setBewerk(true)}>{rijen.length ? "Doel wijzigen" : "Doel instellen"}</button>}
        {rijen.length > 0 && (
          <details className="va-uitleg"><summary>Uitleg</summary>
            {velden.includes("huis") && <p className="note">De balk is je gemiddelde van nu, het streepje je doel. Het verloop per dag zie je in de staven bovenaan en bij Altijd aan, per nacht. Altijd aan zit ook in het huis: die twee bedragen tel je niet op. Ze gelden als je alles van het net haalt; met eigen zon scheelt het minder.</p>}
            {velden.includes("gas") && <p className="note">De balk is wat je per jaar lijkt te gebruiken, het streepje je doel. De app telt je gas op en kijkt hoe koud het die dagen was. Zo rekent hij uit wat je in een heel jaar met normaal weer gebruikt. Een koude week telt dus niet tegen je. {doel?.warm != null ? "Het deel warm water komt uit je gas in juli." : "Ongeveer een vijfde rekent hij als warm water, dat is een aanname. Vul bij Doel wijzigen je gas in juli in, dan rekent hij met jouw cijfer."} Hoe meer dagen gemeten, hoe beter het klopt.</p>}
          </details>
        )}
      </>}
    </Uitklap>
  );
}
