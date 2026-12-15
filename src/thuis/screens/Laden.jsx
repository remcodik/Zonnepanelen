import { euro, nf } from "../format.js";
import { usePlanCtx, PlanCard } from "./Planner.jsx";
import { DEMO_SESSIONS } from "../demo.js";

const STATE_NL = {
  charging: "Laadt",
  connect_cable: "Kabel niet aangesloten",
  ready_for_charging: "Aangesloten",
  conserving: "Vol, houdt accu op peil",
  discharging: "Niet aangesloten",
  charging_interrupted: "Laden onderbroken",
};

export function CarRing({ car, size = 118 }) {
  const r = size * 0.44;
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--chip)" }} strokeWidth="8" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--car)" }} strokeWidth="8" strokeLinecap="round" pathLength="100" strokeDasharray={`${car.soc} 100`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--car)" }} strokeWidth="8" pathLength="100" strokeDasharray={`0 ${car.target - 0.4} 0.8 100`} opacity=".6" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span className="num" style={{ fontSize: size * 0.25, fontWeight: 500 }}>{nf(car.soc)}%</span>
        <span className="mute" style={{ fontSize: 11 }}>doel {car.target}%</span>
      </div>
    </div>
  );
}

export default function Laden({ d }) {
  const car = d.car;
  const ctx = usePlanCtx(d);
  const status = car.chargeState ? STATE_NL[car.chargeState] || car.chargeState : car.plugged ? "Aangesloten" : "Niet aangesloten";
  const warn = [car.unlocked && "niet op slot", car.doorsOpen && "deur open", car.windowsOpen && "raam open"].filter(Boolean);

  return (
    <>
      <div className="card" style={{ display: "flex", gap: 18, alignItems: "center" }}>
        <CarRing car={car} />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
          <span className="mute" style={{ fontSize: 12 }}>Skoda · {car.range != null ? `~${nf(car.range)} km` : "leaseauto"}</span>
          <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em" }}>{car.charging ? "Laadt" : status}</span>
          <span className="mute" style={{ fontSize: 14, lineHeight: 1.35 }}>{car.climate ? "Wordt voorverwarmd" : `Vertrek ${ctx.depLabel}`}</span>
          {warn.length > 0 && <span style={{ fontSize: 13, color: "var(--bad)", fontWeight: 500 }}>Let op: {warn.join(", ")}</span>}
          {!car.live && <span className="badge" style={{ marginTop: 6 }}>Voorbeeld tot Škoda in HA gekoppeld is</span>}
        </div>
      </div>

      <PlanCard d={d} ctx={ctx} />

      <div className="grid2">
        <button className={`pill${car.climate ? " on" : ""}`} style={{ height: 48, borderRadius: 16 }} onClick={() => d.carAction("climate")}>
          {car.climate ? "Stop voorverwarmen" : "Voorverwarmen"}
        </button>
        <div className="card" style={{ padding: "0 10px", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "space-between", height: 48 }}>
          <button className="round" style={{ width: 32, height: 32, border: 0 }} onClick={() => d.carAction("limit", Math.max(50, car.target - 10))} aria-label="Laadlimiet lager">−</button>
          <span style={{ fontSize: 13 }}>tot <span className="num" style={{ fontSize: 16 }}>{car.target}%</span></span>
          <button className="round" style={{ width: 32, height: 32, border: 0 }} onClick={() => d.carAction("limit", Math.min(100, car.target + 10))} aria-label="Laadlimiet hoger">+</button>
        </div>
      </div>

      <div className="grid2">
        <div className="tile"><span className="k">Laadpaal</span><span style={{ fontSize: 15, fontWeight: 600 }}>Alfen Eve Pro-line</span><span className="s">11 kW · 3-fase · MID</span></div>
        <div className="tile"><span className="k">Beheer en vergoeding</span><span style={{ fontSize: 15, fontWeight: 600 }}>E-Flux</span><span className="s" style={{ color: "var(--sun)" }}>Overstap loopt</span></div>
      </div>

      <div className="card" style={{ padding: "8px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 0 6px" }}>
          <h2 className="h2">Sessies</h2>
          <span className="mute" style={{ fontSize: 11 }}>voorbeeld</span>
        </div>
        {DEMO_SESSIONS.map((s) => (
          <div key={s.d} className="row">
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}><span style={{ fontSize: 14, fontWeight: 500 }}>{s.d}</span><span className="mute" style={{ fontSize: 12 }}>{s.t}</span></div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}><span className="num" style={{ fontSize: 15, fontWeight: 500 }}>{s.kwh}</span><span className="mute" style={{ fontSize: 12 }}>{s.zon}</span></div>
          </div>
        ))}
        <div className="row mute" style={{ justifyContent: "space-between", fontSize: 13 }}>
          <span>Vergoeding werkgever</span>
          <span>{ctx.plan.money ? `≈ ${euro(ctx.plan.money.vergoed)} voor de volgende lading` : "tarief nog onbekend"}</span>
        </div>
      </div>
    </>
  );
}
