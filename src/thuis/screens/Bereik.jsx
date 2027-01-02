// Auto > Laden: hoe ver je komt bij welke buitentemperatuur, met de accu op je laadlimiet. Rekenwerk in ../bereik.js.
import { useEffect, useMemo, useRef, useState } from "react";
import { getJson } from "../api.js";
import { nf, nlDate, addDays, dayLabel, time } from "../format.js";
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
  const haal = (q) => lijn.km(q, limiet); // alles in deze kaart geldt voor de laadlimiet
  const t = kies ?? nu ?? 10, ver = haal(t), minder = Math.round((1 - ver / haal(20)) * 100);

  const punten = ritten.slice(-80).map((r) => ({ ...r, ver: (r.km / r.pct) * limiet }));
  const alle = [haal(T_MIN), haal(T_MAX), ...punten.map((p) => p.ver)];
  const y0 = Math.floor((Math.min(...alle) - 15) / 50) * 50, y1 = Math.ceil((Math.max(...alle) + 10) / 50) * 50;
  const Y = (km) => O - ((km - y0) / (y1 - y0)) * (O - TOP);
  const stap = y1 - y0 > 250 ? 100 : 50, streep = [];
  for (let k = Math.ceil(y0 / stap) * stap; k <= y1; k += stap) streep.push(k);
  const pad = Array.from({ length: T_MAX - T_MIN + 1 }, (_, i) => T_MIN + i).map((q, i) => `${i ? "L" : "M"}${X(q).toFixed(1)} ${Y(haal(q)).toFixed(1)}`).join(" ");

  const zet = (e) => { const r = vak.current.getBoundingClientRect(); setKies(Math.max(T_MIN, Math.min(T_MAX, Math.round(T_MIN + ((((e.clientX - r.left) / r.width) * B - L) / (R - L)) * (T_MAX - T_MIN))))); };
  const toets = (e) => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); setKies(Math.max(T_MIN, Math.min(T_MAX, Math.round(t) + s))); } };
  const bron = !ritten.length ? "schatting" : lijn.eigen < 0.5 ? "deels gemeten" : "vooral gemeten";
  const vakje = (naam, q) => <div key={naam}><span>{naam}</span><b className="num">{tien(haal(q))} km</b><small>{graad(q)}</small></div>;

  // Nog geen stip: zeg wat er wel gemeten is, dan is te zien of het aan de ritten ligt of aan de gegevens.
  const st = data.stand, geen = ritten.length || data.mode !== "live" ? null
    : !st ? "Nog geen eigen ritten: accustand of kilometerstand komt niet binnen uit Home Assistant."
    : `Nog geen eigen ritten. Sinds ${dayLabel(nlDate(st.sinds))} ${nf(st.km)} km gereden${st.langste ? `; het langste stuk tussen twee laadbeurten was ${nf(st.langste.km)} km en ${nf(st.langste.pct)}% accu` : ""}. Een rit telt vanaf 25 km en 8%.`;

  return (
    <Uitklap titel="Bereik en temperatuur" open stil sub={`10 graden kouder kost ±${tien(haal(10) - haal(0))} km · ${bron}`}>
      <div className="va-regel"><span>{kies == null && nu != null ? `Nu, ${graad(t)}` : `Bij ${graad(t)}`}{kies != null && nu != null && <button className="br-nu" onClick={() => setKies(null)}>Terug naar nu</button>}</span><b className="num groot">{tien(ver)} km</b><small>op {limiet}%</small></div>
      {limiet < 100 && <p className="note br-vol">{tien(lijn.km(t))} km bij 100%</p>}
      <svg ref={vak} className="br-svg" width="100%" viewBox={`0 0 ${B} ${H}`} role="slider" tabIndex={0} aria-label="Buitentemperatuur" aria-valuemin={T_MIN} aria-valuemax={T_MAX} aria-valuenow={Math.round(t)} aria-valuetext={`${graad(t)}, ongeveer ${tien(ver)} km met de accu op ${limiet}%`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); zet(e); }} onPointerMove={(e) => e.buttons && zet(e)} onKeyDown={toets}>
        <Verloop id="br" w={B} h={O} top={TOP} />
        {streep.map((k) => <g key={k}><path d={`M${L} ${Y(k)} H${R}`} style={{ stroke: "color-mix(in srgb,var(--ink) 11%,transparent)" }} /><text x={L - 6} y={Y(k) + 4} textAnchor="end">{k}</text></g>)}
        {[-10, 0, 10, 20].map((q) => <text key={q} x={X(q)} y={O + 20} textAnchor="middle">{q}°</text>)}
        {punten.map((p) => <circle key={p.start} cx={X(p.temp)} cy={Y(p.ver)} r="4" style={{ fill: "var(--ink)", stroke: "var(--bg)" }} strokeWidth="1.5"><title>{`${graad(p.temp)}: ${p.km} km op ${nf(p.pct)}%`}</title></circle>)}
        <path d={`${pad}V${O}H${X(T_MIN)}Z`} fill="url(#br-v)" opacity=".7" />
        <g opacity={ritten.length ? 1 : 0.65}><Gloei id="br" d={pad} /></g>
        <circle className="halo" cx={X(t)} cy={Y(ver)} r="14" />
        <circle className="punt" cx={X(t)} cy={Y(ver)} r="7" />
      </svg>
      <p className="note br-legenda"><span><i className="lijn" />{ritten.length ? "Schatting en metingen samen" : "Schatting"}</span>{ritten.length > 0 && <span><i className="stip" />Zelf gereden</span>}</p>
      {geen && <p className="note">{geen}</p>}
      <p className="note">{minder > 0 ? `Bij ${graad(t)} kom je ${minder}% minder ver dan bij 20 °C. ` : ""}Op {limiet}%, je laadlimiet:</p>
      <div className="hz-drie" style={{ marginTop: 0 }}>
        {vertrek ? vakje(`${dag} ${time(ctx.departure)}`, vertrek[1]) : vakje("Zachte dag", 10)}
        {vakje("Vorst", -5)}
        {vakje("Zomer", 20)}
      </div>
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">
        {ritten.length ? `Elke stip is wat je reed tussen twee laadbeurten, omgerekend naar je laadlimiet. Er zijn nu ${ritten.length} metingen, samen ${nf(lijn.eigenKm)} km. Hoe meer je rijdt, hoe zwaarder die tellen: na 600 km even zwaar als de schatting.` : "Zodra je minstens 25 km rijdt en 8% accu gebruikt, komt er een stip bij en schuift de lijn mee."}
        {" "}De schatting gaat uit van een Enyaq 85 op de snelweg (110 km/u, cijfers van ev-database.org), met verwarming als het koud is. In de stad kom je verder; hard rijden, regen, wind en korte ritten met een koude auto kosten juist meer. De temperatuur is die bij je huis en komt van Open-Meteo.
      </p></details>
    </Uitklap>
  );
}
