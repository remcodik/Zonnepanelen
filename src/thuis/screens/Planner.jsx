// Slim laden: vol vóór vertrek, zoveel mogelijk zon. Het sterkste scherm.
import { useEffect, useMemo, useRef, useState } from "react";
import { chargePlanner, nextDeparture } from "../derive.js";
import { euro, hh, nf, time, nlDate } from "../format.js";
import { useWerkweek, useTravel, upcoming, toMin, fromMin, nightOf, toggleNight } from "../werkweek.js";
import { findTrip, tripEnergy, rideDay, kppOf, RESERVE_PCT } from "../../../api/_lib/logeer.js";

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
  // Bron van het vertrek: vaste werkweek, agenda of handmatig.
  const [src, setSrc] = useState(saved?.src || (saved && !saved.fromAgenda ? "hand" : "week"));
  const week = useWerkweek();
  const ag = agendaDeparture(d.daily);
  const nuHm = time(Date.now()), at = `${nlDate()}T${nuHm}`;
  const fallback = d.daily.reistijd?.min ?? 30;
  const tr = useTravel(week);
  const komend = upcoming(week, tr.map, fallback, 14, toMin(nuHm));
  const wk = komend[0];
  // Afstand per bestemming: dezelfde plek op een latere dag telt dan ook meteen goed mee.
  const kmOf = Object.fromEntries(komend.filter((u) => u.dest && u.km != null).map((u) => [u.dest.id, u.km]));
  const trip = findTrip(week, { at, departOf: (date) => upcoming(week, tr.map, fallback, 14).find((u) => u.date === date)?.depart, carHome: d.car.live ? d.car.home : null });
  const wkOk = wk && wk.dayOffset <= 3;

  useEffect(() => localStorage.setItem("thuis:vertrek", JSON.stringify({ hhmm, dayOffset, src })), [hhmm, dayOffset, src]);
  useEffect(() => localStorage.setItem("thuis:laadmodus", mode), [mode]);

  let depHhmm = hhmm, depDay = dayOffset, readyHhmm = null, source = "hand";
  if (src === "week" && wkOk) {
    depHhmm = wk.depart; depDay = wk.dayOffset; readyHhmm = wk.ready; source = "week";
  } else if (src === "agenda" && ag) {
    depHhmm = ag.hhmm; source = "agenda";
    depDay = ag.date ? Math.max(0, Math.round((Date.parse(ag.date) - Date.parse(nlDate())) / 86400000)) : 1;
  }
  let departure = nextDeparture({ dayOffset: depDay, hhmm: depHhmm });
  if (departure <= Date.now()) { depDay += 1; departure = nextDeparture({ dayOffset: depDay, hhmm: depHhmm }); }
  // Logeren: laden kan alleen als de auto thuis staat. Ervoor moet hij klaar zijn als je weggaat;
  // ben je al weg, dan begint het plan pas als je terug bent.
  const dagNr = (date) => Math.round((Date.parse(date) - Date.parse(nlDate())) / 86400000);
  let backTs = 0;
  if (trip?.away) {
    backTs = nextDeparture({ dayOffset: dagNr(trip.to), hhmm: trip.back });
    if (departure <= backTs) {
      const na = komend.find((u) => u.date > trip.to && dagNr(u.date) - dagNr(trip.to) <= 3);
      depHhmm = na?.depart || hhmm; readyHhmm = na?.ready || null; source = na ? "week" : "hand";
      depDay = na ? na.dayOffset : dagNr(trip.to) + 1;
      departure = nextDeparture({ dayOffset: depDay, hhmm: depHhmm });
    }
  } else if (trip) {
    const weg = nextDeparture({ dayOffset: dagNr(trip.from), hhmm: trip.leave });
    // Zelf een tijd gekozen op de vertrekdag? Die telt dan.
    if (departure > weg && !(source === "hand" && nlDate(departure) === trip.from)) {
      depHhmm = trip.leave; depDay = dagNr(trip.from); readyHhmm = null; source = "logeer"; departure = weg;
    }
  }
  // Laden moet klaar zijn vóór het voorverwarmen (werkweek), anders vóór vertrek.
  let readyBy = readyHhmm ? nextDeparture({ dayOffset: depDay, hhmm: readyHhmm }) : departure;
  if (readyBy > departure) readyBy -= 86400000; // klaar-tijd valt vóór middernacht
  if (readyBy <= Date.now()) readyBy = departure;

  const houseKw = d.energy.live && d.energy.huis != null ? d.energy.huis / 1000 : undefined;
  // Accu bij thuiskomst = nu min de ritten die nog komen (nooit onder de reserve: dan heb je bijgeladen).
  const kpp = kppOf(d.car);
  const thuisSoc = trip?.away ? Math.min(d.car.soc, Math.max(RESERVE_PCT, Math.round(tripEnergy(trip.legs, { at, start: d.car.soc, kpp, km: kmOf }).end))) : d.car.soc;
  const planCar = useMemo(() => (thuisSoc === d.car.soc ? d.car : { ...d.car, soc: thuisSoc }), [d.car, thuisSoc]);
  const plan = useMemo(() => chargePlanner(d, planCar, { departure: readyBy, mode, houseKw, start: backTs }), [d.forecast, d.prices, d.history, d.settings, planCar, readyBy, mode, houseKw, backTs]);
  const logeer = tripInfo(trip, { d, week, at, km: kmOf, kpp, plan, departure });
  // Wat-als: blijft de auto tot 17:00 thuis, hoeveel zon past er dan in?
  const alt = useMemo(() => {
    if (mode !== "zon") return null;
    const depDate = nlDate(departure);
    const late = nextDeparture({ dayOffset: Math.round((Date.parse(depDate) - Date.parse(nlDate())) / 86400000), hhmm: "17:00" });
    if (late <= departure) return null;
    const p = chargePlanner(d, planCar, { departure: late, mode: "zon", houseKw, start: backTs });
    return p.sun > plan.sun + 1 ? p : null;
  }, [d.forecast, d.prices, d.history, d.settings, planCar, departure, mode, houseKw, backTs, plan.sun]);

  const dayName = (() => {
    const diff = Math.round((Date.parse(nlDate(departure)) - Date.parse(nlDate())) / 86400000);
    if (diff >= 0 && diff < 3) return DAYS[diff].toLowerCase();
    return new Date(departure).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "Europe/Amsterdam" });
  })();
  const manual = (h, n) => { setSrc("hand"); setHhmm(h); setDay(n); };
  return {
    trip: logeer, planCar, vannacht: week.nights.includes(nightOf()), wisselVannacht: () => toggleNight(nightOf()),
    source, wk: wkOk ? wk : null, wakeMin: week.wake, readyBy,
    setSource: (v) => { if (v === "hand") manual(depHhmm, depDay); else setSrc(v); },
    fromAgenda: source === "agenda",
    setFromAgenda: (on) => (on ? setSrc("agenda") : manual(depHhmm, depDay)),
    plan, alt, mode, setMode, departure, depLabel: `${dayName} ${time(departure)}`,
    hhmm: depHhmm, ag,
    setHhmm: (v) => manual(v, depDay),
    sunProfile: sunProfile(d, nlDate(departure)),
    shift: (min) => manual(hhmmAdd(depHhmm, min), depDay),
    setDay: (n) => manual(depHhmm, n),
    dayIdx: Math.round((Date.parse(nlDate(departure)) - Date.parse(nlDate())) / 86400000),
  };
}

