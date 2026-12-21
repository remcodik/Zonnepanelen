import { useMemo, useState } from "react";
import { solar, prices, salderingDays, solarSeries } from "../derive.js";
import Bars from "./Bars.jsx";
import { kwh, euro, hh, dayLabel } from "../format.js";
import { P, Icon } from "../icons.jsx";
import Verbanden from "./Verbanden.jsx";
import { Panelen, ZonWaarde } from "./ZonExtra.jsx";
import Zuinig from "./Zuinig.jsx";
import Dynamisch from "./Dynamisch.jsx";
import { DeltaBar, DeltaChip, PriceRange } from "../viz.jsx";

const SUBS = [
  ["zuinig", "Zuinig"],
  ["zon", "Zon"],
  ["verbanden", "Verbanden"],
  ["prijzen", "Prijzen"],
];

const PERIODS = [
  ["dag", "Dag"],
  ["week", "Week"],
  ["maand", "Maand"],
  ["jaar", "Jaar"],
];

function Zon({ d }) {
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const diff = s.prevYtd ? Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100) : null;
  const [period, setPeriod] = useState("maand");
  const series = useMemo(() => solarSeries(s, period), [s, period]);
  return (
    <>
      <div className="card" style={{ padding: "22px 20px", display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ marginBottom: 18 }}>
          <DeltaBar big label={`${s.year} tot nu`} pct={diff} better="higher" base={`${s.prevYear} op dezelfde dag`} />
        </div>
        <span className="mute" style={{ fontSize: 13 }}>Opgewekt sinds {s.first ? dayLabel(s.first) : "start"}</span>
        <span className="num" style={{ fontSize: 52, fontWeight: 500, lineHeight: 1, letterSpacing: "-.05em" }}>
          {kwh(s.lifetime, 0)}
          <span className="mute" style={{ fontSize: 20, letterSpacing: 0 }}> kWh</span>
        </span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          <Stat k="Beste dag" v={s.best ? `${kwh(s.best.wh)} kWh` : "–"} s={s.best ? dayLabel(s.best.date) : ""} />
          <Stat k={`Waarde ${s.year}`} v={s.value ? `≈ ${euro(s.value.eur, 0)}` : "–"} s={s.value ? "met saldering" : "tarief invullen"} color="var(--good)" />
          <Stat k={`${s.year} tot nu`} v={`${kwh(s.ytd, 0)} kWh`} s={diff != null ? `${diff >= 0 ? "+" : "−"}${Math.abs(diff)}% vs ${s.prevYear}` : ""} sColor={diff != null && diff < 0 ? "var(--bad)" : "var(--good)"} />
        </div>
      </div>

      <ZonWaarde d={d} />
      <Panelen d={d} />

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <span className="mute" style={{ fontSize: 12 }}>Opbrengst</span>
        {series.kpi ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <DeltaChip pct={series.kpi.pct} better="higher" size={20} />
            <span className="mute" style={{ fontSize: 13 }}>{series.kpi.label}</span>
          </div>
        ) : <h2 className="h2b" style={{ lineHeight: 1.3 }}>{series.text}</h2>}
        <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
          {PERIODS.map(([k, label]) => (
            <button key={k} aria-pressed={k === period} onClick={() => setPeriod(k)}>{label}</button>
          ))}
        </div>
        <Bars bars={series.bars} fmt={(v) => (v == null ? "–" : `${kwh(v, period === "dag" ? 1 : 0)} kWh`)} />
        {series.bars.some((b) => b.prev != null) && (
          <div className="legend">
            <span><i style={{ background: "var(--bar)" }} />vorig jaar</span>
            <span><i style={{ background: "var(--sunf)" }} />nu</span>
          </div>
        )}
        {s.outages.length > 0 && (
          <p className="note">
            <b>Dagen zonder opbrengst in {s.year}:</b> {s.outages.map((o) => `${dayLabel(o.from).replace(/ \d{4}$/, "")} t/m ${dayLabel(o.to).replace(/ \d{4}$/, "")} (${o.n} dagen)`).join(", ")}.
          </p>
        )}
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 className="h2">{s.year}, elke dag</h2>
          <span className="mute" style={{ fontSize: 12 }}>{s.dayCount} dagen</span>
        </div>
        <div className="hm" role="img" aria-label={`Dagopbrengst ${s.year} als heatmap`}>
          {s.cells.map((c, i) => (
            <i key={i} className={c} />
          ))}
        </div>
        <div className="mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 11 }}>
          <span>jan</span><span>apr</span><span>jul</span><span>okt</span><span>dec</span>
        </div>
        <div className="mute" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11 }}>
          <span>Minder</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="hm" style={{ display: "inline-flex", width: 8, aspectRatio: "1" }}><i className={`l${n}`} style={{ width: 8, height: 8 }} /></span>
          ))}
          <span>Meer</span>
          <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 5 }}>
            <span className="hm" style={{ display: "inline-flex", width: 8, aspectRatio: "1" }}><i className="l0" style={{ width: 8, height: 8 }} /></span>geen data
          </span>
        </div>
      </div>
    </>
  );
}

function Stat({ k, v, s, color, sColor }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span className="mute" style={{ fontSize: 11 }}>{k}</span>
      <span className="num" style={{ fontSize: 17, fontWeight: 500, color }}>{v}</span>
      <span style={{ fontSize: 11, color: sColor || "var(--mute)" }}>{s}</span>
    </div>
  );
}

