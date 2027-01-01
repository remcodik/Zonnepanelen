// Auto > Laden: hoe ver je komt bij welke buitentemperatuur. Rekenwerk in ../bereik.js.
import { useEffect, useMemo, useRef, useState } from "react";
import { getJson } from "../api.js";
import { nf, nlDate, addDays, time } from "../format.js";
import { bereikLijn, T_MIN, T_MAX } from "../bereik.js";
import { Gloei, Verloop } from "../grafiek.jsx";
import Uitklap from "./Uitklap.jsx";

const B = 335, H = 214, L = 34, R = 325, O = 184, TOP = 14;
const X = (t) => L + ((Math.max(T_MIN, Math.min(T_MAX, t)) - T_MIN) / (T_MAX - T_MIN)) * (R - L);
const graad = (t) => `${nf(Math.round(t) || 0)} °C`;
const tien = (km) => Math.round(km / 5) * 5;

export default function Bereik({ d, ctx }) {
  const [data, setData] = useState(null);
  const [kies, setKies] = useState(null);
  const vak = useRef();
  useEffect(() => { let weg = false; getJson("/api/thuis/bereik").then((r) => !weg && setData(r)).catch(() => !weg && setData({ ritten: [], temp: null })); return () => { weg = true; }; }, []);
  const ritten = useMemo(() => data?.ritten || [], [data]);
  const lijn = useMemo(() => bereikLijn(ritten), [ritten]);
  if (!data) return null;

  const nu = data.temp?.nu ?? null, limiet = d.car.target || 80;
  const vertrek = ctx.departure && data.temp?.uren.find(([t]) => ctx.departure >= t && ctx.departure < t + 3600000);
  const dag = vertrek && (nlDate(ctx.departure) === nlDate() ? "Vandaag" : nlDate(ctx.departure) === addDays(nlDate(), 1) ? "Morgen" : "Vertrek");
  const t = kies ?? nu ?? 10, vol = lijn.km(t), minder = Math.round((1 - vol / lijn.km(20)) * 100);

  const punten = ritten.slice(-80).map((r) => ({ ...r, vol: (r.km / r.pct) * 100 }));
  const alle = [lijn.km(T_MIN), lijn.km(T_MAX), ...punten.map((p) => p.vol)];
  const y0 = Math.floor((Math.min(...alle) - 15) / 50) * 50, y1 = Math.ceil((Math.max(...alle) + 10) / 50) * 50;
  const Y = (km) => O - ((km - y0) / (y1 - y0)) * (O - TOP);
  const stap = y1 - y0 > 250 ? 100 : 50, streep = [];
  for (let k = Math.ceil(y0 / stap) * stap; k <= y1; k += stap) streep.push(k);
  const pad = Array.from({ length: T_MAX - T_MIN + 1 }, (_, i) => T_MIN + i).map((q, i) => `${i ? "L" : "M"}${X(q).toFixed(1)} ${Y(lijn.km(q)).toFixed(1)}`).join(" ");

  const zet = (e) => { const r = vak.current.getBoundingClientRect(); setKies(Math.max(T_MIN, Math.min(T_MAX, Math.round(T_MIN + ((((e.clientX - r.left) / r.width) * B - L) / (R - L)) * (T_MAX - T_MIN))))); };
  const toets = (e) => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); setKies(Math.max(T_MIN, Math.min(T_MAX, Math.round(t) + s))); } };
  const bron = !ritten.length ? "schatting" : lijn.eigen < 0.5 ? "deels gemeten" : "vooral gemeten";
  const vakje = (naam, q) => <div key={naam}><span>{naam}</span><b className="num">{tien(lijn.km(q, limiet))} km</b><small>{graad(q)}</small></div>;

  return (
    <Uitklap titel="Bereik en temperatuur" open stil sub={`10 graden kouder kost ±${tien(lijn.km(10) - lijn.km(0))} km · ${bron}`}>
      <div className="va-regel"><span>{kies == null && nu != null ? `Nu, ${graad(t)}` : `Bij ${graad(t)}`}{kies != null && nu != null && <button className="br-nu" onClick={() => setKies(null)}>Terug naar nu</button>}</span><b className="num groot">{tien(vol)} km</b><small>volle accu</small></div>
      <svg ref={vak} className="br-svg" width="100%" viewBox={`0 0 ${B} ${H}`} role="slider" tabIndex={0} aria-label="Buitentemperatuur" aria-valuemin={T_MIN} aria-valuemax={T_MAX} aria-valuenow={Math.round(t)} aria-valuetext={`${graad(t)}, ongeveer ${tien(vol)} km met een volle accu`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); zet(e); }} onPointerMove={(e) => e.buttons && zet(e)} onKeyDown={toets}>
        <Verloop id="br" w={B} h={O} top={TOP} />
        {streep.map((k) => <g key={k}><path d={`M${L} ${Y(k)} H${R}`} style={{ stroke: "color-mix(in srgb,var(--ink) 11%,transparent)" }} /><text x={L - 6} y={Y(k) + 4} textAnchor="end">{k}</text></g>)}
        {[-10, 0, 10, 20].map((q) => <text key={q} x={X(q)} y={O + 20} textAnchor="middle">{q}°</text>)}
        {punten.map((p) => <circle key={p.start} cx={X(p.temp)} cy={Y(p.vol)} r="4" style={{ fill: "var(--grid)", stroke: "var(--bg)" }} strokeWidth="1.5"><title>{`${graad(p.temp)}: ${p.km} km op ${nf(p.pct)}%`}</title></circle>)}
        <path d={`${pad}V${O}H${X(T_MIN)}Z`} fill="url(#br-v)" opacity=".7" />
        <g opacity={ritten.length ? 1 : 0.65}><Gloei id="br" d={pad} /></g>
        <circle className="halo" cx={X(t)} cy={Y(vol)} r="14" />
        <circle className="punt" cx={X(t)} cy={Y(vol)} r="7" />
      </svg>
      <p className="note br-legenda"><span><i className="lijn" />{ritten.length ? "Schatting en metingen samen" : "Schatting"}</span>{ritten.length > 0 && <span><i className="stip" />Zelf gereden</span>}</p>
      <p className="note">{minder > 0 ? `Bij ${graad(t)} kom je ${minder}% minder ver dan bij 20 °C. ` : ""}Met de accu op {limiet}%, je laadlimiet:</p>
      <div className="hz-drie" style={{ marginTop: 0 }}>
        {vertrek ? vakje(`${dag} ${time(ctx.departure)}`, vertrek[1]) : vakje("Zachte dag", 10)}
        {vakje("Vorst", -5)}
        {vakje("Zomer", 20)}
      </div>
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">
        {ritten.length ? `Elke stip is wat je reed tussen twee laadbeurten, omgerekend naar een volle accu. Er zijn nu ${ritten.length} metingen, samen ${nf(lijn.eigenKm)} km. Hoe meer je rijdt, hoe zwaarder die tellen: na 600 km even zwaar als de schatting.` : "Nog geen eigen ritten gemeten. Zodra je minstens 25 km rijdt en 8% accu gebruikt, komt er een stip bij en schuift de lijn mee."}
        {" "}De schatting gaat uit van een Enyaq 85 op de snelweg (110 km/u, cijfers van ev-database.org), met verwarming als het koud is. In de stad kom je verder; hard rijden, regen, wind en korte ritten met een koude auto kosten juist meer. De temperatuur is die bij je huis en komt van Open-Meteo.
      </p></details>
    </Uitklap>
  );
}
