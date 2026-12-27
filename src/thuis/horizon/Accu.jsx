// Accubalk van de Enyaq in kilometers en procenten. Gele streep = wat de eerstvolgende
// werkdag kost, heen en terug, met de afstand van de bestemming van die dag.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { nf, euro, time } from "../format.js";
import { KM_PER_PCT, ritVan, clamp } from "./model.js";
import { AUTO, FONT, scherp } from "./kleur.js";

const STAAT = { charging: "Laadt nu", connect_cable: "Kabel is los", ready_for_charging: "Kabel zit erin", conserving: "Vol, houdt op peil", discharging: "Kabel is los", charging_interrupted: "Laden onderbroken" };
const H = 190;

function teken(el, W, o, ts) {
  const g = scherp(el, W, H), x0 = 2, w = W - 16, y = 30, h = 88, X = (p) => x0 + (clamp(p, 0, 100) / 100) * w, K = (km) => X(km / o.kpp);
  const doos = () => { g.beginPath(); g.roundRect(x0, y, w, h, 22); };
  g.fillStyle = o.donker ? "#4a3d63" : "#b9a5ab"; g.beginPath(); g.roundRect(x0 + w + 3, y + 27, 8, h - 54, 4); g.fill();
  doos(); g.fillStyle = o.donker ? "#231a38" : "#e8dcdc"; g.fill(); g.save(); doos(); g.clip();
  const vul = (p, c) => { const x = X(p); g.fillStyle = c; g.beginPath(); g.moveTo(0, y); for (let q = y; q <= y + h; q += 4) g.lineTo(x + Math.sin(q / 17 + ts / 700) * 3, q); g.lineTo(0, y + h); g.closePath(); g.fill(); };
  if (o.target > o.soc) {
    vul(o.target, o.donker ? "#7a2f52" : "#f0aebb");
    g.save(); g.beginPath(); g.rect(X(o.soc), y, X(o.target) - X(o.soc), h); g.clip(); g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 2;
    for (let x = -h; x < W + h; x += 12) { const q = x + ((ts / 60) % 12); g.beginPath(); g.moveTo(q, y + h); g.lineTo(q + h, y); g.stroke(); }
    g.restore();
  }
  vul(o.soc, "#d63f60"); g.restore();
  g.font = `500 13px ${FONT}`; g.textAlign = "center"; g.fillStyle = o.ink;
  const max = o.kpp * 100;
  for (let km = 0; km <= max - 15; km += 100) { const x = K(km) + (km ? 0 : 12); g.globalAlpha = 0.75; g.fillRect(x - 0.5, y + h + 5, 1, 6); g.fillText(km + 100 > max - 15 ? `${km} km` : String(km), Math.min(x, W - 24), y + h + 25); g.globalAlpha = 1; }
  if (o.rit) {
    const n = K(o.rit.km), txt = `${o.rit.dag} nodig, ${o.rit.km} km`;
    g.strokeStyle = o.geel; g.lineWidth = 2.5; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(n, y); g.lineTo(n, y + h + 34); g.stroke(); g.setLineDash([]);
    g.font = `600 14px ${FONT}`; g.fillStyle = o.geel; const b = g.measureText(txt).width / 2; g.fillText(txt, clamp(n, b, W - b), y + h + 49);
  }
  const x = X(o.target); g.strokeStyle = o.ink; g.fillStyle = o.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 14); g.lineTo(x, y + h); g.stroke(); g.beginPath(); g.arc(x, 14, 11, 0, 7); g.fill();
}

export default function Accu(props) {
  if (props.d.car.soc == null) return <section className="hz-accu"><p className="hz-zin">Accu van de auto: –</p><p className="note">De auto geeft nu geen gegevens door, dus er is ook geen laadadvies.</p></section>;
  return <Balk {...props} />;
}

