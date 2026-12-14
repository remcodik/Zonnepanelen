import { useEffect, useMemo, useState } from "react";
import { checkDay, yearOverYear } from "../api/_lib/anomaly.js";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine } from "recharts";
import Settings from "./Settings.jsx";
import { euroValue, calibrate, eur, SALDERING_END } from "./calc.js";

const TZ = "Europe/Amsterdam";
const nlDate = (ts = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ts);
const kwh = (wh, d = 1) =>
  wh == null ? "–" : (wh / 1000).toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const time = (ts) =>
  ts ? new Date(ts).toLocaleTimeString("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : "–";
const dayLabel = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = (ym) =>
  new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" });

// Optionele toegangssleutel: eenmalig openen met ?key=..., daarna onthouden.
function appKey() {
  const fromUrl = new URLSearchParams(location.search).get("key");
  if (fromUrl) {
    localStorage.setItem("appKey", fromUrl);
    history.replaceState(null, "", location.pathname);
  }
  return localStorage.getItem("appKey") || "";
}

async function getJson(path) {
  const res = await fetch(path, { headers: { "x-app-key": appKey() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Fout ${res.status}`);
  return body;
}

function Tile({ label, value, unit, sub }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="label">{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6, letterSpacing: "-0.02em" }}>
        {value} <span style={{ fontSize: 14, fontWeight: 500, color: "var(--txt-3)" }}>{unit}</span>
      </div>
      {sub && <div style={{ fontSize: 12, color: "var(--txt-4)", marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export default function App() {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState(null);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [prices, setPrices] = useState(null);
  const [page, setPage] = useState(location.hash === "#instellingen" ? "settings" : "home");

  useEffect(() => {
    const onHash = () => setPage(location.hash === "#instellingen" ? "settings" : "home");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  async function load() {
    setLoading(true);
    const errs = [];
    const [s, h, st, f, p] = await Promise.allSettled([
      getJson("/api/enphase/summary"),
      getJson("/api/enphase/history"),
      getJson("/api/settings"),
      getJson("/api/forecast"),
      getJson("/api/prices"),
    ]);
    if (st.status === "fulfilled") setSettings(st.value);
    if (f.status === "fulfilled") setForecast(f.value);
    else errs.push(`Zonverwachting: ${f.reason.message}`);
    if (p.status === "fulfilled") setPrices(p.value);
    else errs.push(`Stroomprijzen: ${p.reason.message}`);
    if (s.status === "fulfilled") setSummary(s.value);
    else errs.push(`Actueel: ${s.reason.message}`);
    if (h.status === "fulfilled") {
      setHistory(h.value);
      if (h.value.warning) errs.push(h.value.warning);
    } else errs.push(`Historie: ${h.reason.message}`);
    setErrors(errs);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const today = nlDate();
  const month = today.slice(0, 7);

  const { days, monthWh, chart, months, best, yoy, alert, money, expect } = useMemo(() => {
    const days = (history?.days || []).filter((d) => d.date < today);
    const todayWh = summary?.energy_today_wh ?? null;
    const all = todayWh != null ? [...days, { date: today, wh: todayWh }] : days;
    const monthWh = all.filter((d) => d.date.startsWith(month)).reduce((a, d) => a + d.wh, 0);
    const chart = all.slice(-30).map((d) => ({ ...d, kwh: d.wh / 1000, label: dayLabel(d.date) }));
    const byMonth = {};
    for (const d of all) byMonth[d.date.slice(0, 7)] = (byMonth[d.date.slice(0, 7)] || 0) + d.wh;
    const months = Object.entries(byMonth).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 12);
    const best = days.reduce((b, d) => (!b || d.wh > b.wh ? d : b), null);
    const yoy = yearOverYear(all, today);
    const alert = days.length ? checkDay(days, addDays(today, -1)) : null;
    const tariffs = settings?.tariffs || [];
    const money = tariffs.length
      ? {
          month: euroValue(all.filter((d) => d.date.startsWith(month)), tariffs),
          year: euroValue(all.filter((d) => d.date.startsWith(today.slice(0, 4))), tariffs),
          byMonth: Object.fromEntries(months.map(([ym]) => [ym, euroValue(all.filter((d) => d.date.startsWith(ym)), tariffs)])),
        }
      : null;
    const rad = forecast?.days || [];
    const factor = calibrate(days, rad, today);
    const radOn = (date) => rad.find((d) => d.date === date)?.rad_mj;
    const expect =
      factor != null
        ? {
            today: radOn(today) != null ? radOn(today) * factor : null,
            tomorrow: radOn(addDays(today, 1)) != null ? radOn(addDays(today, 1)) * factor : null,
          }
        : null;
    return { days, monthWh, chart, months, best, yoy, alert, money, expect };
  }, [history, summary, settings, forecast, today, month]);

  const offline = summary && summary.status && summary.status !== "normal";

  return (
    <div style={{ maxWidth: 560, margin: "0 auto", padding: "16px 14px 32px" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>☀️ Zonnepanelen</h1>
          <div style={{ fontSize: 12, color: "var(--txt-4)" }}>
            Enphase-data {summary ? `van ${time(summary.fetched_at)}` : ""} · ververst max. 1× per uur
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {page === "home" && (
            <button className="btn-ghost" onClick={load} disabled={loading}>
              {loading ? "Laden…" : "Ververs"}
            </button>
          )}
          <a className="btn-ghost" href={page === "home" ? "#instellingen" : "#"} style={{ textDecoration: "none" }} aria-label="Instellingen">
            {page === "home" ? "⚙︎" : "Terug"}
          </a>
        </div>
      </header>

      {page === "settings" ? (
        <Settings headers={{ "x-app-key": appKey() }} onSaved={load} />
      ) : (
      <>

      {errors.map((e) => (
        <div key={e} className="card" style={{ padding: 12, marginBottom: 10, borderColor: "var(--err)", color: "var(--err)", fontSize: 13 }}>
          {e}
        </div>
      ))}
      {alert && (
        <div className="card" style={{ padding: 12, marginBottom: 10, borderColor: "var(--warn)", fontSize: 13 }}>
          <strong style={{ color: "var(--warn)" }}>Let op:</strong>{" "}
          {alert.reason === "geen data"
            ? `geen productiedata van gisteren (${dayLabel(alert.date)}).`
            : `gisteren maar ${kwh(alert.wh)} kWh, normaal rond ${kwh(alert.median_wh)} kWh. Envoy offline, storing of sneeuw?`}
        </div>
      )}
      {offline && (
        <div className="card" style={{ padding: 12, marginBottom: 10, color: "var(--warn)", fontSize: 13 }}>
          Systeemstatus: {summary.status}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Tile label="Vandaag" value={kwh(summary?.energy_today_wh)} unit="kWh" sub={summary ? `Nu ${Math.round(summary.current_power_w ?? 0)} W` : null} />
        <Tile label={monthLabel(month).split(" ")[0]} value={kwh(monthWh, 0)} unit="kWh" sub="incl. vandaag" />
        <Tile label="Beste dag" value={best ? kwh(best.wh) : "–"} unit="kWh" sub={best ? dayLabel(best.date) : null} />
        <Tile label="Totaal ooit" value={summary ? kwh(summary.energy_lifetime_wh, 0) : "–"} unit="kWh" sub={`${days.length} dagen historie`} />
        {expect && (
          <>
            <Tile label="Verwacht vandaag" value={expect.today != null ? (expect.today).toLocaleString("nl-NL", { maximumFractionDigits: 1 }) : "–"} unit="kWh" sub={summary ? `tot nu ${kwh(summary.energy_today_wh)} kWh` : null} />
            <Tile label="Verwacht morgen" value={expect.tomorrow != null ? (expect.tomorrow).toLocaleString("nl-NL", { maximumFractionDigits: 1 }) : "–"} unit="kWh" sub={`weer ${forecast?.place?.name || ""}`} />
          </>
        )}
        {money && (
          <>
            <Tile label={`Waarde ${monthLabel(month).split(" ")[0]}`} value={eur(money.month.eur)} sub={money.month.covered < money.month.total ? "niet alle dagen hebben een tarief" : month >= SALDERING_END.slice(0, 7) ? "max., zonder saldering" : "tegen stroomtarief"} />
            <Tile label={`Waarde ${today.slice(0, 4)}`} value={eur(money.year.eur, 0)} sub={money.year.covered < money.year.total ? `${money.year.covered} van ${money.year.total} dagen met tarief` : "tegen stroomtarief"} />
          </>
        )}
      </div>
      {!expect && !money && settings && (
        <div style={{ fontSize: 12, color: "var(--txt-4)", marginTop: 8 }}>
          Vul bij <a href="#instellingen" style={{ color: "var(--accent)" }}>instellingen</a> je woonplaats en tarief in voor verwachting en euro's.
        </div>
      )}

      <div className="card" style={{ padding: "14px 8px 6px", marginTop: 12 }}>
        <div className="section-title" style={{ padding: "0 8px 8px" }}>Laatste 30 dagen (kWh)</div>
        {chart.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chart} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--txt-4)" }} interval="preserveStartEnd" minTickGap={18} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "var(--txt-4)" }} tickLine={false} axisLine={false} width={40} tickFormatter={(v) => v.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} />
              <Tooltip
                cursor={{ fill: "var(--accent-lo)" }}
                formatter={(v) => [`${v.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} kWh`, "Productie"]}
                labelFormatter={(l, p) => (p?.[0]?.payload.date === today ? `${l} (tot nu)` : l)}
              />
              <Bar dataKey="kwh" fill="var(--accent)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div style={{ padding: 16, fontSize: 13, color: "var(--txt-4)" }}>{loading ? "Laden…" : "Nog geen historie."}</div>
        )}
      </div>


      {prices?.today?.hours?.length > 0 && (
        <PriceChart prices={prices} />
      )}

      {yoy.length > 1 && (
        <div className="card" style={{ padding: 14, marginTop: 12 }}>
          <div className="section-title">{monthLabel(month).split(" ")[0].replace(/^./, (c) => c.toUpperCase())} per jaar</div>
          <div style={{ fontSize: 12, color: "var(--txt-4)", margin: "2px 0 8px" }}>
            t/m {Number(today.slice(8))} {monthLabel(month).split(" ")[0]} en hele maand
          </div>
          {(() => {
            const max = Math.max(...yoy.map((r) => r.to_date_wh), 1);
            const cur = yoy[0];
            return yoy.map((r) => {
              const diff = r === cur || !r.to_date_wh ? null : Math.round(((cur.to_date_wh - r.to_date_wh) / r.to_date_wh) * 100);
              return (
                <div key={r.year} style={{ padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                    <span style={{ fontWeight: r === cur ? 700 : 400 }}>{r.year}</span>
                    <span>
                      <strong>{kwh(r.to_date_wh, 0)} kWh</strong>
                      <span style={{ color: "var(--txt-4)", fontSize: 12 }}>
                        {r === cur ? " tot nu" : ` · hele maand ${kwh(r.total_wh, 0)}`}
                      </span>
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                    <div style={{ flex: 1, height: 6, background: "var(--surface-2)", borderRadius: 3 }}>
                      <div style={{ width: `${(r.to_date_wh / max) * 100}%`, height: "100%", background: r === cur ? "var(--accent)" : "var(--txt-4)", borderRadius: 3 }} />
                    </div>
                    {diff != null && (
                      <span style={{ fontSize: 11, width: 92, textAlign: "right", color: diff >= 0 ? "var(--ok)" : "var(--err)" }}>
                        {diff >= 0 ? "+" : ""}{diff}% dit jaar
                      </span>
                    )}
                  </div>
                </div>
              );
            });
          })()}
        </div>
      )}

      {months.length > 0 && (
        <div className="card" style={{ padding: 14, marginTop: 12 }}>
          <div className="section-title" style={{ marginBottom: 8 }}>Per maand</div>
          {months.map(([ym, wh]) => (
            <div key={ym} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid var(--border)", fontSize: 14 }}>
              <span style={{ textTransform: "capitalize" }}>{monthLabel(ym)}</span>
              <span style={{ fontWeight: 600 }}>
                {kwh(wh, 0)} kWh
                {money?.byMonth[ym]?.covered > 0 && (
                  <span style={{ fontWeight: 400, color: "var(--txt-3)" }}> · {eur(money.byMonth[ym].eur, 0)}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      </>
      )}

      <footer style={{ marginTop: 20, textAlign: "center", fontSize: 11, color: "var(--txt-4)" }}>
        <a href="https://enphase.com" target="_blank" rel="noreferrer" style={{ color: "inherit", display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
          <img className="enphase-logo" src="https://enphase.com/themes/custom/smalcode/dist/images/logo-white.svg" alt="Enphase" height="16" onError={(e) => (e.currentTarget.style.display = "none")} />
          Powered by Enphase
        </a>
      </footer>
    </div>
  );
}

function PriceChart({ prices }) {
  const [day, setDay] = useState("today");
  const hasTomorrow = prices.tomorrow?.hours?.length > 0;
  const hours = (day === "tomorrow" && hasTomorrow ? prices.tomorrow : prices.today).hours;
  const now = Date.now();
  const data = hours.map((h) => ({
    ...h,
    label: new Date(h.t).toLocaleTimeString("nl-NL", { timeZone: TZ, hour: "2-digit" }),
    now: day === "today" && now >= h.t && now < h.t + 3600000,
  }));
  const vals = data.map((d) => d.price);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const cheapest = data.find((d) => d.price === min);
  const fmt = (v) => `€ ${v.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return (
    <div className="card" style={{ padding: "14px 8px 6px", marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 8px" }}>
        <div className="section-title">Stroomprijs per uur</div>
        <div style={{ display: "flex", gap: 4 }}>
          {["today", "tomorrow"].map((d) => (
            <button key={d} className={`nav-tab${day === d ? " active" : ""}`} style={{ padding: "4px 10px", fontSize: 12 }} disabled={d === "tomorrow" && !hasTomorrow} onClick={() => setDay(d)}>
              {d === "today" ? "Vandaag" : "Morgen"}
            </button>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 12, color: "var(--txt-4)", padding: "2px 8px 8px" }}>
        Kale marktprijs (EPEX) incl. btw, excl. energiebelasting en opslag. Goedkoopst {cheapest?.label}:00 ({fmt(min)}), duurst {fmt(max)}.
        {!hasTomorrow && " Morgen komt rond 13:00."}
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--txt-4)" }} interval={2} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 10, fill: "var(--txt-4)" }} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => v.toFixed(2)} />
          <ReferenceLine y={avg} stroke="var(--txt-4)" strokeDasharray="3 3" />
          <Tooltip cursor={{ fill: "var(--accent-lo)" }} formatter={(v) => [fmt(v), "per kWh"]} labelFormatter={(l) => `${l}:00`} />
          <Bar dataKey="price" radius={[2, 2, 0, 0]}>
            {data.map((d) => (
              <Cell key={d.t} fill={d.now ? "var(--c2)" : d.price <= min + (avg - min) * 0.5 ? "var(--ok)" : d.price >= avg + (max - avg) * 0.5 ? "var(--err)" : "var(--accent)"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
