import { useEffect, useRef, useState } from "react";
import FloorPlan from "./FloorPlan.jsx";
import { SCENES } from "../../../api/_lib/thuis-config.js";

const WHITES = [
  ["Warm wit", "#FFC98A", 2700],
  ["Zacht wit", "#FFE6C4", 3500],
  ["Daglicht", "#F1F6FF", 5500],
];
const COLORS = [
  ["Amber", "#FF9A3D"],
  ["Koraal", "#FF8A5C"],
  ["Roze", "#FF6FA8"],
  ["Violet", "#9B7BFF"],
  ["Blauw", "#5AA9FF"],
];

export function LampPanel({ d, lamp }) {
  const on = lamp.on && !lamp.off;
  const [bri, setBri] = useState(lamp.bri);
  const timer = useRef();
  useEffect(() => setBri(lamp.bri), [lamp.id, lamp.bri]);
  const changeBri = (v) => {
    setBri(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => d.setLamp(lamp.id, { on: true, bri: v }), 250);
  };
  const swatches = lamp.type === "white" ? WHITES : [...WHITES, ...COLORS];
  return (
    <div className="card" style={{ borderRadius: 24, padding: 18, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 40, height: 40, borderRadius: 20, flex: "none", ...(on ? { background: lamp.c, boxShadow: `0 0 18px ${lamp.c}` } : { background: "var(--chip)" }) }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em" }}>{lamp.name}</span>
          <span className="mute" style={{ fontSize: 13 }}>
            {lamp.room} · {lamp.off ? "niet bereikbaar" : on ? (lamp.type === "plug" ? "aan" : `${lamp.bri}% aan`) : "uit"}
          </span>
        </div>
        {!lamp.off && (
          <button className="switch" onClick={() => d.setLamp(lamp.id, { on: !on })} aria-label="Lamp aan of uit" aria-pressed={on}>
            <span />
          </button>
        )}
      </div>
      {!lamp.off && lamp.type !== "plug" && (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <label htmlFor="bri">Helderheid</label>
              <span className="num" style={{ color: "var(--ink)" }}>{bri}%</span>
            </div>
            <input id="bri" type="range" min="1" max="100" value={bri} onChange={(e) => changeBri(+e.target.value)} />
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }} role="group" aria-label="Kleur">
            {swatches.map(([name, c, kelvin]) => (
              <button
                key={name}
                aria-label={name}
                onClick={() => d.setLamp(lamp.id, { c, kelvin, on: true })}
                style={{ width: 32, height: 32, borderRadius: 16, cursor: "pointer", padding: 0, background: c, border: "2px solid var(--card)", boxShadow: `0 0 0 ${lamp.c === c ? "2px var(--ink)" : "1px var(--line)"}` }}
              />
            ))}
          </div>
        </>
      )}
      {lamp.type === "plug" && <p className="note">Slimme stekker: schakelt de 4 keukenlampen samen aan of uit. Dimmen kan hier niet.</p>}
      {lamp.off && <p className="note" style={{ color: "var(--bad)" }}>Niet bereikbaar. Staat de wandschakelaar uit? De app laat zien zodra de lamp weer online is.</p>}
    </div>
  );
}

export function Scenes({ d, scene, setScene }) {
  return (
    <div role="group" aria-label="Scènes" style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8 }}>
      {SCENES.map((s) => (
        <button
          key={s.id}
          aria-pressed={s.id === scene}
          onClick={() => {
            setScene(s.id);
            d.runScene(s.id);
          }}
          style={{ height: 44, borderRadius: 14, fontSize: 13, fontWeight: 500, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, border: `1px solid ${s.id === scene ? "var(--ink)" : "var(--line)"}`, background: "var(--card)" }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 4, background: s.dot, boxShadow: `0 0 6px ${s.dot}` }} />
          {s.label}
        </button>
      ))}
    </div>
  );
}

export const countOn = (lamps) => lamps.reduce((a, l) => a + (l.on && !l.off ? l.entities.length : 0), 0);
export const countAll = (lamps) => lamps.reduce((a, l) => a + l.entities.length, 0);

export default function Lampen({ d }) {
  const [selId, setSel] = useState("eettafel");
  const [scene, setScene] = useState(null);
  const lamp = d.lamps.find((l) => l.id === selId);
  return (
    <>
      {!d.live && <div className="banner">Voorbeeld: de knoppen werken, maar schakelen nog niets. Zodra Home Assistant gekoppeld is, bedien je hier echt je Hue-lampen.</div>}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span className="mute" style={{ fontSize: 15 }}>
          <span className="num" style={{ color: "var(--ink)", fontWeight: 600 }}>{countOn(d.lamps)}</span> van {countAll(d.lamps)} lampen aan
        </span>
        <button
          className="pill"
          onClick={() => {
            setScene(null);
            d.allOff();
          }}
        >
          Alles uit
        </button>
      </div>
      <Scenes d={d} scene={scene} setScene={setScene} />
      <div className="card" style={{ padding: 16 }}>
        <FloorPlan lamps={d.lamps} selId={selId} onPick={setSel} />
      </div>
      {lamp && <LampPanel d={d} lamp={lamp} />}
    </>
  );
}
