// Zuiniger worden: alles tegen vorig jaar en tegen je eigen doel, in kleur en vorm.
// Stroom, gas en sluipverbruik zijn voorbeeld tot HomeWizard + Home Assistant een jaar meten;
// de zon is echt (Enphase).
import { useMemo, useState } from "react";
import { solar } from "../derive.js";
import { DeltaBar, Ring, DeltaChip, tone } from "../viz.jsx";
import { euro, nf } from "../format.js";
import Verbruik from "./Verbruik.jsx";

const DEMO = {
  stroom: { cur: 2890, prev: 3080, unit: "kWh" },
  gas: { cur: 1012, prev: 1138, unit: "m³", corr: -4 },
  sluip: { cur: 142, prev: 155, unit: "W" },
  months: [-9, -4, -12, -6, 3, -2, -8, -5, -10, -7, -9, -11],
  euroPrev: 2310,
};
const ML = "JFMAMJJASOND".split("");
const pctOf = (a, b) => Math.round(((a - b) / b) * 100);

function useGoal() {
  const [g, setG] = useState(() => Number(localStorage.getItem("thuis:doel")) || -10);
  return [g, (v) => { localStorage.setItem("thuis:doel", String(v)); setG(v); }];
}

export default function Zuinig({ d }) {
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const [goal, setGoal] = useGoal();
  const live = Boolean(d.energy?.live);
  const pS = pctOf(DEMO.stroom.cur, DEMO.stroom.prev);
  const pG = pctOf(DEMO.gas.cur, DEMO.gas.prev);
  const pL = pctOf(DEMO.sluip.cur, DEMO.sluip.prev);
  const total = Math.round((pS * 0.45 + pG * 0.55)); // gewogen naar euro's
  const saved = Math.round((-total / 100) * DEMO.euroPrev);
  const zonPct = s.prevYtd ? Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100) : null;
  const onTrack = total <= goal;
  const c = tone(total);
  const month = new Date().getMonth();

  return (
    <>
      <div className="card zuinig-hero" style={{ display: "flex", flexDirection: "column", gap: 18, padding: "22px 20px", position: "relative", overflow: "hidden" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: -60, background: `radial-gradient(circle at 22% 30%, color-mix(in srgb, ${c} 22%, transparent), transparent 55%)`, pointerEvents: "none" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 18, position: "relative" }}>
          <Ring value={Math.max(0, -total)} max={Math.abs(goal)} size={148} stroke={14} color={c}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
              <span className="num" style={{ fontSize: 38, fontWeight: 600, letterSpacing: "-.05em", color: c, lineHeight: 1 }}>{total > 0 ? "+" : "−"}{Math.abs(total)}%</span>
              <span className="mute" style={{ fontSize: 11, marginTop: 4 }}>energie vs {s.prevYear}</span>
              <span className="num" style={{ fontSize: 11, marginTop: 2, fontWeight: 600 }}>doel {goal}%</span>
            </div>
          </Ring>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
            <span style={{ display: "inline-flex", alignSelf: "flex-start", alignItems: "center", gap: 6, padding: "5px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: onTrack ? "color-mix(in srgb, var(--good) 16%, transparent)" : "color-mix(in srgb, var(--sun) 18%, transparent)", color: onTrack ? "var(--good)" : "var(--sun)" }}>
              {onTrack ? "✓ op koers" : `nog ${Math.abs(goal - total)}% te gaan`}
            </span>
            <span style={{ display: "flex", flexDirection: "column" }}>
              <span className="num" style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-.04em", color: saved >= 0 ? "var(--good)" : "var(--bad)" }}>{saved >= 0 ? "" : "−"}{euro(Math.abs(saved), 0)}</span>
              <span className="mute" style={{ fontSize: 12 }}>{saved >= 0 ? "bespaard" : "meer"} dit jaar</span>
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, position: "relative" }}>
          <span className="mute" style={{ fontSize: 12, display: "flex", justifyContent: "space-between" }}><span>Mijn doel</span><span>ring vol = doel gehaald</span></span>
          <div className="seg" role="radiogroup" aria-label="Doel" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
            {[-5, -10, -15, -20, -25].map((g) => <button key={g} aria-pressed={goal === g} onClick={() => setGoal(g)} className="num">{g}%</button>)}
          </div>
        </div>

        <div style={{ position: "relative" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(12,minmax(0,1fr))", gap: 4 }} aria-label="Per maand tegen vorig jaar">
            {DEMO.months.map((v, i) => {
              const future = i > month;
              const mc = tone(v);
              const a = Math.min(1, 0.25 + Math.abs(v) / 14);
              return (
                <div key={i} title={`${ML[i]}: ${v > 0 ? "+" : ""}${v}%`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                  <span style={{ width: "100%", aspectRatio: "1", borderRadius: "50%", background: future ? "transparent" : `color-mix(in srgb, ${mc} ${Math.round(a * 100)}%, transparent)`, border: future ? "1.5px dashed var(--line)" : i === month ? "2px solid var(--ink)" : "none" }} />
                  <span className="mute" style={{ fontSize: 10 }}>{ML[i]}</span>
                </div>
              );
            })}
          </div>
        </div>
        <span className="mute" style={{ fontSize: 11, position: "relative", marginTop: -8 }}>Per maand: groen = zuiniger dan dezelfde maand vorig jaar, rood = meer. Hoe feller, hoe groter het verschil.</span>
        {!live && <span className="mute" style={{ fontSize: 10, position: "relative", display: "flex", alignItems: "center", gap: 5 }}><i style={{ width: 6, height: 6, borderRadius: 3, background: "var(--pm)" }} />voorbeeld tot HomeWizard een jaar meet</span>}
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
        <span className="mute" style={{ fontSize: 12, lineHeight: 1.4, marginBottom: -8 }}>Dit jaar tegen vorig jaar tot dezelfde dag. Midden = net zoveel als vorig jaar, het streepje is je doel. Links (groen) is zuiniger.</span>
        <DeltaBar label="Stroom van het net" pct={pS} goal={goal} demo={!live} base={`vorig jaar ${nf(DEMO.stroom.prev)} kWh`} />
        <DeltaBar label="Gas" pct={pG} goal={goal} demo={!live} base={`vorig jaar ${nf(DEMO.gas.prev)} m³`} />
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: -12 }}>
          <span className="mute" style={{ fontSize: 11 }}>gecorrigeerd voor het weer</span>
          <DeltaChip pct={DEMO.gas.corr} size={11} />
        </div>
        <DeltaBar label="Sluipverbruik" pct={pL} goal={goal} demo={!live} base={`vorig jaar ${DEMO.sluip.prev} W`} />
        <DeltaBar label="Zonne-opbrengst" pct={zonPct} better="higher" base={`vorig jaar (${s.prevYear})`} />
      </div>
      <Verbruik d={d} />
    </>
  );
}
