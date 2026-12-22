// Zon in jaren en maanden: alle jaren naast elkaar tot en met vandaag, en per maand
// de opbrengst met de waarde in euro. Plus de waarschuwing als de opbrengst niet klopt.
import { useState } from "react";
import { zonJaren, zonMaanden } from "../derive.js";
import { kwh, euro } from "../format.js";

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
    <div className="card zj">
      <h2 className="h2b zj-kop">{kop}</h2>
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
              <span className="zj-balk"><i style={{ width: `${(x.wh / max) * 100}%`, background: x === nu ? "var(--sunf)" : "var(--bar)" }} /></span>
              <b className="num">{kwh(x.wh, 0)} kWh</b>
              <span className="mute">{x === nu ? "tot nu" : x.vanaf ? `gemeten vanaf ${kort(x.vanaf)}` : `${heel ? "heel jaar" : "hele maand"} ${kwh(x.totaal, 0)}`}</span>
              {p != null && <span className="zj-pct" style={{ color: p < 0 ? "var(--bad)" : "var(--good)" }}>{p === 0 ? "gelijk" : `nu ${Math.abs(p)}% ${p < 0 ? "minder" : "meer"}`}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Maanden({ s, tariffs }) {
  const r = zonMaanden(s, tariffs);
  if (!r.length) return null;
  const max = Math.max(1, ...r.map((x) => x.wh));
  const eur = r.reduce((a, x) => a + (x.eur || 0), 0), met = r.filter((x) => x.eur != null).length;
  const deels = r.some((x) => x.deels), na = r.some((x) => x.bovengrens);
  return (
    <div className="card zj">
      <h2 className="h2b zj-kop">{met ? `≈ ${euro(eur, 0)} aan zonnestroom in ${met} ${met === 1 ? "maand" : "maanden"}` : "Opbrengst per maand"}</h2>
      <div>
        {r.map((x) => (
          <div key={x.ym} className="zj-rij mnd">
            <span>{maand(x.ym)} <span className="mute">{x.ym.slice(0, 4)}</span></span>
            <span className="zj-balk"><i style={{ width: `${(x.wh / max) * 100}%`, background: "var(--sunf)", opacity: x.ym === s.today.slice(0, 7) ? 0.6 : 1 }} /></span>
            <span className="num">{kwh(x.wh, 0)} kWh</span>
            <b className="num">{x.eur == null ? "–" : `${euro(x.eur, 0)}${x.deels ? "*" : ""}`}</b>
          </div>
        ))}
      </div>
      <p className="note">
        {met ? "Elke kWh tegen je stroomtarief van die dag." : "Vul je stroomtarief in bij Instellingen, dan zie je hier ook euro's."}
        {deels && " * Niet elke dag van die maand heeft een tarief."}
        {na && " Vanaf 2027 is dit het maximum, omdat salderen dan stopt."}
      </p>
    </div>
  );
}
