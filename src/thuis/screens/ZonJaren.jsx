// Zon in jaren: alle jaren naast elkaar tot en met vandaag. Plus de waarschuwing als de opbrengst niet klopt.
import { useState } from "react";
import Uitklap from "./Uitklap.jsx";
import { zonJaren } from "../derive.js";
import { kwh } from "../format.js";

const MAAND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const maand = (ym) => MAAND[Number(ym.slice(5, 7)) - 1];
const kort = (iso) => `${Number(iso.slice(8))} ${maand(iso)}`;

export function zonMelding(a) {
  if (!a) return null;
  if (a.reason === "status") return `Enphase meldt de status "${a.status}". Kijk in de Enphase-app wat er is.`;
  if (a.reason === "geen data") return `Geen opbrengst binnen van gisteren (${kort(a.date)}). Is de Envoy nog online?`;
  return `Gisteren maar ${kwh(a.wh)} kWh, normaal rond ${kwh(a.median_wh)} kWh. Storing, sneeuw of Envoy offline?`;
}

export function Jaren({ s }) {
  const [heel, setHeel] = useState(false);
  const r = zonJaren(s, heel ? "jaar" : "maand");
  if (r.length < 2) return null;
  const nu = r[0], max = Math.max(1, ...r.map((x) => x.wh));
  const vol = r.filter((x) => !x.vanaf);
  const plek = [...vol].sort((a, b) => b.wh - a.wh).indexOf(nu) + 1;
  const wat = heel ? s.year : `${maand(s.today)} ${s.year}`;
  const kop = vol.length < 2 ? `${wat}: ${kwh(nu.wh, 0)} kWh tot nu` : plek === 1 ? `${wat} is de beste van ${vol.length} jaren` : plek === vol.length ? `${wat} is de laagste van ${vol.length} jaren` : `${wat} staat op plek ${plek} van ${vol.length} jaren`;
  return (
    <Uitklap titel="Naast eerdere jaren" sub={kop[0].toUpperCase() + kop.slice(1)}>
      <div className="seg" role="group" aria-label="Vergelijk" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={!heel} onClick={() => setHeel(false)}>Deze maand</button>
        <button aria-pressed={heel} onClick={() => setHeel(true)}>Heel het jaar</button>
      </div>
      <p className="note">Elk jaar tot en met {kort(s.today)}, dus eerlijk naast elkaar.</p>
      <div>
        {r.map((x) => {
          const p = x === nu || x.vanaf || !x.wh ? null : Math.round(((nu.wh - x.wh) / x.wh) * 100);
          return (
            <div key={x.year} className="zj-rij">
              <b>{x.year}</b>
              <span className="zj-balk"><i className={x === nu ? undefined : "oud"} style={{ width: `${(x.wh / max) * 100}%` }} /></span>
              <b className="num">{kwh(x.wh, 0)} kWh</b>
              <span className="mute">{x === nu ? "tot nu" : x.vanaf ? `gemeten vanaf ${kort(x.vanaf)}` : `${heel ? "heel jaar" : "hele maand"} ${kwh(x.totaal, 0)}`}</span>
              {p != null && <span className="zj-pct" style={{ color: p < 0 ? "var(--bad)" : "var(--good)" }}>{p === 0 ? "gelijk" : `nu ${Math.abs(p)}% ${p < 0 ? "minder" : "meer"}`}</span>}
            </div>
          );
        })}
      </div>
    </Uitklap>
  );
}
