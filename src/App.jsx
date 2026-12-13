import { useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const TZ = "Europe/Amsterdam";
const nlDate = (ts = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ts);
const kwh = (wh, d = 1) =>
  wh == null ? "–" : (wh / 1000).toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });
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

  async function load() {
    setLoading(true);
    const errs = [];
    const [s, h] = await Promise.allSettled([getJson("/api/enphase/summary"), getJson("/api/enphase/history")]);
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

  const { days, monthWh, chart, months, best } = useMemo(() => {
    const days = (history?.days || []).filter((d) => d.date < today);
    const todayWh = summary?.energy_today_wh ?? null;
    const all = todayWh != null ? [...days, { date: today, wh: todayWh }] : days;
    const monthWh = all.filter((d) => d.date.startsWith(month)).reduce((a, d) => a + d.wh, 0);
    const chart = all.slice(-30).map((d) => ({ ...d, kwh: d.wh / 1000, label: dayLabel(d.date) }));
    const byMonth = {};
    for (const d of all) byMonth[d.date.slice(0, 7)] = (byMonth[d.date.slice(0, 7)] || 0) + d.wh;
    const months = Object.entries(byMonth).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 12);
    const best = days.reduce((b, d) => (!b || d.wh > b.wh ? d : b), null);
    return { days, monthWh, chart, months, best };
  }, [history, summary, today, month]);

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
        <button className="btn-ghost" onClick={load} disabled={loading}>
          {loading ? "Laden…" : "Ververs"}
        </button>
      </header>

      {errors.map((e) => (
        <div key={e} className="card" style={{ padding: 12, marginBottom: 10, borderColor: "var(--err)", color: "var(--err)", fontSize: 13 }}>
          {e}
        </div>
      ))}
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
      </div>

      <div className="card" style={{ padding: "14px 8px 6px", marginTop: 12 }}>
        <div className="section-title" style={{ padding: "0 8px 8px" }}>Laatste 30 dagen (kWh)</div>
        {chart.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chart} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--txt-4)" }} interval="preserveStartEnd" minTickGap={18} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "var(--txt-4)" }} tickLine={false} axisLine={false} width={40} />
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

      {months.length > 0 && (
        <div className="card" style={{ padding: 14, marginTop: 12 }}>
          <div className="section-title" style={{ marginBottom: 8 }}>Per maand</div>
          {months.map(([ym, wh]) => (
            <div key={ym} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid var(--border)", fontSize: 14 }}>
              <span style={{ textTransform: "capitalize" }}>{monthLabel(ym)}</span>
              <span style={{ fontWeight: 600 }}>{kwh(wh, 0)} kWh</span>
            </div>
          ))}
        </div>
      )}

      <footer style={{ marginTop: 20, textAlign: "center", fontSize: 11, color: "var(--txt-4)" }}>
        <a href="https://enphase.com" target="_blank" rel="noreferrer" style={{ color: "inherit", display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}>
          Powered by Enphase
        </a>
      </footer>
    </div>
  );
}
