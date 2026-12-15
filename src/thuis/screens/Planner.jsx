// Slim laden: vol vóór vertrek, zoveel mogelijk zon. Het sterkste scherm.
import { useEffect, useMemo, useState } from "react";
import { chargePlanner, nextDeparture } from "../derive.js";
import { euro, hh, nf, time, nlDate } from "../format.js";

const MODES = [
  ["zon", "Zon eerst"],
  ["goedkoop", "Goedkoopst"],
  ["direct", "Nu vol"],
];
const DAYS = ["Vandaag", "Morgen", "Overmorgen"];

function hhmmAdd(hhmm, min) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// Vertrek uit agenda (start − reistijd − 5 min) of handmatig gekozen.
function agendaDeparture(daily) {
  const a = daily.agenda;
  const m = /(\d{1,2}):(\d{2})/.exec(a?.start?.includes("T") ? a.start.split("T")[1] : a?.start || "");
  if (!m || daily.reistijd?.min == null) return null;
  const date = a.start?.includes("T") ? a.start.slice(0, 10) : null;
  return { hhmm: hhmmAdd(`${m[1]}:${m[2]}`, -daily.reistijd.min - 5), date, title: a.title, live: a.live };
}

export function usePlanCtx(d) {
  const saved = JSON.parse(localStorage.getItem("thuis:vertrek") || "null");
  const [hhmm, setHhmm] = useState(saved?.hhmm || "07:30");
  const [dayOffset, setDay] = useState(saved?.dayOffset ?? 1);
  const [mode, setMode] = useState(localStorage.getItem("thuis:laadmodus") || "zon");
  const [fromAgenda, setFromAgenda] = useState(saved ? saved.fromAgenda : true);
  const ag = agendaDeparture(d.daily);

  useEffect(() => localStorage.setItem("thuis:vertrek", JSON.stringify({ hhmm, dayOffset, fromAgenda })), [hhmm, dayOffset, fromAgenda]);
  useEffect(() => localStorage.setItem("thuis:laadmodus", mode), [mode]);

  let depHhmm = hhmm, depDay = dayOffset;
  if (fromAgenda && ag) {
    depHhmm = ag.hhmm;
    depDay = ag.date ? Math.max(0, Math.round((Date.parse(ag.date) - Date.parse(nlDate())) / 86400000)) : 1;
  }
  let departure = nextDeparture({ dayOffset: depDay, hhmm: depHhmm });
  if (departure <= Date.now()) departure = nextDeparture({ dayOffset: depDay + 1, hhmm: depHhmm });

  const houseKw = d.energy.live && d.energy.huis != null ? d.energy.huis / 1000 : undefined;
  const plan = useMemo(() => chargePlanner(d, d.car, { departure, mode, houseKw }), [d.forecast, d.prices, d.history, d.settings, d.car, departure, mode, houseKw]);
  // Wat-als: blijft de auto tot 17:00 thuis, hoeveel zon past er dan in?
  const alt = useMemo(() => {
    if (mode !== "zon") return null;
    const depDate = nlDate(departure);
    const late = nextDeparture({ dayOffset: Math.round((Date.parse(depDate) - Date.parse(nlDate())) / 86400000), hhmm: "17:00" });
    if (late <= departure) return null;
    const p = chargePlanner(d, d.car, { departure: late, mode: "zon", houseKw });
    return p.sun > plan.sun + 1 ? p : null;
  }, [d.forecast, d.prices, d.history, d.settings, d.car, departure, mode, houseKw, plan.sun]);

  const dayName = (() => {
    const diff = Math.round((Date.parse(nlDate(departure)) - Date.parse(nlDate())) / 86400000);
    return (DAYS[diff] || nlDate(departure)).toLowerCase();
  })();
  return {
    plan, alt, mode, setMode, departure, depLabel: `${dayName} ${time(departure)}`,
    hhmm: depHhmm, ag, fromAgenda: fromAgenda && Boolean(ag),
    setFromAgenda, shift: (min) => { setFromAgenda(false); setHhmm(hhmmAdd(depHhmm, min)); setDay(depDay); },
    setDay: (n) => { setFromAgenda(false); setHhmm(depHhmm); setDay(n); },
    dayIdx: Math.round((Date.parse(nlDate(departure)) - Date.parse(nlDate())) / 86400000),
  };
}

