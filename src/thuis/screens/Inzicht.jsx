import { useEffect, useMemo, useState } from "react";
import { solar, prices, salderingDays, solarSeries } from "../derive.js";
import Bars from "./Bars.jsx";
import { kwh, euro, hh, dayLabel, nlDate } from "../format.js";
import { tariffFor, zonWaarde, SALDERING_END } from "../../calc.js";
import Verbanden from "./Verbanden.jsx";
import { Panelen, ZonWaarde } from "./ZonExtra.jsx";
import { Jaren, Maanden } from "./ZonJaren.jsx";
import Zuinig from "./Zuinig.jsx";
import Gas from "./Gas.jsx";
import Dynamisch from "./Dynamisch.jsx";
import Batterij from "./Batterij.jsx";
import Salderen from "./Salderen.jsx";
import { getJson } from "../api.js";
import { useVerbruik } from "../verbruik.js";
import { DeltaChip, Maatlijn } from "../viz.jsx";
import Uitklap from "./Uitklap.jsx";

const PERIODS = [["dag", "Per dag"], ["week", "Per week"]];

function Zon({ d }) {
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const [period, setPeriod] = useState("dag");
  const series = useMemo(() => solarSeries(s, period), [s, period]);
  const gisteren = useMemo(() => solarSeries(s, "dag").text.split(",")[0].replace(/\.$/, ""), [s]);
  const storing = s.outages.reduce((n, o) => n + o.n, 0);
  return (
    <>
      <ZonWaarde d={d} />
      <Panelen d={d} />
      <Jaren s={s} />
      <Maanden s={s} tariffs={d.settings?.tariffs} />
      <Uitklap titel="Per dag en per week" sub={storing ? `${storing} dagen zonder opbrengst in ${s.year}` : gisteren}>
        {series.kpi ? (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <DeltaChip pct={series.kpi.pct} better="higher" size={20} />
            <span className="mute" style={{ fontSize: 13 }}>{series.kpi.label}</span>
          </div>
        ) : <h2 className="h2b" style={{ lineHeight: 1.3 }}>{series.text}</h2>}
        <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {PERIODS.map(([k, label]) => (
            <button key={k} aria-pressed={k === period} onClick={() => setPeriod(k)}>{label}</button>
          ))}
        </div>
        <Bars bars={series.bars} maat={(v) => `${kwh(v, 0)} kWh`} fmt={(v) => (v == null ? "–" : `${kwh(v, period === "dag" ? 1 : 0)} kWh`)} />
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
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 10 }}>
          <b style={{ fontSize: 16, fontWeight: 600 }}>{s.year}, elke dag</b>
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
      </Uitklap>
      <Uitklap titel="Records en totaal" sub={`${kwh(s.lifetime, 0)} kWh sinds ${s.first ? dayLabel(s.first) : "de start"}`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8 }}>
          <Stat k="Beste dag" v={s.best ? `${kwh(s.best.wh)} kWh` : "–"} s={s.best ? dayLabel(s.best.date) : ""} />
          <Stat k={`${s.year} tot nu`} v={`${kwh(s.ytd, 0)} kWh`} s={`${s.dayCount} dagen`} />
          <Stat k={`Waarde ${s.year}`} v={s.value ? `≈ ${euro(s.value.eur, 0)}` : "–"} s={s.value ? "na terugleverkosten" : "tarief invullen"} color="var(--good)" />
        </div>
      </Uitklap>
      <a className="zj-enphase" href="https://enphase.com" target="_blank" rel="noreferrer">
        <img src="https://enphase.com/themes/custom/smalcode/dist/images/logo-white.svg" alt="Enphase" height="16" onError={(e) => { e.currentTarget.style.display = "none"; }} />
        Powered by Enphase
      </a>
    </>
  );
}

function Stat({ k, v, s, color }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span className="mute" style={{ fontSize: 13 }}>{k}</span>
      <span className="num" style={{ fontSize: 17, fontWeight: 500, color }}>{v}</span>
      <span style={{ fontSize: 13, color: "var(--mute)" }}>{s}</span>
    </div>
  );
}

