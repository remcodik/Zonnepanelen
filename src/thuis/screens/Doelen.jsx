// Mijn doelen: huis per dag (zonder auto), altijd aan en gas per jaar. Vaste getallen die je zelf kiest.
// Op Stroom staan huis en altijd aan, op Gas het gasdoel; wijzigen doe je op beide plekken in hetzelfde formulier.
import { useEffect, useState } from "react";
import { getJson, postJson } from "../api.js";
import { euro, nf, nlDate } from "../format.js";
import { tariffFor } from "../../calc.js";
import { besparing, sluipNu, som } from "../verbruik.js";
import { DOELEN, leesDoel, gasPrognose } from "../../../api/_lib/doelen.js";
import Uitklap from "./Uitklap.jsx";

const VELDEN = [["huis", "Huis, zonder auto", "kWh per dag"], ["sluip", "Altijd aan", "watt"], ["gas", "Gas", "m³ per jaar"]];

// Voorstel uit een link: #inzicht/zuinig/<base64url van {huis, sluip, gas}>. Alleen geldige getallen komen erdoor
// en er wordt niets opgeslagen tot je op Opslaan tikt.
function leesVoorstel() {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return null;
    const o = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
    const goed = Object.keys(DOELEN).map((k) => [k, leesDoel(k, o[k])]).filter(([, r]) => r.ok && r.v != null).map(([k, r]) => [k, r.v]);
    return goed.length ? Object.fromEntries(goed) : null;
  } catch { return null; }
}

let bewaard = null; // laatst opgehaald, zodat wisselen tussen Stroom en Gas niet knippert
function useDoelen() {
  const [doel, setDoel] = useState(bewaard);
  const [fout, setFout] = useState(null);
  useEffect(() => {
    let weg = false;
    getJson("/api/thuis/doelen").then((r) => { bewaard = r; if (!weg) setDoel(r); }).catch((e) => !weg && setFout(e.message));
    return () => { weg = true; };
  }, []);
  const opslaan = async (v) => { const r = await postJson("/api/thuis/doelen", v); bewaard = r; setDoel(r); setFout(null); };
  return { doel, fout, opslaan };
}

// Per doel: hoe sta je ervoor. nu = null zolang er te weinig gemeten is, dan zegt `wacht` wat er nog nodig is.
function standen(v, tariffs) {
  const vol = v.dagen.filter((d) => d.vol).slice(-7), stroom = besparing(tariffs), gasPrijs = tariffFor(tariffs, nlDate())?.gas;
  const g = gasPrognose(v.gas?.dagen || []);
  const dagen = (n) => `${n} ${n === 1 ? "dag" : "dagen"}`;
  return {
    huis: { nu: vol.length ? som(vol, (d) => d.huis) / vol.length : null, dec: 1, eenheid: "kWh per dag", wacht: "Er is nog geen hele dag gemeten", hoe: vol.length === 1 ? "laatste hele dag" : `gemiddeld over ${vol.length} hele dagen`, jaar: stroom && 365 * stroom },
    sluip: { nu: sluipNu(v.dagen), dec: 0, eenheid: "W", wacht: "Er is nog geen nacht gemeten", hoe: "normale nacht", jaar: stroom && 8.76 * stroom },
    gas: { nu: g.jaar ?? null, dec: 0, eenheid: "m³ per jaar", circa: true, wacht: `Nog ${dagen(g.nodig)} meten`, hoe: `verwacht, uit ${dagen(g.n)}`, jaar: gasPrijs },
  };
}

