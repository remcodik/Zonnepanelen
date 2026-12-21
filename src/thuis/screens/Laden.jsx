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

// zonderAuto: het nieuwe ontwerp heeft een eigen accubalk (horizon/Accu.jsx) met dezelfde ctx.
export default function Laden({ d, ipad, go, ctx: gedeeld, zonderAuto }) {
  const car = d.car;
  const eigen = usePlanCtx(d);
  const ctx = gedeeld || eigen;
  const status = car.chargeState ? STATE_NL[car.chargeState] || car.chargeState : car.plugged ? "Aangesloten" : "Niet aangesloten";
  const warn = [car.unlocked && "niet op slot", car.doorsOpen && "deur open", car.windowsOpen && "raam open"].filter(Boolean);

  const carCard = !zonderAuto && (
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

      <Terugblik d={d} />
      <SessiesKaart d={d} go={go} />
    </>
  );
  if (ipad)
    return (
      <div className="two">
        <div className="col">{carCard}<PlanCard d={d} ctx={ctx} go={go} /></div>
        <div className="col"><WorkWeek d={d} go={go} /><Wekker d={d} go={go} />{extra}</div>
      </div>
    );
  return (
    <>
      {carCard}
      <PlanCard d={d} ctx={ctx} go={go} />
      <WorkWeek d={d} go={go} />
      <Wekker d={d} go={go} />
      {extra}
    </>
  );
}

// Deze maand in het kort; tik voor alle sessies, filter en Excel.
function SessiesKaart({ d, go }) {
  const [data, setData] = useState(null);
  useEffect(() => { getJson("/api/thuis/sessions").then(setData).catch(() => setData({ sessions: [] })); }, []);
  const month = nlDate().slice(0, 7);
  const list = data ? enrich(data.sessions || [], d.settings?.tariffs).filter((s) => s.day.startsWith(month)) : [];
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

// Terugblik slim laden: per maand hoeveel kWh, welk deel overdag (kans op zon)
// en wat de werkgever vergoedt. Bron: laadsessies (import, later Alfen via HA).
const MND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
function overdag(s) {
  // deel van de sessie tussen 10:00 en 16:00 NL-tijd (ruwe maat voor zon-kans)
  if (!s.end || s.end <= s.start) return 0;
  let day = 0;
  for (let t = s.start; t < s.end; t += 15 * 60000) {
    const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", hour: "2-digit", hourCycle: "h23" }).format(t));
    if (h >= 10 && h < 16) day += 1;
  }
  return day / Math.ceil((s.end - s.start) / (15 * 60000));
}
function Terugblik({ d }) {
  const [data, setData] = useState(null);
  useEffect(() => { getJson("/api/thuis/sessions").then(setData).catch(() => setData({ sessions: [] })); }, []);
  if (!data) return null;
  const list = enrich(data.sessions || [], d.settings?.tariffs);
  const months = [];
  const now = nlDate();
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(`${now.slice(0, 7)}-15T12:00:00Z`);
    dt.setUTCMonth(dt.getUTCMonth() - i);
    const key = dt.toISOString().slice(0, 7);
    const ms = list.filter((s) => s.day.startsWith(key));
    const kwh = ms.reduce((a, s) => a + s.kwh, 0);
    const day = ms.reduce((a, s) => a + s.kwh * overdag(s), 0);
    months.push({ key, l: MND[Number(key.slice(5)) - 1], kwh, day, amount: totals(ms).amount });
  }
  const max = Math.max(1, ...months.map((m) => m.kwh));
  const sumK = months.reduce((a, m) => a + m.kwh, 0), sumD = months.reduce((a, m) => a + m.day, 0);
  const sumE = months.every((m) => m.amount != null) ? months.reduce((a, m) => a + m.amount, 0) : null;
  const share = sumK ? Math.round((sumD / sumK) * 100) : 0;
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <span className="mute" style={{ fontSize: 12 }}>Terugblik slim laden · 6 maanden{data.source === "demo" ? " · voorbeeld" : ""}</span>
      <h2 className="h2b" style={{ lineHeight: 1.3 }}>
        {sumK ? <>{nf(sumK, 0)} kWh geladen{sumE != null ? <>, {euro(sumE, 0)} vergoed</> : null}. {share}% overdag, als er zon kan zijn.</> : "Nog geen laadsessies. Importeer je E-Flux-export bij Laadsessies."}
      </h2>
      {sumK > 0 && <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 8, alignItems: "end", height: 110 }} role="img" aria-label="Geladen kWh per maand">
        {months.map((m) => (
          <div key={m.key} title={`${m.l}: ${nf(m.kwh, 0)} kWh, ${nf(m.day, 0)} overdag`} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}>
            <div style={{ height: `${(m.kwh / max) * 100}%`, minHeight: m.kwh ? 3 : 0, borderRadius: 6, overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "flex-end", background: "var(--car)" }}>
              <div style={{ height: `${m.kwh ? (m.day / m.kwh) * 100 : 0}%`, background: "var(--sunf)" }} />
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 8, marginTop: -6 }}>
        {months.map((m) => <span key={m.key} className="mute" style={{ fontSize: 11, textAlign: "center" }}>{m.l}</span>)}
      </div>
      <div className="legend">
        <span><i style={{ background: "var(--sunf)" }} />overdag (10–16u)</span>
        <span><i style={{ background: "var(--car)" }} />avond en nacht</span>
      </div>
      </>}
      <p className="note">Overdag is een ruwe maat voor laden op zon. Precies zonaandeel kan pas als de laadpaal en de P1-meter samen in Home Assistant meten.</p>
    </div>
  );
}