const dagKort = (date) => {
  const n = Math.round((Date.parse(date) - Date.parse(nlDate())) / 86400000);
  return n === 0 ? "vandaag" : n === 1 ? "morgen" : new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", ...(n > 6 ? { day: "numeric", month: "long" } : {}), timeZone: "UTC" });
};

// Wat de schermen over de logeerdagen vertellen. nu = de eerstvolgende rit hoort er al bij.
function tripInfo(trip, { d, week, at, km, kpp, plan, departure }) {
  if (!trip) return null;
  const nu = trip.away || nlDate(departure) === trip.from;
  const start = trip.away ? d.car.soc : nu ? plan.finalSoc : d.car.target;
  const reken = (pct) => tripEnergy(trip.legs, { at, start: pct, kpp, km });
  const e = reken(start), tot = dagKort(trip.to), bij = (x) => `laad uiterlijk ${dagKort(x.laag)} onderweg bij, samen zo'n ${x.bijKwh} kWh`;
  const kmTxt = `${e.exact ? "" : "ongeveer "}${e.km} km`;
  let let1 = null, zetLimiet = null;
  if (e.laag && trip.away) let1 = `Met ${nf(start)}% nu haal je het niet tot thuis: ${bij(e)}.`;
  else if (!e.past) { const vol = reken(100); let1 = `Zelfs vol is niet genoeg: ${bij(vol)}.`; if (d.car.target < 100) zetLimiet = 100; }
  else if (d.car.target < e.limit) { let1 = `Je laadlimiet van ${d.car.target}% is te laag. Zet hem voor deze keer op ${e.limit}%.`; zetLimiet = e.limit; }
  else if (e.laag) let1 = `Er is te weinig tijd om genoeg te laden: hij haalt ${nf(start)}%. Zet "Nu vol laden" aan, of ${bij(e)}.`;
  return {
    ...trip, ...e, nu, start, tot, label: `t/m ${tot}`, let1, zetLimiet, kmTxt,
    van: dagKort(trip.from), vrijVertrek: !rideDay(week, trip.from),
    // Zin bij de accubalk. Thuis: op de laadlimiet `pct` die je sleept; onderweg: vanaf de accu van nu.
    zin: (pct) => {
      const x = trip.away ? e : reken(pct), met = trip.away ? `Met ${nf(start)}% nu` : `Op ${pct}%`;
      const kop = `Tot je ${tot} weer thuis bent rijd je ${kmTxt}.`;
      if (x.laag && !trip.away && pct < e.limit) return `${kop} ${met} is dat te krap: ${e.past ? `kies ${e.limit}%` : `laad thuis tot 100% en ${bij(reken(100))}`}.`;
      return x.laag ? `${kop} ${met} is dat te krap: ${bij(x)}.` : `${kop} ${met} houd je daarna ${Math.round(x.end * kpp)} km over.`;
    },
  };
}