function Balk({ d, ctx, dark }) {
  const car = d.car, plan = ctx.plan;
  const [doel, setDoel] = useState(car.target);
  const [W, setW] = useState(0);
  const vak = useRef(), cv = useRef(), sleep = useRef(false), o = useRef();
  useEffect(() => setDoel(car.target), [car.target]);
  // Echte km per procent van de auto zelf zodra die gekoppeld is, anders de wintermaat van de Enyaq 85.
  const kpp = car.live && car.range > 0 && car.soc >= 10 ? car.range / car.soc : KM_PER_PCT;
  const rit = ritVan(ctx.wk);
  o.current = { soc: car.soc, target: doel, kpp, rit, donker: dark, ink: dark ? "#fff" : "#0f1430", geel: dark ? "#ffc75a" : "#8a5200" };

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(vak.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!W) return;
    const rust = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf, last = 0;
    const loop = (ts) => { if (ts - last > 40) { last = ts; teken(cv.current, W, o.current, ts); } raf = requestAnimationFrame(loop); };
    if (rust) teken(cv.current, W, o.current, 0); else raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [W, doel, car.soc, dark, rit?.km]);

  const zet = (e) => { const r = cv.current.getBoundingClientRect(); setDoel(clamp(Math.round((((e.clientX - r.left) / (r.width - 16)) * 100) / 10) * 10, 50, 100)); };
  const klaar = () => { if (sleep.current) { sleep.current = false; if (doel !== car.target) d.carAction("limit", doel); } };
  const km = Math.round(doel * kpp), over = rit ? km - rit.km : null;
  const let1 = [car.unlocked && "niet op slot", car.doorsOpen && "deur open", car.windowsOpen && "raam open"].filter(Boolean);

  return (
    <section className="hz-accu">
      <p className="hz-zin">{rit ? (over >= 0 ? `Op ${doel}% houd je na ${rit.dag} nog ${over} km over${rit.exact ? "" : " (schatting)"}.` : `Te weinig voor ${rit.dag}: op ${doel}% mis je ${-over} km.`) : `Op ${doel}% rijd je zo'n ${km} km.`}</p>
      <div ref={vak} style={{ position: "relative" }}>
        <canvas ref={cv} style={{ width: W, height: H, display: "block", touchAction: "pan-y", cursor: "ew-resize" }} role="slider" tabIndex={0} aria-label="Laadlimiet" aria-valuemin={50} aria-valuemax={100} aria-valuenow={doel} aria-valuetext={`${doel}%, ongeveer ${km} km`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); sleep.current = true; zet(e); }} onPointerMove={(e) => sleep.current && zet(e)} onPointerUp={klaar} onPointerCancel={() => { sleep.current = false; setDoel(car.target); }}
          onKeyDown={(e) => { const s = { ArrowRight: 10, ArrowLeft: -10 }[e.key]; if (s) { e.preventDefault(); const v = clamp(doel + s, 50, 100); setDoel(v); d.carAction("limit", v); } }} />
        <span className="hz-accu-nu"><b>{Math.round(car.soc * kpp)} km</b>nu, {nf(car.soc)}%</span>
      </div>
      <div className="hz-drie">
        <div><span>Laden tot</span><b>{doel}%</b></div>
        <div><span>Vertrek</span><b>{time(ctx.departure)}</b></div>
        <div><span>Over voor jou</span><b style={plan.money && plan.charged > 0.5 ? { color: plan.money.netto >= 0 ? "var(--good)" : "var(--bad)" } : null}>{plan.money && plan.charged > 0.5 ? euro(plan.money.netto) : "geen lading"}</b></div>
      </div>
      <p className="note"><i className="hz-stip" style={{ background: AUTO }} />{STAAT[car.chargeState] || (car.plugged ? "Kabel zit erin" : "Kabel is los")}. {car.climate ? "De auto wordt voorverwarmd. " : ""}{let1.length ? <b style={{ color: "var(--bad)" }}>Let op: {let1.join(", ")}. </b> : "Op slot en dicht. "}{car.live ? "" : "Voorbeeld tot de auto gekoppeld is."}{car.mileage ? ` Kilometerstand ${nf(car.mileage)}.` : ""}</p>
    </section>
  );
}