// Beursprijs per uur vanaf nul, dus de hoogte klopt. Tik op een uur voor de prijs.
function PriceBars({ pr, height = 130 }) {
  const [sel, setSel] = useState(null);
  const third = Math.max(0.01, pr.hi - pr.lo) / 3;
  const hoog = Math.max(pr.hi, 0.01) * 1.06, laag = Math.min(0, pr.lo), pct = (v) => (v / (hoog - laag)) * 100;
  const h = pr.hours.find((x) => x.t === sel) || pr.now;
  return (
    <div>
      <div className="pb-kop"><span className="mute">{h ? `${h.tomorrow ? "Morgen" : "Vandaag"} ${hh(h.hour)} tot ${hh(h.hour + 1)} uur${h === pr.now ? ", nu" : ""}` : "Tik op een uur"}</span><b className="num">{h ? euro(h.price) : "–"}</b></div>
      <div className="pb" style={{ height }}>
        <div className="pb-vak" style={{ top: 0, bottom: `${pct(-laag)}%` }}><Maatlijn max={hoog} fmt={(v) => `${Math.round(v * 100)} cent`} /></div>
        {pr.hours.map((x, i) => {
          const col = x.price <= pr.lo + third ? "var(--good)" : x.price >= pr.hi - third ? "var(--sunf)" : "var(--bar)";
          return (
            <button key={x.t} aria-label={`${x.tomorrow ? "Morgen" : "Vandaag"} ${hh(x.hour)} uur, ${euro(x.price, 3)}`} aria-pressed={x === h} onClick={() => setSel(x.t)}
              style={{ marginLeft: x.tomorrow && !pr.hours[i - 1]?.tomorrow ? 8 : 0 }}>
              <i style={{ height: `${Math.max(1, Math.abs(pct(x.price)))}%`, bottom: `${pct(Math.min(0, x.price) - laag)}%`, background: col, opacity: pr.idx >= 0 && i < pr.idx && x !== h ? 0.45 : 1 }} />
            </button>
          );
        })}
      </div>
      <div className="pb-as">{pr.hours.map((x, i) => <span key={x.t} style={{ marginLeft: x.tomorrow && !pr.hours[i - 1]?.tomorrow ? 8 : 0 }}>{x.tomorrow && x.hour === 0 ? <b>morgen</b> : x.hour % 6 === 0 && !(x.tomorrow && x.hour === 6) ? hh(x.hour) : ""}</span>)}</div>
    </div>
  );
}

// Vast contract: wat een kWh jou kost en oplevert. De beursprijs verandert de rekening niet.
function JouwPrijs({ tariffs }) {
  const nu = nlDate(), t = tariffFor(tariffs, nu);
  if (t?.stroom == null) return null;
  const days = salderingDays();
  const straks = nu < SALDERING_END ? zonWaarde(tariffFor(tariffs, SALDERING_END), SALDERING_END) : null;
  const min = (v) => (v == null ? "onbekend" : v < 0 ? `−${euro(-v, 3)}` : euro(v, 3));
  return (
    <div className="card va" style={{ gap: 8 }}>
      <h2 className="hz-groot">Jij betaalt vast {euro(t.stroom)} per kWh, elk uur van de dag</h2>
      <div>
        <div className="ob-som"><span>Van het net</span><b className="num">{euro(t.stroom, 3)}</b></div>
        <div className="ob-som"><span>Zon teruggeleverd, na kosten</span><b className="num">{min(zonWaarde(t, nu))}</b></div>
        {nu < SALDERING_END && <div className="ob-som"><span>Zon teruggeleverd vanaf 2027</span><b className="num">{min(straks)}</b></div>}
      </div>
      {days > 0 && <p className="note"><b>Nog {days} {days === 1 ? "dag" : "dagen"} salderen.</b> Vanaf 1 januari is stroom zelf gebruiken meer waard dan terugleveren.</p>}
    </div>
  );
}

function Prijzen({ d }) {
  const [jaar, setJaar] = useState({ data: null, err: null });
  useEffect(() => {
    getJson("/api/thuis/dynamisch").then((data) => setJaar({ data, err: null }), (e) => setJaar({ data: null, err: e.message }));
  }, []);
  const pr = useMemo(() => prices(d), [d.prices]);
  const uur = (h) => `${h.tomorrow ? "morgen" : "vandaag"} ${hh(h.hour)} tot ${hh(h.hour + 1)} uur, ${euro(h.price)}`;
  return (
    <>
      <Salderen data={jaar.data} />
      <JouwPrijs tariffs={d.settings?.tariffs} />
      <Dynamisch data={jaar.data} err={jaar.err} />
      <Batterij data={jaar.data} />
      <Uitklap titel="Beursprijs" sub={pr ? `Ter info${pr.now ? `, nu ${euro(pr.now.price)}` : ""}. Verandert je rekening niet` : "Nog geen prijzen geladen"}>
        {pr && (
          <>
            <PriceBars pr={pr} />
            <div className="legend">
              <span><i style={{ background: "var(--good)" }} />goedkoop</span>
              <span><i style={{ background: "var(--bar)" }} />gemiddeld</span>
              <span><i style={{ background: "var(--sunf)" }} />duur</span>
            </div>
            <div>
              <div className="ob-som"><span>Goedkoopst</span><b className="num">{uur(pr.min)}</b></div>
              <div className="ob-som"><span>Duurst</span><b className="num">{uur(pr.max)}</b></div>
              <div className="ob-som"><span>Gemiddeld vandaag</span><b className="num">{euro(pr.avg)}</b></div>
            </div>
            <p className="note">EPEX per kWh inclusief btw, via EnergyZero. Telt alleen voor de vergelijking met een dynamisch contract.{pr.hasTomorrow ? "" : " De prijzen voor morgen komen rond 13:00."}</p>
          </>
        )}
      </Uitklap>
    </>
  );
}

export default function Inzicht({ d, sub, go }) {
  const vb = useVerbruik(d);
  return (
    <>
      {sub === "zuinig" && <Zuinig d={d} vb={vb} go={go} />}
      {sub === "gas" && <Gas d={d} vb={vb} />}
      {sub === "zon" && <Zon d={d} />}
      {sub === "prijzen" && <Prijzen d={d} />}
      {sub === "verbanden" && <Verbanden d={d} vb={vb} />}
    </>
  );
}