// Instraling per uur (0..1) voor de vertrekdag: kleurt het spoor van de schuif.
function sunProfile(d, date) {
  const hrs = (d.forecast?.hours || []).filter((h) => h.t.startsWith(date));
  const max = Math.max(1, ...hrs.map((h) => h.w));
  return Array.from({ length: 24 }, (_, h) => (hrs.find((x) => Number(x.t.slice(11, 13)) === h + 1)?.w || 0) / max);
}

const DEP_MIN = 5 * 60, DEP_MAX = 23 * 60;

function Switch({ on, onChange, label, disabled }) {
  return (
    <button className="switch" aria-label={label} aria-pressed={on} onClick={onChange} disabled={disabled}>
      <span />
    </button>
  );
}

function Row({ icon, color, title, sub, children }) {
  return (
    <div className="setrow">
      <span className="ic" style={{ background: color }}>{icon}</span>
      <div className="t"><b>{title}</b>{sub && <span>{sub}</span>}</div>
      {children}
    </div>
  );
}

const IC = {
  sun: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  bolt: <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8z" /></svg>,
  heat: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M8 4c-1.5 2 1.5 3 0 5M12 4c-1.5 2 1.5 3 0 5M16 4c-1.5 2 1.5 3 0 5M4 14h16v3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" /></svg>,
  cal: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
};

