import { useEffect, useRef, useState } from "react";
import FloorPlan from "./FloorPlan.jsx";
import { SCENES } from "../../../api/_lib/thuis-config.js";
import { sceneDot } from "../scenes.js";
import { lampCaps } from "../caps.js";
export { lampCaps };

const K_MIN = 2200, K_MAX = 6500;
const COLORS = [
  ["Amber", "#FF9A3D"],
  ["Koraal", "#FF8A5C"],
  ["Roze", "#FF6FA8"],
  ["Violet", "#9B7BFF"],
  ["Blauw", "#5AA9FF"],
  ["Groen", "#4ED08A"],
];

function hslHex(h, s = 90, l = 60) {
  s /= 100; l /= 100;
  const f = (n) => { const k = (n + h / 30) % 12; const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}
function hexHue(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 30;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round((h * 60 + 360) % 360);
}

// Schuif die pas na loslaten (of na 250 ms stilstand) naar de lamp stuurt.
function useLive(value, send) {
  const [v, setV] = useState(value);
  const t = useRef();
  useEffect(() => setV(value), [value]);
  return [v, (x) => { setV(x); clearTimeout(t.current); t.current = setTimeout(() => send(x), 250); }];
}

export function LampPanel({ d, lamp }) {
  const group = lamp.members.length > 1;
  const [pick, setPick] = useState(null); // null = hele groep, anders entity_id
  useEffect(() => setPick(null), [lamp.id]);
  const m = pick ? lamp.members.find((x) => x.id === pick) : null;
  const cur = m || lamp;
  const only = pick ? [pick] : undefined;
  const on = cur.on && !cur.off;
  const caps = lampCaps(lamp);
  const colorable = caps.color;
  const startMode = () => (colorable && !(caps.ct && cur.kelvin) ? "kleur" : caps.ct ? "wit" : null);
  const [mode, setMode] = useState(startMode);
  useEffect(() => setMode(startMode()), [lamp.id, pick, caps.color, caps.ct]);
  const [bri, setBri] = useLive(cur.bri, (v) => d.setLamp(lamp.id, { on: true, bri: v }, only));
  const [k, setK] = useLive(cur.kelvin || 2700, (v) => d.setLamp(lamp.id, { on: true, kelvin: v }, only));
  const [hue, setHue] = useLive(hexHue(cur.c), (v) => d.setLamp(lamp.id, { on: true, c: hslHex(v) }, only));
  const kPct = ((k - K_MIN) / (K_MAX - K_MIN)) * 100;
  const status = lamp.off ? "niet bereikbaar" : group && !pick ? (lamp.onCount ? `${lamp.onCount} van ${lamp.members.length} aan` : "uit") : on ? (!caps.dim ? "aan" : `${cur.bri}% aan`) : "uit";

  return (
    <div className="card" style={{ borderRadius: 24, padding: 18, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 42, height: 42, borderRadius: 21, flex: "none", transition: "all .3s", ...(on ? { background: cur.c, boxShadow: `0 0 20px ${cur.c}` } : { background: "var(--chip)" }) }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
          <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-.01em" }}>{m ? `${lamp.name} · ${m.name}` : lamp.name}</span>
          <span className="mute" style={{ fontSize: 13 }}>{lamp.room} · {m?.off ? "niet bereikbaar" : status}</span>
        </div>
        {!cur.off && (
          <button className="switch" onClick={() => d.setLamp(lamp.id, { on: !on }, only)} aria-label="Aan of uit" aria-pressed={on}>
            <span />
          </button>
        )}
      </div>

      {group && !lamp.off && (
        <div className="seg" role="group" aria-label="Welke lampen" style={{ gridTemplateColumns: `1.3fr repeat(${lamp.members.length},minmax(0,1fr))` }}>
          <button aria-pressed={!pick} onClick={() => setPick(null)}>Alle {lamp.members.length}</button>
          {lamp.members.map((x, i) => (
            <button key={x.id} aria-pressed={pick === x.id} onClick={() => setPick(x.id)} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: x.on && !x.off ? x.c : "transparent", border: x.on && !x.off ? 0 : "1.5px solid var(--pm)" }} />
              {i + 1}
            </button>
          ))}
        </div>
      )}

      {!cur.off && caps.dim && (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>Helderheid</span>
              <span className="num" style={{ fontSize: 22, fontWeight: 500 }}>{bri}%</span>
            </div>
            <input className="rng" type="range" min="1" max="100" value={bri} aria-label="Helderheid" onChange={(e) => setBri(+e.target.value)}
              style={{ "--track": `linear-gradient(90deg, ${cur.c} 0 ${bri}%, var(--chip) ${bri}% 100%)` }} />
          </div>

          {colorable && caps.ct && (
            <div className="seg" role="group" aria-label="Wit of kleur" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <button aria-pressed={mode === "wit"} onClick={() => setMode("wit")}>Wittint</button>
              <button aria-pressed={mode === "kleur"} onClick={() => setMode("kleur")}>Kleur</button>
            </div>
          )}

          {mode === null ? null : mode === "wit" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input className="rng" type="range" min={K_MIN} max={K_MAX} step="100" value={k} aria-label="Wittint" onChange={(e) => setK(+e.target.value)}
                style={{ "--track": "linear-gradient(90deg,#FFB05A,#FFD7A1 30%,#FFF4E5 55%,#EEF3FF 80%,#CFE0FF)" }} />
              <div className="ticks"><span>Warm</span><span className="num">{k} K</span><span>Koel</span></div>
              <div style={{ display: "flex", gap: 8 }}>
                {[["Kaarslicht", 2200], ["Warm wit", 2700], ["Zacht wit", 3500], ["Daglicht", 5500]].map(([n, kk]) => (
                  <button key={n} className="badge" style={{ border: 0, cursor: "pointer", flex: 1, textAlign: "center", padding: "7px 4px", ...(Math.abs(k - kk) < 150 && kPct >= 0 ? { background: "var(--ink)", color: "var(--bg)" } : {}) }} onClick={() => { setK(kk); }}>{n}</button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <input className="rng" type="range" min="0" max="359" value={hue} aria-label="Kleur" onChange={(e) => setHue(+e.target.value)}
                style={{ "--track": "linear-gradient(90deg,#FF5E5E,#FFB23F,#F5E35A,#5BE08A,#4FD8E8,#5AA9FF,#9B7BFF,#FF6FA8,#FF5E5E)" }} />
              <div style={{ display: "flex", gap: 10, justifyContent: "space-between" }} role="group" aria-label="Snelle kleuren">
                {COLORS.map(([name, c]) => (
                  <button key={name} aria-label={name} onClick={() => { setHue(hexHue(c)); d.setLamp(lamp.id, { c, on: true }, only); }}
                    style={{ width: 36, height: 36, borderRadius: 18, cursor: "pointer", padding: 0, background: c, border: "2px solid var(--card)", boxShadow: `0 0 0 ${cur.c === c ? "2px var(--ink)" : "1px var(--line)"}` }} />
                ))}
              </div>
            </div>
          )}
        </>
      )}
      {lamp.type === "plug" && <p className="note">Slimme stekker: schakelt de 4 keukenlampen samen aan of uit. Dimmen kan hier niet.</p>}
      {!cur.off && caps.dim && !caps.color && !caps.ct && <p className="mute" style={{ fontSize: 12 }}>Deze lamp kan alleen dimmen: geen kleur of wittint.</p>}
      {cur.off && <p className="note" style={{ color: "var(--bad)" }}>Niet bereikbaar. Staat de wandschakelaar uit? De app laat zien zodra de lamp weer online is.</p>}
    </div>
  );
}

export function Scenes({ d, scene, setScene }) {
  const [making, setMaking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const all = [...SCENES.map((s) => ({ ...s, fixed: true })), ...d.customScenes];
  const save = () => {
    const lights = d.snapshot();
    const label = name.trim() || `Scène ${d.customScenes.length + 1}`;
    const id = `eigen-${Date.now().toString(36)}`;
    d.saveScene({ id, label, dot: sceneDot(lights), lights });
    setScene(id);
    setName("");
    setMaking(false);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div role="group" aria-label="Scènes" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {all.map((s) => (
          <button
            key={s.id}
            aria-pressed={s.id === scene}
            onClick={() => {
              if (editing && !s.fixed) return d.deleteScene(s.id);
              setScene(s.id);
              d.runScene(s.id);
            }}
            className="scene-chip"
            data-editing={editing && !s.fixed}
          >
            <span style={{ width: 9, height: 9, borderRadius: 5, background: s.dot, boxShadow: `0 0 8px ${s.dot}` }} />
            {s.label}
            {editing && !s.fixed && <span aria-hidden="true" style={{ marginLeft: 2, color: "var(--bad)", fontWeight: 700 }}>×</span>}
          </button>
        ))}
        {!making && (
          <button className="scene-chip add" onClick={() => { setMaking(true); setEditing(false); }}>+ Eigen scène</button>
        )}
        {d.customScenes.length > 0 && !making && (
          <button className="scene-chip add" onClick={() => setEditing(!editing)}>{editing ? "Klaar" : "Wijzig"}</button>
        )}
      </div>
      {making && (
        <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, borderRadius: 18 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Nieuwe scène</span>
          <span className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>Zet de lampen zoals je ze wilt hebben: aan of uit, helderheid, kleur of wittint, ook per spot. Leg het daarna vast.</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Naam, bijv. Etentje" maxLength={24}
            style={{ font: "inherit", fontSize: 16, color: "var(--ink)", background: "var(--chip)", border: 0, borderRadius: 12, padding: "11px 14px", outline: "none" }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="pill" style={{ flex: 1 }} onClick={() => setMaking(false)}>Annuleer</button>
            <button className="pill" style={{ flex: 2, background: "var(--ink)", color: "var(--bg)", border: 0 }} onClick={save}>Leg huidige lampen vast</button>
          </div>
        </div>
      )}
    </div>
  );
}

export const countOn = (lamps) => lamps.reduce((a, l) => a + (l.off ? 0 : l.onCount || 0), 0);
export const countAll = (lamps) => lamps.reduce((a, l) => a + l.entities.length, 0);

// Scènes ingeklapt: één regel met de actieve scène, tik = alle scènes.
function SceneFold({ d, scene, setScene }) {
  const [open, setOpen] = useState(false);
  const all = [...SCENES, ...d.customScenes];
  const cur = all.find((s) => s.id === scene);
  return (
    <div className="card" style={{ padding: "10px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: 0, padding: 0, font: "inherit", color: "inherit", cursor: "pointer", textAlign: "left" }}>
        {cur && <span style={{ width: 9, height: 9, borderRadius: 5, background: cur.dot, boxShadow: `0 0 8px ${cur.dot}` }} />}
        <span style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>Scènes{cur ? <span className="mute"> · {cur.label}</span> : null}</span>
        <span className="mute" style={{ fontSize: 13 }}>{open ? "Inklappen" : `${all.length} scènes`}</span>
        <span className="mute" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}>▾</span>
      </button>
      {open && <Scenes d={d} scene={scene} setScene={(id) => { setScene(id); setOpen(false); }} />}
    </div>
  );
}

export default function Lampen({ d, ipad }) {
  const [selId, setSel] = useState("eettafel");
  const [scene, setScene] = useState(null);
  const lamp = d.lamps.find((l) => l.id === selId);
  const head = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <span className="mute" style={{ fontSize: 15 }}>
        <span className="num" style={{ color: "var(--ink)", fontWeight: 600 }}>{countOn(d.lamps)}</span> van {countAll(d.lamps)} lampen aan
      </span>
      <button className="pill" onClick={() => { setScene(null); d.allOff(); }}>Alles uit</button>
    </div>
  );
  const banner = !d.live && <div className="banner">Voorbeeld: de knoppen werken, maar schakelen nog niets. Zodra Home Assistant gekoppeld is, bedien je hier echt je Hue-lampen.</div>;
  const plan = (
    <div className="card" style={{ padding: 10, overflow: "hidden" }}>
      <FloorPlan lamps={d.lamps} selId={selId} onPick={setSel} maxWidth={ipad ? 720 : 640} maxHeight={ipad ? (window.innerWidth > 1060 ? window.innerHeight - 120 : window.innerHeight * 0.58) : Math.round(window.innerHeight * 0.5)} />
    </div>
  );
  if (ipad)
    return (
      <div className="two">
        <div className="col sticky">{plan}</div>
        <div className="col">
          {banner}
          {head}
          <Scenes d={d} scene={scene} setScene={setScene} />
          {lamp && <LampPanel d={d} lamp={lamp} />}
        </div>
      </div>
    );
  return (
    <>
      {banner}
      {head}
      <SceneFold d={d} scene={scene} setScene={setScene} />
      {plan}
      {lamp && <LampPanel d={d} lamp={lamp} />}
    </>
  );
}
