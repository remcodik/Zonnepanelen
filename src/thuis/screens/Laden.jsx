import { euro, nf } from "../format.js";
import { PlanCard } from "./Planner.jsx";
import { useEffect, useMemo, useState } from "react";
import { getJson } from "../api.js";
import { nlDate } from "../format.js";
import { enrich, totals } from "../sessies.js";
import WorkWeek from "./WorkWeek.jsx";
import Opbrengst from "./Opbrengst.jsx";
import Wekker from "./Wekker.jsx";
import Uitklap from "./Uitklap.jsx";

// Auto > Werkweek en wekker (#laden/week). De vaste werkdagen en marges staan bij Instellingen, via "Rooster".
export function Week({ d, go, ipad }) {
  if (ipad) return <div className="two"><div className="col"><WorkWeek d={d} go={go} /></div><div className="col"><Wekker d={d} go={go} /></div></div>;
  return <><WorkWeek d={d} go={go} /><Wekker d={d} go={go} /></>;
}

// Alles onder de accubalk (horizon/Accu.jsx): laadplan, wat laden oplevert en laadsessies. Beide delen ctx.
export default function Laden({ d, ipad, go, ctx }) {
  const [data, setData] = useState(null);
  useEffect(() => { getJson("/api/thuis/sessions").then(setData).catch(() => setData({ sessions: [] })); }, []);
  const list = useMemo(() => enrich(data?.sessions || [], d.settings?.tariffs), [data, d.settings]);
  const extra = (
    <>
      <Uitklap titel="Wat laden oplevert" sub="Laadpaal, vergoeding en terugleveren">
      <div className="grid2">
        <div className="tile"><span className="k">Laadpaal</span><span style={{ fontSize: 15, fontWeight: 600 }}>Alfen Eve Pro-line</span><span className="s">11 kW · 3-fase · MID</span></div>
        <div className="tile"><span className="k">Beheer en vergoeding</span><span style={{ fontSize: 15, fontWeight: 600 }}>E-Flux</span><span className="s" style={{ color: "var(--sun)" }}>Overstap loopt</span></div>
      </div>

      {data && <Opbrengst d={d} list={list} demo={data.source === "demo"} go={go} />}
      </Uitklap>
      <SessiesKaart data={data} list={list} go={go} />
    </>
  );
  if (ipad)
    return (
      <div className="two">
        <div className="col"><PlanCard d={d} ctx={ctx} /></div>
        <div className="col">{extra}</div>
      </div>
    );
  return (
    <>
      <PlanCard d={d} ctx={ctx} />
      {extra}
    </>
  );
}

// Deze maand in het kort; tik voor alle sessies, filter en Excel.
function SessiesKaart({ data, list: alle, go }) {
  const month = nlDate().slice(0, 7);
  const list = alle.filter((s) => s.day.startsWith(month));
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