function Rij({ naam, s, doel }) {
  const { nu, dec } = s;
  if (nu == null) return <div className="dl"><div className="dl-kop"><span>{naam}</span></div><p className="dl-sub"><span>{s.wacht}</span><span>doel {nf(doel, dec)} {s.eenheid}</span></p></div>;
  // Vergelijk wat er op het scherm staat, zodat 7,0 bij een doel van 7 ook gehaald is.
  const rond = Math.round(nu * 10 ** dec) / 10 ** dec, boven = rond - doel, klaar = boven <= 0;
  const max = Math.max(doel * 1.25, rond), pct = (x) => `${(x / max) * 100}%`;
  const geld = s.jaar ? boven * s.jaar : null;
  return (
    <div className="dl">
      <div className="dl-kop"><span>{naam}</span><b className="num">{s.circa ? "± " : ""}{nf(rond, dec)}<small> {s.eenheid}</small></b></div>
      <div className="dl-baan" role="img" aria-label={`${naam}: ${nf(rond, dec)} ${s.eenheid}, doel ${nf(doel, dec)}`}>
        <i className={klaar ? "ok" : ""} style={{ width: pct(rond) }} /><s style={{ left: pct(doel) }} />
      </div>
      <p className="dl-sub"><span>{s.hoe}</span><span>doel {nf(doel, dec)}</span></p>
      <p className={klaar ? "dl-klaar" : ""}>{klaar ? "✓ Doel gehaald" : <>Nog {nf(boven, dec)} {s.eenheid} eraf{geld >= 1 ? <>, dat scheelt tot <b>{euro(geld, 0)}</b> per jaar</> : ""}</>}</p>
    </div>
  );
}

function Formulier({ begin, voorstel, opslaan, sluit }) {
  const [f, setF] = useState(() => Object.fromEntries(VELDEN.map(([k]) => [k, begin?.[k] == null ? "" : String(begin[k]).replace(".", ",")])));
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
    try { await opslaan(f); sluit(); } catch (err) { setFout(err.message); setBezig(false); }
  };
  return (
    <form className="dl-form" onSubmit={bewaar}>
      {voorstel && <p className="note"><b>Voorstel, nog niet opgeslagen.</b> Pas aan wat je wilt en tik op Opslaan.</p>}
      {VELDEN.map(([k, naam, eenheid]) => (
        <label key={k}><span>{naam}<small>{eenheid}</small></span><input className="set-in num" inputMode="decimal" value={f[k]} placeholder="geen" onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
      ))}
      {fout && <p className="dl-fout" role="alert">{fout}</p>}
      <div className="dl-kn"><button type="button" className="pill" onClick={sluit}>Annuleer</button><button className="pill on" disabled={bezig}>{bezig ? "Opslaan…" : "Opslaan"}</button></div>
    </form>
  );
}

export default function Doelen({ v, demo, tariffs, velden }) {
  const { doel, fout, opslaan } = useDoelen();
  const [voorstel, setVoorstel] = useState(leesVoorstel);
  const [bewerk, setBewerk] = useState(Boolean(voorstel));
  const rijen = VELDEN.filter(([k]) => velden.includes(k) && doel?.[k] != null);
  const sluit = () => {
    if (voorstel) { setVoorstel(null); history.replaceState(null, "", location.hash.split("/").slice(0, 2).join("/")); }
    setBewerk(false);
  };
  const s = standen(v, tariffs);
  const sub = fout && !doel ? "Nu niet te laden" : !doel ? "Laden…" : rijen.length ? (demo ? "Tegen voorbeeldcijfers" : null) : "Nog geen doel ingesteld";
  return (
    <Uitklap titel={velden.length > 1 ? "Mijn doelen" : "Mijn doel"} open stil={!voorstel} sub={sub}>
      {bewerk && doel ? <Formulier begin={{ ...doel, ...voorstel }} voorstel={voorstel} opslaan={opslaan} sluit={sluit} /> : <>
        {fout && !doel && <p className="note">{fout}</p>}
        {rijen.map(([k, naam]) => <Rij key={k} naam={naam} s={s[k]} doel={doel[k]} />)}
        {doel && <button className="pill dl-wijzig" onClick={() => setBewerk(true)}>{rijen.length ? "Doel wijzigen" : "Doel instellen"}</button>}
        {rijen.length > 0 && (
          <details className="va-uitleg"><summary>Uitleg</summary>
            {velden.includes("huis") && <p className="note">Het streepje is je doel. Altijd aan zit ook in het huis: die twee bedragen tel je niet op. Ze gelden als je alles van het net haalt; met eigen zon scheelt het minder.</p>}
            {velden.includes("gas") && <p className="note">Het streepje is je doel. De app telt je gas op en kijkt hoe koud het die dagen was. Zo rekent hij uit wat je in een heel jaar met normaal weer gebruikt. Een koude week telt dus niet tegen je. Ongeveer een vijfde rekent hij als warm water, dat is een aanname. Hoe meer dagen gemeten, hoe beter het klopt.</p>}
          </details>
        )}
      </>}
    </Uitklap>
  );
}
