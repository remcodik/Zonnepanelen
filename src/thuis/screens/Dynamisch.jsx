// Kaart "Vast of dynamisch?" onder Inzicht > Prijzen. Schaduwberekening per maand.
import { useEffect, useMemo, useState } from "react";
import { getJson } from "../api.js";
import { compare } from "../dynamisch.js";
import { euro, nf } from "../format.js";
import { P, Icon } from "../icons.jsx";

const OPSLAG = [0.01, 0.02, 0.03];

function MonthBars({ rows, height = 130 }) {
  const [sel, setSel] = useState(null);
  const vals = rows.flatMap((r) => [r.fixed ?? 0, r.dyn]);
  const hi = Math.max(1, ...vals), lo = Math.min(0, ...vals);
  const span = hi - lo;
  const y = (v) => ((hi - v) / span) * height; // px vanaf boven
  const zero = y(0);
  const s = rows.find((r) => r.month === sel);
  const bar = (v, col) => {
    const top = Math.min(y(v), zero), h = Math.max(2, Math.abs(y(v) - zero));
    return <span style={{ position: "absolute", left: 0, right: 0, top, height: h, borderRadius: 3, background: col }} />;
  };
  return (
    <div>
      <div className="mute" style={{ fontSize: 12, minHeight: 18 }}>
        {s ? (
          <span>
            <b style={{ color: "var(--ink)", fontWeight: 500 }}>{s.title}{s.partial ? " (t/m nu)" : ""}:</b> vast {euro(s.fixed, 0)} · dynamisch {euro(s.dyn, 0)}
            {s.diff != null && <span style={{ color: s.diff < 0 ? "var(--good)" : "var(--bad)" }}> ({s.diff < 0 ? "−" : "+"}{euro(Math.abs(s.diff), 0)})</span>}
          </span>
        ) : "Tik op een maand voor details"}
      </div>
      <div style={{ position: "relative", display: "grid", gridTemplateColumns: `repeat(${rows.length},minmax(0,1fr))`, gap: 4, height, marginTop: 8 }}>
        <span style={{ position: "absolute", left: 0, right: 0, top: zero, borderTop: "1px solid var(--line)" }} />
        {rows.map((r) => (
          <button key={r.month} onClick={() => setSel(sel === r.month ? null : r.month)} aria-label={`${r.title}: vast ${euro(r.fixed, 0)}, dynamisch ${euro(r.dyn, 0)}`}
            style={{ display: "flex", gap: 2, justifyContent: "center", border: 0, padding: 0, background: "transparent", cursor: "pointer", outline: sel === r.month ? "2px solid var(--ink)" : "none", outlineOffset: 1, borderRadius: 4, opacity: r.partial ? 0.6 : 1 }}>
            <span style={{ position: "relative", flex: 1, maxWidth: 9 }}>{r.fixed != null && bar(r.fixed, "var(--bar)")}</span>
            <span style={{ position: "relative", flex: 1, maxWidth: 9 }}>{bar(r.dyn, "var(--grid)")}</span>
          </button>
        ))}
      </div>
      <div className="mute" style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length},minmax(0,1fr))`, gap: 4, fontSize: 10, marginTop: 4, textAlign: "center" }}>
        {rows.map((r) => <span key={r.month}>{r.label}</span>)}
      </div>
    </div>
  );
}

export default function Dynamisch() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [scenario, setScenario] = useState("zonder");
  const [opslag, setOpslag] = useState(0.02);
  useEffect(() => {
    getJson("/api/thuis/dynamisch").then(setData, (e) => setErr(e.message));
  }, []);
  const c = useMemo(() => compare(data, { scenario, opslag }), [data, scenario, opslag]);

  if (err) return <div className="banner err">Vast of dynamisch: {err}</div>;
  if (!data) return <div className="card mute" style={{ fontSize: 13 }}>Vast of dynamisch wordt berekend…</div>;
  if (!c) return <div className="banner">Nog geen maanden met verbruik en prijzen.</div>;

  const cheaper = c.diff != null && c.diff < 0;
  const big = c.diff == null ? null : Math.abs(c.diff);
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="mute" style={{ fontSize: 13 }}>Vast of dynamisch? · {c.first} t/m {c.last}{c.partialLast ? " (lopende maand t/m nu)" : ""}</span>
        {c.diff == null ? (
          <h2 className="h2b" style={{ lineHeight: 1.3 }}>{scenario === "zonder" ? "Vul bij Instellingen je stroomtarief en teruglevertarief vanaf 1 januari 2027 in om te vergelijken." : "Vul je stroomtarief in bij Instellingen om te vergelijken."}</h2>
        ) : (
          <span style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.25 }}>
            Dynamisch was <span style={{ color: cheaper ? "var(--good)" : "var(--bad)" }}><span className="num">{euro(big, 0)}</span> {cheaper ? "goedkoper" : "duurder"}</span>
          </span>
        )}
        <span className="mute" style={{ fontSize: 12 }}>
          Vast {euro(c.fixed, 0)} · dynamisch {euro(c.dyn, 0)} · {nf(c.imp, 0)} kWh afgenomen, {nf(c.exp, 0)} kWh teruggeleverd
        </span>
      </div>

      <div className="seg" role="group" aria-label="Saldering" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={scenario === "zonder"} onClick={() => setScenario("zonder")}>Vanaf 2027</button>
        <button aria-pressed={scenario === "met"} onClick={() => setScenario("met")}>Zoals 2026</button>
      </div>

      <MonthBars rows={c.rows} />
      <div className="legend">
        <span><i style={{ background: "var(--bar)" }} />vast (jouw tarief)</span>
        <span><i style={{ background: "var(--grid)" }} />dynamisch</span>
      </div>

      {c.slim > 0.5 && (
        <div className="banner" style={{ color: "var(--ink)" }}>
          <Icon d={P.info} size={16} style={{ flex: "none" }} />
          <span>Met dynamisch en slim laden (auto in de goedkoopste uren van dezelfde nacht) nog <b className="num">{euro(c.slim, 0)}</b> extra eraf.</span>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="mute" style={{ fontSize: 12, flex: "none" }}>Opslag dynamisch</span>
        <div className="seg" role="group" aria-label="Opslag per kWh" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))", flex: 1 }}>
          {OPSLAG.map((o) => <button key={o} aria-pressed={o === opslag} onClick={() => setOpslag(o)}>{nf(o * 100, 0)} ct</button>)}
        </div>
      </div>

      <p className="note">
        {scenario === "zonder"
          ? <>Zelfde verbruik en uurprijzen, maar zonder saldering en met belasting 2027 ({euro(data.eb2027, 4)}/kWh). Vast rekent met je tarief per 1 januari 2027{data.tariff2027?.terug != null ? ` (terug ${euro(data.tariff2027.terug, 3)}${data.tariff2027.kost ? ` min ${euro(data.tariff2027.kost, 3)} terugleverkosten` : ""})` : ""}. Teruglevering levert bij dynamisch de uurprijs op.</>
          : <>Met saldering zoals nu: teruglevering wordt weggestreept tegen afname{c.surplus > 0 ? `; het overschot (${nf(c.surplus, 0)} kWh) krijgt alleen de terugleververgoeding` : ""}.</>}{" "}
        Dynamisch = EPEX-uurprijs + btw + {nf(opslag * 100, 0)} ct opslag + energiebelasting. Eventuele terugleverkosten bij een dynamisch contract zijn niet meegerekend. Alleen kosten per kWh: vaste kosten en netbeheer zijn bij beide gelijk. De laadvergoeding van je werkgever (per kWh) verandert niet.
      </p>
      {data.source !== "ha" && (
        <div className="banner">
          <Icon d={P.info} size={16} style={{ flex: "none" }} />
          {data.warning || "Voorbeeldverbruik: geschat huisprofiel + je echte zonopbrengst + laadsessies. Echt zodra Home Assistant de HomeWizard-meter doorgeeft."} Prijzen en tarieven zijn echt.
        </div>
      )}
    </div>
  );
}