export function headline(plan, ctx, car) {
  if (ctx.trip?.away) return {
    big: `Weg tot ${ctx.trip.tot} ${ctx.trip.back}`,
    small: plan.need < 0.5 ? "De auto staat niet thuis. Bij terugkomst hoeft hij niet te laden." : `Tot dan plan ik niets aan je eigen paal. Daarna ${nf(plan.charged, 0)} kWh, klaar om ${time(plan.readyAt)}.`,
  };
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

function DepartureControl({ ctx }) {
  const [v, setV] = useState(toMin(time(ctx.departure)));
  useEffect(() => setV(toMin(time(ctx.departure))), [ctx.departure]);
  const pct = ((v - DEP_MIN) / (DEP_MAX - DEP_MIN)) * 100;
  // Spoor: zon-intensiteit per uur als amber gloed, gevuld tot de duim.
  const stops = [];
  for (let h = 5; h <= 23; h++) {
    const x = (((h * 60) - DEP_MIN) / (DEP_MAX - DEP_MIN)) * 100;
    const a = Math.round((ctx.sunProfile[h - 1] || 0) * 70);
    stops.push(`color-mix(in srgb, var(--sunf) ${a}%, var(--chip)) ${x.toFixed(1)}%`);
  }
  const track = `linear-gradient(90deg, color-mix(in srgb, var(--ink) 10%, transparent) 0 ${pct}%, transparent ${pct}%), linear-gradient(90deg, ${stops.join(",")})`;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 15, fontWeight: 500 }}>Vertrek</span>
        <span className="num" style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-.04em" }}>{fromMin(v)}</span>
      </div>
      <input
        className="rng"
        type="range"
        min={DEP_MIN}
        max={DEP_MAX}
        step={15}
        value={v}
        aria-label="Vertrektijd"
        style={{ "--track": track }}
        onChange={(e) => setV(+e.target.value)}
        onPointerUp={() => ctx.setHhmm(fromMin(v))}
        onKeyUp={() => ctx.setHhmm(fromMin(v))}
        onTouchEnd={() => ctx.setHhmm(fromMin(v))}
      />
      <div className="ticks"><span>05</span><span>08</span><span>11</span><span>14</span><span>17</span><span>20</span><span>23</span></div>
      <div className="seg" role="group" aria-label="Vertrekdag" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {[0, 1, 2].map((n) => (
          <button key={n} aria-pressed={ctx.dayIdx === n} onClick={() => ctx.setDay(n)}>{DAYS[n]}</button>
        ))}
      </div>
      {ctx.wk && (
        <Row icon={IC.cal} color="var(--good)" title="Volg werkweek" sub={`${ctx.wk.dest ? ctx.wk.dest.name : "Werk"} ${ctx.wk.arrive} · vertrek ${ctx.wk.depart} · laden klaar ${ctx.wk.ready}`}>
          <Switch label="Volg werkweek" on={ctx.source === "week"} onChange={() => ctx.setSource(ctx.source === "week" ? "hand" : "week")} />
        </Row>
      )}
      {ctx.ag && (
        <Row icon={IC.cal} color="var(--grid)" title="Volg agenda" sub={`${ctx.ag.title} · vertrek ${ctx.ag.hhmm}${ctx.ag.live ? "" : " (voorbeeld)"}`}>
          <Switch label="Volg agenda" on={ctx.source === "agenda"} onChange={() => ctx.setFromAgenda(ctx.source !== "agenda")} />
        </Row>
      )}
      <span className="mute" style={{ fontSize: 11 }}>Het oranje in de schuif is de verwachte zon die dag.</span>
    </div>
  );
}

export function LimitSlider({ d, car }) {
  const [v, setV] = useState(car.target);
  const timer = useRef();
  useEffect(() => setV(car.target), [car.target]);
  const pct = ((v - 50) / 50) * 100;
  const change = (x) => {
    setV(x);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => d.carAction("limit", x), 500);
  };
  const km = car.range != null && car.soc > 0 ? Math.round((car.range / car.soc) * v) : null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: 15, fontWeight: 500 }}>Laadlimiet</span>
        <span>
          <span className="num" style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-.04em" }}>{v}%</span>
          {km && <span className="mute" style={{ fontSize: 13, marginLeft: 8 }}>~{km} km</span>}
        </span>
      </div>
      <input className="rng" type="range" min="50" max="100" step="10" value={v} aria-label="Laadlimiet" style={{ "--p": `${pct}%`, "--fill": "var(--car)" }} onChange={(e) => change(+e.target.value)} />
      <div className="ticks"><span>50</span><span>60</span><span>70</span><span>80</span><span>90</span><span>100</span></div>
      {v === 100 && <span style={{ fontSize: 12, color: "var(--sun)" }}>100% alleen voor lange ritten: dagelijks 80% is beter voor de accu.</span>}
    </div>
  );
}

