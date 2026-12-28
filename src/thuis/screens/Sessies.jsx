// Alle laadsessies met datumfilter, totalen voor de declaratie en download als csv of Excel.
import { useEffect, useMemo, useRef, useState } from "react";
import { getJson, postJson } from "../api.js";
import { euro, nf, nlDate, addDays } from "../format.js";
import { enrich, totals, opbrengst, exportXlsx, exportCsv, opmerking, parseCsv, nlClock, duration, fmtDur } from "../sessies.js";
import { Verdeling, Herkomst } from "./Opbrengst.jsx";

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const MONTHS_LONG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const bedrag = (v) => (v < 0 ? `−${euro(-v)}` : euro(v));
const dayTxt = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

function range(key, custom) {
  const today = nlDate();
  const [y, m] = today.split("-").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  if (key === "maand") return [`${y}-${pad(m)}-01`, today];
  if (key === "vorige") { const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1; return [`${py}-${pad(pm)}-01`, `${py}-${pad(pm)}-${last(py, pm)}`]; }
  if (key === "jaar") return [`${y}-01-01`, today];
  if (key === "alles") return ["2015-01-01", today];
  return custom;
}

function Bars({ list, from, to }) {
  const byDay = to && from && (Date.parse(to) - Date.parse(from)) / 86400000 <= 62;
  const buckets = new Map();
  if (byDay) for (let d = from; d <= to; d = addDays(d, 1)) buckets.set(d, 0);
  for (const s of list) { const k = byDay ? s.day : s.day.slice(0, 7); buckets.set(k, (buckets.get(k) || 0) + s.kwh); }
  const keys = [...buckets.keys()].sort();
  if (!byDay) { // lege maanden ertussen ook tonen
    const first = keys[0], lastK = keys.at(-1);
    if (first) for (let k = first; k <= lastK; ) { if (!buckets.has(k)) buckets.set(k, 0); const [yy, mm] = k.split("-").map(Number); k = mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, "0")}`; }
  }
  const all = [...buckets.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-24);
  const max = Math.max(1, ...all.map(([, v]) => v));
  if (!all.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: all.length > 20 ? 2 : 4, height: 72 }} aria-label="kWh per periode">
        {all.map(([k, v]) => (
          <div key={k} title={`${k}: ${nf(v, 1)} kWh`} style={{ flex: 1, height: `${Math.max(v ? 6 : 2, (v / max) * 100)}%`, borderRadius: 3, background: v ? "var(--car)" : "var(--chip)" }} />
        ))}
      </div>
      <div className="mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }}>
        <span>{byDay ? dayTxt(all[0][0]) : `${MONTHS[+all[0][0].slice(5, 7) - 1]} ${all[0][0].slice(2, 4)}`}</span>
        <span>{byDay ? dayTxt(all.at(-1)[0]) : `${MONTHS[+all.at(-1)[0].slice(5, 7) - 1]} ${all.at(-1)[0].slice(2, 4)}`}</span>
      </div>
    </div>
  );
}

export default function Sessies({ d, go }) {
  const [period, setPeriod] = useState("maand");
  const [custom, setCustom] = useState([addDays(nlDate(), -30), nlDate()]);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  const file = useRef();
  const load = () => getJson("/api/thuis/sessions").then(setData).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const [from, to] = range(period, custom);
  const all = useMemo(() => (data ? enrich(data.sessions, d.settings?.tariffs) : []), [data, d.settings]);
  const list = all.filter((s) => s.day >= from && s.day <= to);
  const t = totals(list);
  const months = [];
  for (const s of list) { const k = s.day.slice(0, 7); if (months.at(-1)?.k !== k) months.push({ k, items: [] }); months.at(-1).items.push(s); }

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const r = parseCsv(await f.text());
    if (r.error) return setMsg({ bad: true, t: r.error });
    try {
      const res = await postJson("/api/thuis/sessions", { sessions: r.sessions });
      setMsg({ t: `${res.added} nieuwe sessies ingelezen (${res.count} totaal)${r.skipped ? `, ${r.skipped} regels overgeslagen` : ""}. Herkende kolommen: ${Object.entries(r.columns).map(([k, v]) => `${k} = "${v}"`).join(", ")}.` });
      setPeriod("alles");
      load();
    } catch (x) { setMsg({ bad: true, t: x.message }); }
  };

  if (err) return <div className="banner err">{err}</div>;
  if (!data) return <div className="card mute">Sessies laden…</div>;
  const demo = data.source === "demo", geschat = list.some((s) => s.source === "ha");
  const van = from < (data.first || from) ? data.first : from;

  return (
    <>
      <button onClick={() => go("laden", "opbrengst")} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", color: "var(--grid)", font: "inherit", fontSize: 15, cursor: "pointer" }}>‹ Opbrengst</button>

      <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
        {[["maand", "Maand"], ["vorige", "Vorige"], ["jaar", "Jaar"], ["alles", "Alles"], ["eigen", "Eigen"]].map(([k, l]) => (
          <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>
        ))}
      </div>
      {period === "eigen" && (
        <div className="card" style={{ display: "flex", gap: 10, alignItems: "center", padding: "12px 16px" }}>
          {[0, 1].map((i) => (
            <label key={i} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="mute" style={{ fontSize: 11 }}>{i ? "Tot en met" : "Van"}</span>
              <input type="date" value={custom[i]} max={nlDate()} onChange={(e) => e.target.value && setCustom((c) => (i ? [c[0], e.target.value] : [e.target.value, c[1]]))}
                style={{ font: "inherit", fontSize: 15, color: "var(--ink)", background: "var(--chip)", border: 0, borderRadius: 10, padding: "8px 10px", width: "100%" }} />
            </label>
          ))}
        </div>
      )}

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="mute" style={{ fontSize: 12 }}>Te declareren{demo ? " · voorbeeld" : geschat ? " · geschat" : ""}</span>
            <span className="num" style={{ fontSize: 36, fontWeight: 600, letterSpacing: "-.04em", lineHeight: 1.05 }}>{t.amount == null ? "–" : euro(t.amount)}</span>
            <span className="mute" style={{ fontSize: 13 }}>{dayTxt(van)} t/m {dayTxt(to)}</span>
          </div>
          <span className="badge" style={{ flex: "none" }}>{list[0]?.rate != null ? `${euro(list[0].rate)}/kWh` : "tarief?"}</span>
        </div>
        <div className="grid3" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
          {[["Sessies", nf(t.count)], ["kWh", nf(t.kwh, 1)], ["Laadtijd", fmtDur(t.min)]].map(([k, v]) => (
            <div key={k} className="tile" style={{ padding: "10px 12px" }}><span className="k">{k}</span><span className="num" style={{ fontSize: 18, fontWeight: 600 }}>{v}</span></div>
          ))}
        </div>
        <Bars list={list} from={van} to={to} />
        {t.amount == null && list.length > 0 && <span style={{ fontSize: 12, color: "var(--sun)" }}>Vul het laadtarief in bij Instellingen om de vergoeding te berekenen.</span>}
        {!demo && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[["Csv", exportCsv], ["Excel", exportXlsx]].map(([naam, exporteer]) => (
              <button key={naam} className="pill" disabled={!list.length} onClick={() => exporteer(list, van, to)} aria-label={`Download ${naam}, ${list.length} sessies`}
                style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
                {naam}
              </button>
            ))}
          </div>
        )}
        {geschat && <p className="note">Geschat uit je slimme meter en wat de auto meldt, niet uit de meter van de laadpaal.</p>}
        {data.sinds && from < data.sinds && data.first >= data.sinds && <p className="note">De app meet sinds {dayTxt(data.sinds)}. Van daarvoor zijn er geen sessies.</p>}
        {data.fout && <p className="note" style={{ color: "var(--bad)" }}>De metingen konden niet worden opgehaald: {data.fout}</p>}
      </div>

      {list.length > 0 && (
        <div className="card ob-kaart">
          <h2 className="h2b">Wat het je oplevert{demo ? <span className="mute" style={{ fontSize: 14, fontWeight: 400 }}> · voorbeeld</span> : null}</h2>
          <Verdeling list={list} go={go} />
          <Herkomst list={list} demo={demo} />
        </div>
      )}

      {(demo || data.canImport) && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <b style={{ fontSize: 15, fontWeight: 600 }}>{demo ? "Dit zijn voorbeeldsessies" : "Sessies van de laadpaal"}</b>
          <span className="mute" style={{ fontSize: 13, lineHeight: 1.5 }}>
            Heb je een csv uit het portaal van je beheerder? Lees hem hier in. Die sessies gaan voor op de schatting.
          </span>
          {data.canImport ? (
            <>
              <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={onFile} />
              <button className="pill" onClick={() => file.current.click()}>Csv inlezen</button>
            </>
          ) : (
            <span style={{ fontSize: 12, color: "var(--sun)" }}>Importeren kan zodra inloggen aan staat.</span>
          )}
          {msg && <span style={{ fontSize: 12, lineHeight: 1.45, color: msg.bad ? "var(--bad)" : "var(--good)" }}>{msg.t}</span>}
        </div>
      )}

      {months.map(({ k, items }) => {
        const mt = totals(items), mo = opbrengst(items);
        return (
          <div key={k} className="card" style={{ padding: "4px 18px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 0 6px" }}>
              <h2 className="h2" style={{ textTransform: "none" }}>{MONTHS_LONG[+k.slice(5) - 1]} {k.slice(0, 4)}</h2>
              <span className="mute num" style={{ fontSize: 12 }}>{nf(mt.kwh, 1)} kWh{mt.amount != null ? ` · ${euro(mt.amount)} vergoed` : ""}{mo ? ` · ${bedrag(mo.over)} over` : ""}</span>
            </div>
            {items.map((s) => { const so = opbrengst([s]); return (
              <div key={s.id} className="row">
                <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{dayTxt(s.day)}</span>
                  <span className="mute num" style={{ fontSize: 12 }}>{nlClock(s.start)}{s.end ? `–${nlClock(s.end)} · ${fmtDur(duration(s))}` : ""}{s.source === "ha" ? " · geschat" : ""}</span>
                  {opmerking(s) && <span className="mute" style={{ fontSize: 12 }}>{opmerking(s)}</span>}
                  {s.sun != null && <span className="ob-zon num">zon {nf(s.sun, 1)} · net {nf(s.grid, 1)}{s.sunQ === "gemeten" || demo ? "" : " (geschat)"}</span>}
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                  <span className="num" style={{ fontSize: 15, fontWeight: 500 }}>{nf(s.kwh, 2)} kWh</span>
                  <span className="mute num" style={{ fontSize: 12 }}>{s.amount != null ? `${euro(s.amount)} vergoed` : ""}</span>
                  {so && <span className="ob-zon num">over {bedrag(so.over)}{so.netto == null ? "" : `, netto ${bedrag(so.netto)}`}</span>}
                </div>
              </div>
            ); })}
          </div>
        );
      })}
      {!list.length && <div className="card mute" style={{ fontSize: 14 }}>Geen sessies in deze periode.</div>}
    </>
  );
}
