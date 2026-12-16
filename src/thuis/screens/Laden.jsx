import { euro, nf } from "../format.js";
import { usePlanCtx, PlanCard } from "./Planner.jsx";
import { useEffect, useState } from "react";
import { getJson } from "../api.js";
import { nlDate } from "../format.js";
import { enrich, totals } from "../sessies.js";
import WorkWeek from "./WorkWeek.jsx";
import Wekker from "./Wekker.jsx";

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

export default function Laden({ d, ipad, go }) {
  const car = d.car;
  const ctx = usePlanCtx(d);
  const status = car.chargeState ? STATE_NL[car.chargeState] || car.chargeState : car.plugged ? "Aangesloten" : "Niet aangesloten";
  const warn = [car.unlocked && "niet op slot", car.doorsOpen && "deur open", car.windowsOpen && "raam open"].filter(Boolean);

  const carCard = (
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
  );
  const extra = (
    <>
      <div className="grid2">
        <div className="tile"><span className="k">Laadpaal</span><span style={{ fontSize: 15, fontWeight: 600 }}>Alfen Eve Pro-line</span><span className="s">11 kW · 3-fase · MID</span></div>
        <div className="tile"><span className="k">Beheer en vergoeding</span><span style={{ fontSize: 15, fontWeight: 600 }}>E-Flux</span><span className="s" style={{ color: "var(--sun)" }}>Overstap loopt</span></div>
      </div>

      <SessiesKaart d={d} go={go} />
    </>
  );
  if (ipad)
    return (
      <div className="two">
        <div className="col">{carCard}<PlanCard d={d} ctx={ctx} /></div>
        <div className="col"><WorkWeek d={d} /><Wekker d={d} />{extra}</div>
      </div>
    );
  return (
    <>
      {carCard}
      <PlanCard d={d} ctx={ctx} />
      <WorkWeek d={d} />
      <Wekker d={d} />
      {extra}
    </>
  );
}

// Deze maand in het kort; tik voor alle sessies, filter en Excel.
function SessiesKaart({ d, go }) {
  const [data, setData] = useState(null);
  useEffect(() => { getJson("/api/thuis/sessions").then(setData).catch(() => setData({ sessions: [] })); }, []);
  const month = nlDate().slice(0, 7);
  const list = data ? enrich(data.sessions, d.settings?.tariffs).filter((s) => s.day.startsWith(month)) : [];
  const t = totals(list);
  return (
    <button className="card" onClick={() => go("laden", "sessies")} style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer", textAlign: "left", font: "inherit", color: "inherit", border: 0 }}>
      <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, flex: "none", display: "grid", placeItems: "center", background: "color-mix(in srgb, var(--car) 20%, transparent)", color: "var(--car)" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>
      </span>
      <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <b style={{ fontSize: 15, fontWeight: 600 }}>Laadsessies en declaratie</b>
        <span className="mute" style={{ fontSize: 13 }}>
          {data ? `Deze maand ${t.count} sessies · ${nf(t.kwh, 0)} kWh${t.amount != null ? ` · ${euro(t.amount)}` : ""}${data.source === "demo" ? " (voorbeeld)" : ""}` : "Laden…"}
        </span>
      </span>
      <span className="mute" style={{ fontSize: 20 }}>›</span>
    </button>
  );
}
