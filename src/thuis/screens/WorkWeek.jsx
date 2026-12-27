// Vaste werkweek: herhaalt elke week, rekent terug vanaf "op werk om 07:30".
import { useEffect, useState } from "react";
import { useWerkweek, useTravel, setWeek, upcoming, toMin, fromMin, chooseDest, comingHolidays, weekday, HOME, WEEK_DEFAULT } from "../werkweek.js";
import DestPicker from "./DestPicker.jsx";
import { mapsLinks } from "../../../api/_lib/maps.js";
import { time, nf } from "../format.js";

const DAYNAMES = ["Zo", "Ma", "Di", "Wo", "Do", "Vr", "Za"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const A_MIN = 6 * 60, A_MAX = 10 * 60;

function dayName(date, offset) {
  if (offset === 0) return "Vandaag";
  if (offset === 1) return "Morgen";
  const t = new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Pick({ label, value, options, onChange, unit = "min" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span className="mute" style={{ fontSize: 12 }}>{label}</span>
      <div className="seg" role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }}>
        {options.map((o) => <button key={o} aria-pressed={value === o} onClick={() => onChange(o)}>{o} {unit}</button>)}
      </div>
    </div>
  );
}

// Route klaarzetten vóór je instapt: Google Maps of Apple Maps. Met CarPlay komt de
// route daarna vanzelf op het autoscherm. Rechtstreeks naar de Škoda-navigatie sturen
// kan de officiële Škoda-koppeling niet.
export function RouteKnoppen({ dest, compact }) {
  const l = mapsLinks(dest);
  if (!l) return null;
  const st = { flex: 1, textAlign: "center", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: compact ? 32 : 40, fontSize: compact ? 13 : 14 };
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span className="mute" style={{ fontSize: 12, flex: "none" }}>Route</span>
      <a className="pill on" href={l.google} target="_blank" rel="noopener" style={st}>Google Maps</a>
      <a className="pill" href={l.apple} target="_blank" rel="noopener" style={st}>Apple Maps</a>
    </div>
  );
}

// Tijdlijn: laden klaar → voorverwarmen → vertrek → op werk.
function Timeline({ p }) {
  const steps = [
    { k: "Laden klaar", v: p.ready, c: "var(--car)" },
    { k: "Verwarmen", v: p.preheat, c: "#E5484D" },
    { k: "Vertrek", v: p.depart, c: "var(--ink)" },
    { k: "Op werk", v: p.arrive, c: "var(--good)" },
  ];
  return (
    <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 4 }}>
      <span style={{ position: "absolute", left: "12.5%", right: "12.5%", top: 6, height: 2, background: "var(--line)" }} />
      {steps.map((s) => (
        <div key={s.k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, position: "relative" }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: s.c, boxShadow: "0 0 0 4px var(--card)" }} />
          <span className="num" style={{ fontSize: 19, fontWeight: 500, letterSpacing: "-.03em" }}>{s.v}</span>
          <span className="mute" style={{ fontSize: 11, textAlign: "center" }}>{s.k}</span>
        </div>
      ))}
    </div>
  );
}