// Eenmalige laadinstellingen (Instellingen › Slim laden).
export function LaadSetup({ d, ctx }) {
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Row icon={IC.sun} color="var(--sunf)" title="Zon voorrang" sub={ctx.mode === "goedkoop" ? "Uit: laadt in de goedkoopste uren" : "Eerst laden op eigen zon, rest in goedkope uren"}>
          <Switch label="Zon voorrang" on={ctx.mode === "zon"} disabled={ctx.mode === "direct"} onChange={() => ctx.setMode(ctx.mode === "zon" ? "goedkoop" : "zon")} />
        </Row>
      <LimitSlider d={d} car={d.car} />
      <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>Nu vol laden en voorverwarmen staan bij Auto, omdat je die vaak aanpast.</span>
    </div>
  );
}

export function PlanCard({ d, ctx, go }) {
  const { plan, alt } = ctx;
  const car = d.car;
  const h = headline(plan, ctx, car);
  const weg = ctx.trip && !ctx.trip.away && ctx.trip.nu ? ctx.trip : null;
  const slots = plan.slots;
  const max = Math.max(1, ...slots.map((s) => Math.max(s.sun + s.grid, s.pv)));
  const every = slots.length > 24 ? 6 : 3;
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span className="mute" style={{ fontSize: 12 }}>Slim laden · vertrek {ctx.depLabel}{ctx.source === "week" && ctx.readyBy < ctx.departure ? ` · klaar vóór ${time(ctx.readyBy)}` : ""}</span>
        {!d.live && <span className="mute" style={{ fontSize: 11 }}>accu voorbeeld</span>}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-.03em", lineHeight: 1.05 }}>{h.big}</span>
        {h.sub && <span className="num" style={{ fontSize: 15, color: plan.sunShare > 0 ? "var(--sun)" : "var(--mute)" }}>{h.sub}</span>}
      </div>
      <p className="note" style={{ fontSize: 14 }}>{h.small}{weg ? ` Daarna staat de auto pas ${weg.tot} weer thuis.` : ""}</p>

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

      <DepartureControl ctx={ctx} />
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

      <div style={{ borderTop: "1px solid var(--line)", paddingTop: 2 }}>
        <Row icon={IC.bolt} color="var(--car)" title="Nu vol laden" sub={ctx.mode === "direct" ? "Laadt meteen op 11 kW, negeert het plan" : "Overrulet het plan als je snel weg moet"}>
          <Switch
            label="Nu vol laden"
            on={ctx.mode === "direct"}
            onChange={() => {
              const on = ctx.mode !== "direct";
              ctx.setMode(on ? "direct" : "zon");
              if (on && car.plugged && !car.charging) d.carAction("charging");
              if (!on && car.charging) d.carAction("charging");
            }}
          />
        </Row>
        <Row icon={IC.heat} color="#E5484D" title="Voorverwarmen" sub={car.climate ? "Auto warmt op" : "Cabine op temperatuur voor vertrek"}>
          <Switch label="Voorverwarmen" on={car.climate} onChange={() => d.carAction("climate")} />
        </Row>
      </div>

      {go && (
        <button className="set-link" onClick={() => go("instellingen", "laden")}>
          <span>Laadlimiet {car.target}% · zon voorrang {ctx.mode === "goedkoop" ? "uit" : "aan"}</span><span className="mute">Instellingen ›</span>
        </button>
      )}

      <p className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>
        De paal laadt 3-fase, minimaal 4,1 kW. Je panelen (6,48 kWp) halen dat alleen op zonnige uren; daaronder vult het net aan. Het plan rekent met je eigen zonverwachting, EPEX-prijzen en tarieven. De paal volgt het plan pas als Home Assistant de Alfen via Modbus aanstuurt.
      </p>
    </div>
  );
}

