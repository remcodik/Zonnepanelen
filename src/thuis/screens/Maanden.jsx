// Waarde van de zon per maand: 2026 met salderen naast 2027 zonder, in twee tinten geel.
import { useState } from "react";
import Uitklap from "./Uitklap.jsx";
import Bars from "./Bars.jsx";
import { saldeerMaanden } from "../derive.js";
import { kwh, euro, nf } from "../format.js";
import { EIGEN_DEEL } from "../../calc.js";
import { eigenDeel, leesKwh } from "../../../api/_lib/jaarnota.js";
import { bewaarNota, useNota } from "../jaarnota.js";

// Voorstel uit een link: #inzicht/zon/<base64url van {af, terug}>. Er wordt niets opgeslagen tot je op Opslaan tikt.
function leesVoorstel() {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return null;
    const o = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/"))), af = leesKwh(o.af), terug = leesKwh(o.terug);
    return af.ok && terug.ok && terug.v != null ? { af: af.v, terug: terug.v } : null;
  } catch { return null; }
}

function Nota({ begin, voorstel, sluit }) {
  const [f, setF] = useState({ af: begin?.af ?? "", terug: begin?.terug ?? "" });
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const bewaar = async (e) => {
    e.preventDefault();
    const mis = [f.af, f.terug].map(leesKwh).find((r) => !r.ok);
    if (mis) return setFout(mis.fout);
    setBezig(true);
    setFout(null);
    try { await bewaarNota(f); sluit(); } catch (err) { setFout(err.message); setBezig(false); }
  };
  return (
    <form className="dl-form" onSubmit={bewaar}>
      <p className="note"><b>{voorstel ? "Voorstel, nog niet opgeslagen." : "Jaarafrekening 2026."}</b> {voorstel ? "Klopt het met je jaarafrekening van 2026? Tik dan op Opslaan." : "Hiermee rekent de app met wat je echt teruglevert."}</p>
      {[["af", "Afname"], ["terug", "Teruglevering"]].map(([k, l]) => (
        <label key={k}><span>{l}<small>kWh in 2026</small></span><input className="set-in num" inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
      ))}
      {fout && <p className="dl-fout" role="alert">{fout}</p>}
      <div className="dl-kn"><button type="button" className="pill" onClick={sluit}>Annuleer</button><button className="pill on" disabled={bezig}>{bezig ? "Opslaan…" : "Opslaan"}</button></div>
    </form>
  );
}

export default function Maanden({ s, tariffs }) {
  const nota = useNota();
  const [voorstel, setVoorstel] = useState(leesVoorstel);
  const [bewerk, setBewerk] = useState(Boolean(voorstel));
  const zon26 = s.all.reduce((a, x) => a + (x.date.startsWith("2026") ? x.wh : 0), 0) / 1000;
  const echt = eigenDeel(nota, zon26), deel = echt ?? EIGEN_DEEL;
  const r = saldeerMaanden(s, tariffs, deel);
  if (!r.length) return null;
  const som = (k) => (r.every((x) => x[k] != null) ? r.reduce((a, x) => a + x[k], 0) : null);
  const met = som("met"), zonder = som("zonder"), gok = r.some((x) => x.geschat);
  const sluit = () => {
    if (voorstel) { setVoorstel(null); history.replaceState(null, "", "#inzicht/zon"); }
    setBewerk(false);
  };
  return (
    <Uitklap titel="Waarde per maand" open={Boolean(voorstel)} sub={met == null || zonder == null ? "Met en zonder salderen" : `2026 ± ${euro(met, 0)}, 2027 ± ${euro(zonder, 0)}`}>
      {bewerk && <Nota begin={voorstel || nota} voorstel={voorstel} sluit={sluit} />}
      {met == null || zonder == null ? <p className="note">Vul bij Instellingen je tarieven voor 2026 en vanaf 1 januari 2027 in, dan zie je hier de bedragen.</p> : (
        <div className="mnd2">
          <Bars maat={(v) => euro(v, 0)} fmt={(v) => euro(v, 0)} begin={`2026-${s.today.slice(5, 7)}`}
            bel={(b) => `${euro(b.prev, 0)} → ${euro(b.value, 0)}`}
            bars={r.map((x) => ({ key: x.ym, label: x.kort, title: x.naam, prev: x.met, value: x.zonder, sub: x.geschat ? `${kwh(x.wh26, 0)} kWh zon` : `${kwh(x.wh26, 0)} en ${kwh(x.wh27, 0)} kWh zon` }))} />
          <div className="legend">
            <span><i className="gf-vorig" />2026, met salderen</span>
            <span><i className="nieuw" />2027, zonder{gok ? " (schatting)" : ""}</span>
          </div>
          <details className="va-uitleg"><summary>Uitleg</summary>
            <p className="note">
              {gok && "Voor maanden van 2027 die nog niet voorbij zijn, rekent de app met de zon van dezelfde maand in 2026. "}
              {echt != null ? `Volgens je jaarafrekening gebruikte je in 2026 ${nf(deel * 100, 0)}% van je zon direct zelf en leverde je de rest terug.` : `De app neemt aan dat je ${nf(deel * 100, 0)}% van je zon direct zelf gebruikt. Vul je jaarafrekening in, dan rekent hij met jouw cijfer.`}
              {" "}Dat deel is voor elke maand gelijk genomen. Zelf gebruikte zon bespaart je stroomtarief. Teruggeleverde zon telt na aftrek van terugleverkosten.
            </p>
          </details>
        </div>
      )}
      {!bewerk && <button className="pill dl-wijzig" onClick={() => setBewerk(true)}>{nota?.terug != null ? "Jaarafrekening wijzigen" : "Jaarafrekening invullen"}</button>}
    </Uitklap>
  );
}
