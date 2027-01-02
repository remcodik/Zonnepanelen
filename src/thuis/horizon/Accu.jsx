// Accu van de Enyaq als tien blokken: gevuld is wat erin zit, gekleurd wat er nog in gaat. Tik of sleep om te
// kiezen tot hoever hij laadt. Het streepje eronder is wat de eerstvolgende werkdag kost, heen en terug,
// met de afstand van de bestemming van die dag.
import { useEffect, useMemo, useRef, useState } from "react";
import { nf, euro, time } from "../format.js";
import { KM_PER_PCT, ritVan, clamp } from "./model.js";
import { bereikLijn, rond5, tempBij } from "../bereik.js";
import { useBereik } from "../useBereik.js";
import { laadStatus } from "../laadstatus.js";
import { AUTO } from "./kleur.js";

export default function Accu(props) {
  if (props.d.car.soc == null) return <section className="hz-accu"><p className="hz-zin">Accu van de auto: –</p><p className="note">De auto geeft nu geen gegevens door, dus er is ook geen laadadvies.</p></section>;
  return <Balk {...props} />;
}

// Wat er na de eerstvolgende werkdag over is zonder nog te laden, en met laden tot de limiet (null = zit er al aan).
function overZin(dag, zonder, over, doel) {
  if (over == null) return zonder >= 0 ? `Na ${dag} houd je nog ${zonder} km over zonder te laden.` : `Te weinig voor ${dag}: je mist ${-zonder} km.`;
  if (zonder >= 0) return `Na ${dag} houd je nog ${zonder} km over zonder te laden, en ${over} km als je laadt tot ${doel}%.`;
  if (over >= 0) return `Zonder laden mis je ${-zonder} km voor ${dag}. Laad je tot ${doel}%, dan houd je ${over} km over.`;
  return `Te weinig voor ${dag}: op ${doel}% mis je ${-over} km, zonder laden ${-zonder} km.`;
}

function Balk({ d, ctx }) {
  const car = d.car, plan = ctx.plan;
  const [doel, setDoel] = useState(car.target);
  const sleep = useRef(false);
  useEffect(() => setDoel(car.target), [car.target]);
  // Zelfde lijn als Bereik en temperatuur, bij de temperatuur van het vertrek. Lukt dat niet, dan wat de auto
  // zelf meldt, en anders de wintermaat van de Enyaq 85.
  const data = useBereik(), lijn = useMemo(() => bereikLijn(data?.ritten), [data]);
  const laadt = car.live && data === undefined, buiten = car.live && data?.mode === "live" ? tempBij(data.temp, ctx.departure) ?? data.temp?.nu ?? null : null;
  const kpp = buiten != null ? lijn.km(buiten, 1) : car.live && car.range > 0 && car.soc >= 10 ? car.range / car.soc : KM_PER_PCT;
  const rit = ritVan(ctx.wk), vol = kpp * 100;
  const zet = (e) => { const r = e.currentTarget.getBoundingClientRect(); setDoel(clamp(Math.ceil(((e.clientX - r.left) / r.width) * 10) * 10, 50, 100)); };
  const klaar = () => { if (sleep.current) { sleep.current = false; if (doel !== car.target) d.carAction("limit", doel); } };
  const km = rond5(doel * kpp), nuKm = rond5(car.soc * kpp);
  const over = rit ? km - rit.km : null, zonder = rit ? nuKm - rit.km : null; // na de rit: geladen tot de limiet, of niet meer laden
  const ritTekst = rit ? `${rit.dag} nodig, ${rit.km} km` : "";
  const let1 = [car.unlocked && "niet op slot", car.doorsOpen && "deur open", car.windowsOpen && "raam open"].filter(Boolean);

  return (
    <section className="hz-accu">
      <div className="ac-kop">
        <div>Accu<b>{laadt ? "…" : nuKm}<small>km</small></b>{nf(car.soc)}% vol</div>
        <span className="ac-chip">laden tot {doel}%</span>
      </div>
      <div className="ac" role="slider" tabIndex={0} aria-label="Laadlimiet" aria-valuemin={50} aria-valuemax={100} aria-valuenow={doel} aria-valuetext={`${doel}%, ongeveer ${km} km`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); sleep.current = true; zet(e); }} onPointerMove={(e) => sleep.current && zet(e)} onPointerUp={klaar} onPointerCancel={() => { sleep.current = false; setDoel(car.target); }}
        onKeyDown={(e) => { const s = { ArrowRight: 10, ArrowLeft: -10 }[e.key]; if (s) { e.preventDefault(); const v = clamp(doel + s, 50, 100); setDoel(v); d.carAction("limit", v); } }}>
        <div className="ac-vak">
          {Array.from({ length: 10 }, (_, i) => <span key={i} className={i * 10 < doel ? "plan" : undefined}><i style={{ width: `${clamp((car.soc - i * 10) * 10, 0, 100)}%`, backgroundPosition: `${i * 11.1}% 0` }} /></span>)}
        </div>
        <span className="ac-greep" style={{ left: `calc(${doel}% - ${doel === 100 ? 3 : 2 - doel / 25}px)` }} />
      </div>
      <div className="ac-maat" aria-hidden="true">
        {Array.from({ length: Math.floor((vol - 15) / 100) + 1 }, (_, i) => i * 100).map((x, i, l) => <span key={x} style={{ left: `${(x / vol) * 100}%` }}>{x}{i === l.length - 1 ? " km" : ""}</span>)}
      </div>
      {rit && <div className="ac-rit" style={{ "--x": `${clamp((rit.km / vol) * 100, 0, 100)}%` }}><span style={{ left: `clamp(0px, calc(var(--x) - ${ritTekst.length * 3.6}px), calc(100% - ${ritTekst.length * 7.2}px))` }}>{ritTekst}</span></div>}
      <div className="hz-drie">
        <div><span>Op {doel}%</span><b>{laadt ? "…" : `${km} km`}</b></div>
        <div><span>Vertrek</span><b>{time(ctx.departure)}</b></div>
        <div><span>Over voor jou</span><b style={plan.money && plan.charged > 0.5 ? { color: plan.money.netto >= 0 ? "var(--good)" : "var(--bad)" } : null}>{plan.money && plan.charged > 0.5 ? euro(plan.money.netto) : "geen lading"}</b></div>
      </div>
      {rit && !laadt && <p className="hz-zin">{overZin(rit.dag, zonder, car.soc < doel ? over : null, doel)}</p>}
      {buiten != null && <p className="note">Gerekend met {nf(Math.round(buiten) || 0)} °C{tempBij(data.temp, ctx.departure) != null ? " bij vertrek" : ""}{data.ritten.length ? " en je eigen ritten" : ""}.{car.range > 0 ? ` De auto zelf meldt nu ${nf(car.range)} km.` : ""}{rit && !rit.exact ? " De ritafstand is een schatting." : ""}</p>}
      <p className="note"><i className="hz-stip" style={{ background: AUTO }} />{laadStatus(car, ctx.nuVol.start).lang}. {car.climate ? "De auto wordt voorverwarmd. " : ""}{let1.length ? <b style={{ color: "var(--bad)" }}>Let op: {let1.join(", ")}. </b> : "Op slot en dicht. "}{car.live ? "" : "Voorbeeld tot de auto gekoppeld is."}{car.mileage ? ` Kilometerstand ${nf(car.mileage)}.` : ""}</p>
    </section>
  );
}
