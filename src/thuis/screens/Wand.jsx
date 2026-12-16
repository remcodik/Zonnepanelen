// iPad: 'Nu'-scherm (in het menu) en wandmodus (/thuis/#wand, schermvullend, tik op de klok om terug).
import { useMemo, useState } from "react";
import FloorPlan from "./FloorPlan.jsx";
import { Scenes, LampPanel, countOn, countAll } from "./Lampen.jsx";
import Vandaag from "./Vandaag.jsx";
import { CarRing } from "./Laden.jsx";
import { PriceBars } from "./Inzicht.jsx";
import { prices, solar } from "../derive.js";
import { DeltaBar } from "../viz.jsx";
import { usePlanCtx } from "./Planner.jsx";
import { power, kwh, euro, hh, time, longDate } from "../format.js";

export default function Wand({ d, now, full, onExit }) {
  const [selId, setSel] = useState(null);
  const [scene, setScene] = useState(null);
  const pr = useMemo(() => prices(d), [d.prices]);
  const ctx = usePlanCtx(d);
  const plan = ctx.plan;
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const e = d.energy;
  const h = power(e.huis), z = power(e.zon), n = power(e.net);
  const lamp = d.lamps.find((l) => l.id === selId);

  const energyCard = (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <span className="mute" style={{ fontSize: 13 }}>Energie nu{e.live ? "" : " · huis/net voorbeeld"}</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <span className="num" style={{ fontSize: 56, lineHeight: 1 }}>{h.v}</span>
            <span className="mute" style={{ fontSize: 18 }}>{h.u} huis</span>
          </div>
          <svg width="100%" height="16" viewBox="0 0 288 16" preserveAspectRatio="none" aria-hidden="true">
            <path d="M8 8 H280" stroke="var(--line)" strokeWidth="4" strokeLinecap="round" />
            <path className={`flow${e.net > 0 ? "" : " out"}`} d="M8 8 H280" style={{ stroke: e.net > 0 ? "var(--grid)" : "var(--sunf)", strokeWidth: 4 }} />
          </svg>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontSize: 12, color: "var(--sunf)" }}>Zon</span><span className="num" style={{ fontSize: 20 }}>{z.v} {z.u}</span><span className="mute" style={{ fontSize: 11 }}>{kwh(s.todayWh)} kWh vandaag</span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontSize: 12, color: "var(--grid)" }}>Net</span><span className="num" style={{ fontSize: 20 }}>{n.v} {n.u}</span><span className="mute" style={{ fontSize: 11 }}>{e.net > 0 ? "import" : "export"}</span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontSize: 12, color: "var(--car)" }}>Auto</span><span className="num" style={{ fontSize: 20 }}>{Math.round(d.car.soc)}%</span><span className="mute" style={{ fontSize: 11 }}>{plan.first ? `laadt ${time(plan.first)}` : ""}</span></div>
          </div>
        </div>
  );
  const priceCard = pr && (
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span className="mute" style={{ fontSize: 13 }}>Stroomprijs</span>
              <span style={{ fontSize: 12, color: "var(--grid)" }}>{pr.min.tomorrow ? "morgen" : "vandaag"} {hh(pr.min.hour)}u {euro(pr.min.price)}</span>
            </div>
            <span className="num" style={{ fontSize: 40, lineHeight: 1 }}>{pr.now ? euro(pr.now.price) : "–"}</span>
            <div style={{ marginTop: "auto" }}><PriceBars pr={pr} height={70} /></div>
          </div>
  );
  const planCard = (
      <div className="card" style={{ borderRadius: 32, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 4px" }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Begane grond</span>
          <span className="mute" style={{ fontSize: 13 }}><span className="num" style={{ color: "var(--ink)" }}>{countOn(d.lamps)}</span> van {countAll(d.lamps)} lampen aan</span>
        </div>
        <FloorPlan lamps={d.lamps} selId={selId} onPick={(id) => setSel(selId === id ? null : id)} maxHeight={full ? 560 : 640} />
        <Scenes d={d} scene={scene} setScene={setScene} />
        <button className="pill" style={{ height: 44, borderRadius: 14 }} onClick={() => { setScene(null); d.allOff(); }}>Alles uit</button>
      </div>
  );
  const carCard = (
        <div className="card" style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <CarRing car={d.car} size={96} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>Skoda{d.car.live ? "" : " · voorbeeld"}</span>
            <span className="mute" style={{ fontSize: 13 }}>{plan.need < 0.5 ? "Vol" : `Klaar ${time(plan.readyAt)} · ${plan.sunShare}% zon · vertrek ${ctx.depLabel}`}</span>
            <button className={`pill${d.car.climate ? " on" : ""}`} onClick={() => d.carAction("climate")}>{d.car.climate ? "Stop voorverwarmen" : "Voorverwarmen"}</button>
          </div>
        </div>
  );
  const zonCard = (
        <div className="card">
          <DeltaBar label={`Zon ${s.year}`} pct={s.prevYtd ? Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100) : null} better="higher" base={s.prevYear} />
        </div>
  );
  const detail = lamp ? <LampPanel d={d} lamp={lamp} /> : <Vandaag d={d} />;

  if (!full) {
    // In het iPad-menu: plattegrond links, de rest rechts.
    return (
      <div className="wall-in">
        <div className="col">{planCard}</div>
        <div className="col">
          {lamp && detail}
          {energyCard}
          {!lamp && detail}
          {carCard}
          {priceCard}
          {zonCard}
        </div>
      </div>
    );
  }

  return (
    <div className="wall">
      <div className="col">
        <button onClick={onExit} aria-label="Terug naar de app" style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2, padding: "4px 4px 8px" }}>
          <span className="num clock">{time(now)}</span>
          <span className="mute" style={{ fontSize: 17 }}>{longDate(now)}</span>
        </button>
        {energyCard}
        {priceCard}
      </div>
      {planCard}
      <div className="col">
        {detail}
        {carCard}
        {zonCard}
      </div>
    </div>
  );
}