export function PriceBars({ pr, height = 110 }) {
  const span = Math.max(0.01, pr.hi - pr.lo);
  const third = span / 3;
  return (
    <div style={{ display: "flex", gap: 2, alignItems: "flex-end", height }}>
      {pr.hours.map((h, i) => {
        const col = h.price <= pr.lo + third ? "var(--grid)" : h.price >= pr.hi - third ? "var(--sunf)" : "var(--bar)";
        return (
          <span
            key={h.t}
            title={`${h.tomorrow ? "morgen" : "vandaag"} ${hh(h.hour)}u · ${euro(h.price, 3)}`}
            style={{
              flex: 1,
              borderRadius: 2,
              height: Math.round(12 + ((h.price - pr.lo) / span) * (height - 14)),
              background: col,
              opacity: pr.idx >= 0 && i < pr.idx ? 0.45 : 1,
              outline: i === pr.idx ? "2px solid var(--ink)" : "none",
              outlineOffset: 2,
              marginLeft: h.tomorrow && !pr.hours[i - 1]?.tomorrow ? 6 : 0,
            }}
          />
        );
      })}
    </div>
  );
}

function Prijzen({ d }) {
  const pr = useMemo(() => prices(d), [d.prices]);
  const days = salderingDays();
  if (!pr) return <><div className="banner">Nog geen prijzen geladen.</div><Dynamisch /></>;
  const when = (h) => `${h.tomorrow ? "Morgen" : "Vandaag"} · ${euro(h.price)}/kWh`;
  return (
    <>
      <div className="card"><PriceRange pr={pr} /></div>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="mute" style={{ fontSize: 13 }}>Stroom nu{pr.now ? ` · ${hh(pr.now.hour)}–${hh(pr.now.hour + 1)}u` : ""}</span>
            <span className="num" style={{ fontSize: 48, fontWeight: 500, lineHeight: 1, letterSpacing: "-.05em" }}>{pr.now ? euro(pr.now.price) : "–"}</span>
          </div>
          <div className="mute" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2, fontSize: 12 }}>
            <span>per kWh, incl. btw</span>
            <span>gem. vandaag {euro(pr.avg)}</span>
          </div>
        </div>
        <div>
          <PriceBars pr={pr} />
          <div className="mute" style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11 }}>
            <span className="num">00</span><span className="num">12</span>
            {pr.hasTomorrow ? <><span style={{ color: "var(--ink)", fontWeight: 500 }}>morgen</span><span className="num">12</span></> : null}
            <span className="num">23</span>
          </div>
        </div>
        <div className="legend">
          <span><i style={{ background: "var(--grid)" }} />goedkoop</span>
          <span><i style={{ background: "var(--bar)" }} />gemiddeld</span>
          <span><i style={{ background: "var(--sunf)" }} />duur</span>
        </div>
        {!pr.hasTomorrow && <p className="note">Prijzen voor morgen komen rond 13:00.</p>}
      </div>

      <div className="grid2">
        <div className="tile">
          <span className="k">Goedkoopst</span>
          <span className="num" style={{ fontSize: 22, fontWeight: 500 }}>{hh(pr.min.hour)}–{hh(pr.min.hour + 1)}u</span>
          <span style={{ fontSize: 12, color: "var(--grid)", fontWeight: 500 }}>{when(pr.min)}</span>
        </div>
        <div className="tile">
          <span className="k">Duurst</span>
          <span className="num" style={{ fontSize: 22, fontWeight: 500 }}>{hh(pr.max.hour)}–{hh(pr.max.hour + 1)}u</span>
          <span style={{ fontSize: 12, color: "var(--sun)", fontWeight: 500 }}>{when(pr.max)}</span>
        </div>
      </div>

      {days > 0 && (
        <div style={{ background: "var(--ink)", color: "var(--bg)", borderRadius: 28, padding: "22px 20px", display: "flex", gap: 18, alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "none", width: 84 }}>
            <span className="num" style={{ fontSize: 56, fontWeight: 500, lineHeight: 1, letterSpacing: "-.05em" }}>{days}</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>{days === 1 ? "dag" : "dagen"}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 16, fontWeight: 600 }}>Saldering stopt 1 januari</span>
            <span style={{ fontSize: 13, lineHeight: 1.45, opacity: 0.75 }}>Daarna levert teruggeleverde stroom alleen nog de terugleververgoeding op. Zelf verbruiken, zoals de auto laden op zon, wordt meer waard.</span>
          </div>
        </div>
      )}
      <Dynamisch />
      <p className="note">Je hebt een vast contract: deze uurprijzen (EPEX via EnergyZero) zijn ter info, voor slim laden en voor de vergelijking hierboven.</p>
    </>
  );
}

export default function Inzicht({ d, sub, go, zonderMenu }) {
  return (
    <>
      {!zonderMenu && <div className="seg" role="group" aria-label="Onderdeel" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
        {SUBS.map(([k, label]) => (
          <button key={k} aria-pressed={k === sub} onClick={() => go("inzicht", k)}>
            {label}
          </button>
        ))}
      </div>}
      {sub === "zuinig" && <Zuinig d={d} />}
      {sub === "zon" && <Zon d={d} />}
      {sub === "prijzen" && <Prijzen d={d} />}
      {sub === "verbanden" && (
        <>
          <div className="banner">
            <Icon d={P.info} size={16} style={{ flex: "none" }} />
            Voorbeelddata. Deze grafieken worden echt zodra HomeWizard en Home Assistant een paar weken meten.
          </div>
          <Verbanden />
        </>
      )}
    </>
  );
}