// Snelknoppen per dag: Thuis, je twee laatste favorieten en Zoek. Tik = alleen die dag.
function QuickDest({ n, week, onMore }) {
  const cur = n.dest?.id;
  const top = (week.places || []).slice(0, 2);
  // Gekozen plaats direct na Thuis, daarna de andere favorieten.
  const favs = n.dest && !n.home ? [n.dest, ...top.filter((p) => p.id !== cur)] : top;
  const chip = (on) => ({ border: 0, cursor: "pointer", flex: "none", display: "flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 999, fontSize: 13, font: "inherit", background: on ? "var(--ink)" : "var(--chip)", color: on ? "var(--bg)" : "var(--ink)", maxWidth: 160 });
  return (
    <div style={{ display: "flex", gap: 6, overflowX: "auto", padding: "4px 0 12px", scrollbarWidth: "none" }}>
      <button style={chip(n.home)} aria-pressed={!!n.home} onClick={() => (!n.home ? chooseDest(n.date, HOME, false) : week.destOn?.[n.date]?.home ? chooseDest(n.date, null, false) : onMore())}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" /></svg>Thuis
      </button>
      {favs.map((p) => (
        <button key={p.id} style={chip(cur === p.id)} aria-pressed={cur === p.id} onClick={() => chooseDest(n.date, p, false)}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
        </button>
      ))}
      <button style={{ ...chip(false), background: "transparent", color: "var(--grid)" }} onClick={onMore}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>{favs.length ? "Andere" : "Kies bestemming"}
      </button>
    </div>
  );
}

// Een tik op Thuis of een plaats geldt alleen voor die datum. Zeg dat, en maak "elke week" één tik ver:
// anders krijg je de week erna toch weer een wekker.
function Geldt({ n, week }) {
  const wd = weekday(n.date);
  const los = Boolean(week.destOn?.[n.date]) && week.dest?.[wd]?.id !== n.dest?.id;
  if (!los && !n.home) return null;
  const dag = new Date(`${n.date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" });
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "0 0 12px", marginTop: -4 }}>
      <span className="mute" style={{ fontSize: 12 }}>{los ? `Alleen deze ${dag}` : `Elke ${dag}`}{!n.home ? "" : week.homeWake ? `, wekker ${week.homeWake}` : ", geen wekker"}</span>
      {los && <button className="badge" style={{ border: 0, cursor: "pointer", flex: "none" }} onClick={() => chooseDest(n.date, n.dest, true)}>Maak elke {dag}</button>}
    </div>
  );
}

// setup = Instellingen › Werkweek en wekker: werkdagen, tijd en marges.
// Zonder setup (Laden): wat er deze week gebeurt, bestemming per dag, vrij en vakantie.
export default function WorkWeek({ d, setup, go }) {
  const week = useWerkweek();
  const [open, setOpen] = useState(!!setup);
  const [picking, setPicking] = useState(null);
  const tr = useTravel(week);
  const [arr, setArr] = useState(toMin(week.arrive));
  useEffect(() => setArr(toMin(week.arrive)), [week.arrive]);
  const r = d.daily.reistijd || {};
  const travel = r.min ?? 30;
  const next = upcoming(week, tr.map, travel, 5, toMin(time(Date.now())), true);
  const first = next.find((n) => !n.home);
  const pct = ((arr - A_MIN) / (A_MAX - A_MIN)) * 100;
  const holidays = week.on ? comingHolidays(week) : [];
  const toggleSkip = (date) => setWeek((w) => ({ skip: w.skip.includes(date) ? w.skip.filter((x) => x !== date) : [...w.skip, date] }));

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="mute" style={{ fontSize: 12 }}>Werkweek · herhaalt elke week</span>
          <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em" }}>
            {!week.on ? "Uit" : first ? `${dayName(first.date, first.dayOffset)}: vertrek ${first.depart}` : "Geen werkdagen gepland"}
          </span>
        </div>
        {setup ? <button className="switch" aria-label="Werkweek aan" aria-pressed={week.on} onClick={() => setWeek({ on: !week.on })}><span /></button>
          : go && <button className="badge" style={{ border: 0, cursor: "pointer" }} onClick={() => go("instellingen", "werk")}>Rooster</button>}
      </div>

      {!setup && !week.on && go && <button className="pill" onClick={() => go("instellingen", "werk")}>Werkweek aanzetten</button>}
      {!setup && week.on && first && (
        <>
          <Timeline p={first} />
          <p className="note" style={{ fontSize: 13 }}>
            {first.google
              ? `${first.travel} min rijden naar ${first.dest.name} met het verwachte verkeer om ${first.depart} (Google, ${nf(first.km, 1)} km)`
              : first.dest
                ? `${first.travel} min reistijd naar ${first.dest.name} (schatting; Google-rijtijd volgt zodra de sleutel en je thuisadres zijn ingesteld)`
                : `Kies hieronder per dag waar je heen gaat; tot dan reken ik met ${first.travel} min reistijd${r.live ? "" : " (voorbeeld)"}`}{week.buffer ? ` + ${week.buffer} min marge.` : " (geen marge)."} De auto warmt {week.preheat} min op terwijl de kabel er nog in zit, dus met stroom van de paal en niet uit de accu. Laden is {week.readyBefore ? `${week.readyBefore} min daarvoor` : "dan"} klaar.
          </p>
          <RouteKnoppen dest={first.dest} />
        </>
      )}

      {week.on && setup && (
        <>
          <div className="seg" role="group" aria-label="Werkdagen" style={{ gridTemplateColumns: "repeat(7,minmax(0,1fr))" }}>
            {ORDER.map((i) => (
              <button key={i} aria-pressed={week.days[i]} onClick={() => setWeek((w) => ({ days: w.days.map((v, j) => (j === i ? !v : v)) }))}>{DAYNAMES[i]}</button>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>Op werk om</span>
              <span className="num" style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-.04em" }}>{fromMin(arr)}</span>
            </div>
            <input className="rng" type="range" min={A_MIN} max={A_MAX} step={15} value={arr} aria-label="Aankomsttijd werk"
              style={{ "--p": `${pct}%`, "--fill": "var(--good)" }}
              onChange={(e) => setArr(+e.target.value)}
              onPointerUp={() => setWeek({ arrive: fromMin(arr) })}
              onKeyUp={() => setWeek({ arrive: fromMin(arr) })}
              onTouchEnd={() => setWeek({ arrive: fromMin(arr) })} />
            <div className="ticks"><span>06</span><span>07</span><span>08</span><span>09</span><span>10</span></div>
          </div>
        </>
      )}
      {week.on && setup && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 15, fontWeight: 500 }}>Wekker bij thuiswerken</span>
            <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {week.homeWake && <input type="time" value={week.homeWake} aria-label="Wekkertijd bij thuiswerken" onChange={(e) => e.target.value && setWeek({ homeWake: e.target.value })}
                style={{ font: "inherit", fontSize: 16, color: "var(--ink)", background: "var(--chip)", border: 0, borderRadius: 10, padding: "6px 10px" }} />}
              <button className="switch" aria-label="Wekker bij thuiswerken aan" aria-pressed={!!week.homeWake} onClick={() => setWeek({ homeWake: week.homeWake ? null : WEEK_DEFAULT.homeWake })}><span /></button>
            </span>
          </div>
          <b style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>Komende werkdagen: bestemming, vrij, vakantie</b>

          <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--line)" }}>
            {next.map((n) => (
              <div key={n.date} style={{ borderBottom: "1px solid var(--line)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 0 4px" }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{dayName(n.date, n.dayOffset)}</span>
                  <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span className="num" style={{ fontSize: 14, color: n.home ? "var(--mute)" : undefined }}>{n.home ? "thuis" : n.depart}</span>
                    <button className="badge" style={{ border: 0, cursor: "pointer", alignSelf: "center" }} onClick={() => toggleSkip(n.date)}>Vrij nemen</button>
                  </span>
                </div>
                {picking === n.date ? (
                  <DestPicker date={n.date} week={week} onClose={() => setPicking(null)} />
                ) : n.home ? (
                  <QuickDest n={n} week={week} onMore={() => setPicking(n.date)} />
                ) : (<>
                  <QuickDest n={n} week={week} onMore={() => setPicking(n.date)} />
                  {n.dest && (
                    <div style={{ display: "flex", gap: 6, alignItems: "center", padding: "0 0 12px", marginTop: -4, color: "var(--mute)", fontSize: 12 }}>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {n.google ? `${n.travel} min rijden · ${nf(n.km, 1)} km met verwacht verkeer` : `${n.travel} min reistijd (schatting)`}
                      </span>
                    </div>
                  )}
                </>)}
                {picking !== n.date && <Geldt n={n} week={week} />}
              </div>
            ))}
            {holidays.map((h) => (
              <div key={h.date} className="row" style={{ justifyContent: "space-between", gap: 10 }}>
                <span className="mute" style={{ fontSize: 14 }}>{dayName(h.date, h.dayOffset)} · {h.name}, vrij</span>
                <button className="badge" style={{ border: 0, cursor: "pointer", alignSelf: "center", flex: "none" }} onClick={() => setWeek((w) => ({ work: [...(w.work || []), h.date] }))}>Toch werken</button>
              </div>
            ))}
            {week.skip.map((s) => (
              <div key={s} className="row" style={{ justifyContent: "space-between" }}>
                <span className="mute" style={{ fontSize: 14 }}>{dayName(s, -1)} · vrij</span>
                <button className="badge" style={{ border: 0, cursor: "pointer", alignSelf: "center" }} onClick={() => toggleSkip(s)}>Toch werken</button>
              </div>
            ))}
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span style={{ fontSize: 14 }}>Vakantie t/m</span>
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="date" value={week.offUntil || ""} onChange={(e) => setWeek({ offUntil: e.target.value || null })}
                  style={{ font: "inherit", fontSize: 14, color: "var(--ink)", background: "var(--chip)", border: 0, borderRadius: 10, padding: "6px 10px" }} />
                {week.offUntil && <button className="badge" style={{ border: 0, cursor: "pointer" }} onClick={() => setWeek({ offUntil: null })}>Wis</button>}
              </span>
            </div>
          </div>

        </>
      )}
      {week.on && !setup && next.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", borderTop: "1px solid var(--line)" }}>
          {next.map((n) => (
            <div key={n.date} className="row" style={{ justifyContent: "space-between", gap: 10, padding: "9px 0" }}>
              <span style={{ fontSize: 14, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {dayName(n.date, n.dayOffset)} <span className="mute">· {n.home ? "thuis" : n.dest?.name || "werk"}</span>
              </span>
              <span className="num" style={{ fontSize: 14, flex: "none", color: n.home ? "var(--mute)" : undefined }}>{n.home ? "–" : n.depart}</span>
            </div>
          ))}
          {go && <button className="pill" style={{ marginTop: 10 }} onClick={() => go("instellingen", "werk")}>Bestemming, vrij of vakantie aanpassen</button>}
        </div>
      )}
      {week.on && setup && (
        <>
          {open && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <Pick label="Marge op reistijd" value={week.buffer} options={[0, 5, 10, 15, 20]} onChange={(v) => setWeek({ buffer: v })} />
              <Pick label="Voorverwarmen" value={week.preheat} options={[10, 15, 20, 30]} onChange={(v) => setWeek({ preheat: v })} />
              <Pick label="Laden klaar vóór verwarmen" value={week.readyBefore} options={[0, 15, 30, 60]} onChange={(v) => setWeek({ readyBefore: v })} />
              <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>Advies: 10 min marge, 15 min verwarmen rond 0–5 °C en 20–30 min bij vorst of ijs op de ruiten. Laden 15 min eerder klaar geeft de paal speling als het plan uitloopt.</span>
            </div>
          )}
          <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>De laadplanner in Laden volgt dit rooster. Automatisch voorverwarmen en de paal aansturen gebeurt zodra Home Assistant draait; tot dan rekent de app alleen.</span>
        </>
      )}
    </div>
  );
}