function headline(plan, ctx, car) {
  if (plan.need < 0.5) return { big: `Al ${nf(car.soc)}%`, small: `De auto zit al op de laadlimiet van ${car.target}%. Niets te doen.` };
  const pct = Math.round(plan.finalSoc);
  const ready = plan.short > 0.5 ? `Haalt ${pct}%` : `Klaar om ${time(plan.readyAt)}`;
  let small;
  if (plan.short > 0.5) small = `Er past maar ${nf(plan.charged, 0)} van ${nf(plan.need, 0)} kWh in de tijd tot vertrek. Kies "Nu vol" of een later vertrek.`;
  else if (plan.sun < 0.5) {
    const nets = plan.active.filter((s) => s.grid > 0);
    small = `${nf(plan.charged, 0)} kWh, alles uit het net${nets.length ? ` (${hh(nets[0].hour)}–${hh(nets[nets.length - 1].hour + 1)}u` + (nets.every((s) => s.price != null) ? ", goedkoopste uren)" : ")") : ""}.`;
    if (ctx.mode === "zon") small += plan.pvTotal < 0.2 ? " Vóór je vertrek komt er geen zon meer." : plan.pvTotal < 5 ? ` Tot je vertrek komt er maar ~${nf(plan.pvTotal, 1)} kWh zon: te weinig.` : " Het zonne-overschot vóór vertrek haalt de 4,1 kW niet die de paal minimaal vraagt.";
  } else small = `${nf(plan.charged, 0)} kWh, waarvan ${nf(plan.sun, 0)} kWh van je eigen dak en ${nf(plan.grid, 0)} kWh uit het net.`;
  return { big: ready, sub: `${pct}% · ${plan.sunShare}% zon`, small };
}

export function PlanCard({ d, ctx }) {
  const { plan, alt } = ctx;
  const car = d.car;
  const h = headline(plan, ctx, car);
  const slots = plan.slots;
  const max = Math.max(1, ...slots.map((s) => Math.max(s.sun + s.grid, s.pv)));
  const every = slots.length > 24 ? 6 : 3;
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span className="mute" style={{ fontSize: 12 }}>Slim laden · vertrek {ctx.depLabel}</span>
        {!d.live && <span className="mute" style={{ fontSize: 11 }}>accu voorbeeld</span>}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-.03em", lineHeight: 1.05 }}>{h.big}</span>
        {h.sub && <span className="num" style={{ fontSize: 15, color: plan.sunShare > 0 ? "var(--sun)" : "var(--mute)" }}>{h.sub}</span>}
      </div>
      <p className="note" style={{ fontSize: 14 }}>{h.small}</p>

      <div className="seg" role="group" aria-label="Laadmodus" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {MODES.map(([k, label]) => (
          <button key={k} aria-pressed={k === ctx.mode} onClick={() => ctx.setMode(k)}>{label}</button>
        ))}
      </div>

      {slots.length > 0 && (
        <div>
          <div style={{ display: "flex", gap: 1.5, alignItems: "flex-end", height: 96, position: "relative" }} role="img" aria-label="Laadplan per uur: zon en net">
            {slots.map((s) => (
              <div key={s.ts} style={{ flex: 1, height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", position: "relative" }} title={`${hh(s.hour)}u · zon ~${nf(s.pv, 1)} kWh${s.price != null ? ` · ${euro(s.price)}` : ""}`}>
                {s.pv > 0.05 && <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(s.pv / max) * 100}%`, borderRadius: 2, background: "var(--sunf)", opacity: 0.16 }} />}
                {s.grid > 0 && <span style={{ height: `${(s.grid / max) * 100}%`, background: "var(--car)", borderRadius: s.sun > 0 ? 0 : "2px 2px 0 0", position: "relative" }} />}
                {s.sun > 0 && <span style={{ height: `${(s.sun / max) * 100}%`, background: "var(--sunf)", borderRadius: "2px 2px 0 0", position: "relative", order: -1 }} />}
                {s.sun + s.grid === 0 && <span style={{ height: 2, background: "var(--chip)", position: "relative" }} />}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 1.5, marginTop: 6 }}>
            {slots.map((s, i) => (
              <span key={s.ts} className="num mute" style={{ flex: 1, fontSize: 10, textAlign: "left", whiteSpace: "nowrap", overflow: "visible", width: 0 }}>
                {i % every === 0 || (s.hour === 0 && i > 0) ? (s.hour === 0 ? "0u" : hh(s.hour)) : ""}
              </span>
            ))}
          </div>
          <div className="legend" style={{ marginTop: 8 }}>
            <span><i style={{ background: "var(--sunf)" }} />laden op zon</span>
            <span><i style={{ background: "var(--car)" }} />laden uit net</span>
            <span><i style={{ background: "var(--sunf)", opacity: 0.25 }} />zonverwachting</span>
          </div>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
        <span style={{ fontSize: 15, fontWeight: 500, marginRight: "auto" }}>Vertrek</span>
        <button className="round" style={{ width: 34, height: 34 }} onClick={() => ctx.shift(-30)} aria-label="Vertrek 30 min eerder">−</button>
        <span className="num" style={{ fontSize: 17, width: 54, textAlign: "center" }}>{time(ctx.departure)}</span>
        <button className="round" style={{ width: 34, height: 34 }} onClick={() => ctx.shift(30)} aria-label="Vertrek 30 min later">+</button>
      </div>
      <div className="seg" role="group" aria-label="Vertrekdag" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {[0, 1, 2].map((n) => (
          <button key={n} aria-pressed={ctx.dayIdx === n} onClick={() => ctx.setDay(n)}>{DAYS[n]}</button>
        ))}
      </div>
      {ctx.ag && (
        <button onClick={() => ctx.setFromAgenda(!ctx.fromAgenda)} className="mute" style={{ border: 0, background: "transparent", padding: 0, fontSize: 12, textAlign: "left", cursor: "pointer" }}>
          {ctx.fromAgenda ? `✓ Vertrek volgt je agenda: ${ctx.ag.title}${ctx.ag.live ? "" : " (voorbeeld)"}` : `Agenda volgen (${ctx.ag.title}, vertrek ${ctx.ag.hhmm})`}
        </button>
      )}

      {alt && (
        <div className="banner" style={{ color: "var(--ink)" }}>
          ☀︎ Blijft de auto tot 17:00 thuis, dan laadt hij ~{alt.sunShare}% op zon ({nf(alt.sun, 0)} kWh){alt.money && plan.money ? `, ${euro(alt.money.netto - plan.money.netto)} extra voor jou` : ""}.
        </div>
      )}

      {plan.money && plan.charged > 0.5 && (
        <div className="grid2" style={{ gap: 8 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="mute" style={{ fontSize: 11 }}>Werkgever vergoedt</span>
            <span className="num" style={{ fontSize: 18 }}>{euro(plan.money.vergoed)}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="mute" style={{ fontSize: 11 }}>Over voor jou</span>
            <span className="num" style={{ fontSize: 18, color: plan.money.netto >= 0 ? "var(--good)" : "var(--bad)" }}>{euro(plan.money.netto)}</span>
          </div>
        </div>
      )}

      {ctx.mode === "direct" && car.plugged && !car.charging && (
        <button className="pill on" style={{ height: 44, borderRadius: 14 }} onClick={() => d.carAction("charging")}>Start nu met laden</button>
      )}
      {car.charging && (
        <button className="pill" style={{ height: 44, borderRadius: 14 }} onClick={() => d.carAction("charging")}>Stop laden</button>
      )}

      <p className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>
        De paal laadt 3-fase, minimaal 4,1 kW. Je panelen (6,48 kWp) halen dat alleen op zonnige uren; daaronder vult het net aan. Het plan rekent met je eigen zonverwachting, EPEX-prijzen en tarieven. De paal volgt het plan pas als Home Assistant de Alfen via Modbus aanstuurt.
      </p>
    </div>
  );
}

