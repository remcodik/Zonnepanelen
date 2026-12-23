// Bediening per lamp en scènes; het scherm zelf is horizon/Licht.jsx.
import { useEffect, useRef, useState } from "react";
import { SCENES } from "../../../api/_lib/thuis-config.js";
import { sceneDot } from "../scenes.js";
import { lampCaps } from "../caps.js";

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
export function useLive(value, send) {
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

const SC_KLEUREN = ["#FFB866", "#FF8A5C", "#9B7BFF", "#5AA9FF", "#5FE0A0", "#EAF2FF"];
const kort = (t) => t.toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
// Herkomst van een scène, zodat twee scènes met dezelfde naam uit elkaar te houden zijn.
export const herkomst = (s) => (s.vast ? (s.aangepast ? "Vast, aangepast" : "Vast") : s.gemaakt ? `Eigen, ${kort(s.gemaakt)}` : "Eigen");

// Scènes als knoppen; met "+ Eigen scène" leg je de huidige lampen vast. Beheren gaat via SceneBeheer.
export function Scenes({ d, scene, setScene, onBeheer }) {
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const zichtbaar = d.scenes.filter((s) => !s.verborgen);
  const dubbel = new Set(zichtbaar.map((s) => s.label.toLowerCase()).filter((l, i, a) => a.indexOf(l) !== i));
  const save = () => {
    const lights = d.snapshot();
    const label = name.trim() || `Scène ${d.scenes.filter((s) => s.eigen).length + 1}`;
    const id = `eigen-${Date.now().toString(36)}`;
    d.saveScene({ id, label, dot: sceneDot(lights), lights, fav: false });
    setScene(id);
    setName("");
    setMaking(false);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div role="group" aria-label="Scènes" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {zichtbaar.map((s) => (
          <button key={s.id} aria-pressed={s.id === scene} onClick={() => { setScene(s.id); d.runScene(s.id); }} className="scene-chip">
            <span style={{ width: 9, height: 9, borderRadius: 5, background: s.dot, boxShadow: `0 0 8px ${s.dot}` }} />
            {s.label}
            {dubbel.has(s.label.toLowerCase()) && <small className="sc-tag">{s.vast ? "vast" : "eigen"}</small>}
          </button>
        ))}
        {!making && <button className="scene-chip add" onClick={() => setMaking(true)}>+ Eigen scène</button>}
      </div>
      {dubbel.size > 0 && !making && (
        <button className="act-link" style={{ alignSelf: "flex-start", fontSize: 13, textAlign: "left" }} onClick={onBeheer}>
          Je hebt scènes met dezelfde naam. Tik hier om er één te hernoemen of te verwijderen ›
        </button>
      )}
      {making && (
        <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10, borderRadius: 18 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Nieuwe scène</span>
          <span className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>Zet de lampen zoals je ze wilt hebben: aan of uit, helderheid, kleur of wittint, ook per spot. Leg het daarna vast.</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Naam, bijv. Etentje" maxLength={24} className="kn-in" />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="pill" style={{ flex: 1 }} onClick={() => setMaking(false)}>Annuleer</button>
            <button className="pill" style={{ flex: 2, background: "var(--ink)", color: "var(--bg)", border: 0 }} onClick={save}>Leg huidige lampen vast</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Beheer: alle scènes (ook verborgen) met herkomst, volgorde en wijzigen. Welke als knop bovenaan staan
// kies je, zoals alle knoppen, bij Knoppen indelen.
export function SceneBeheer({ d, go }) {
  const [open, setOpen] = useState(null);
  const n = d.scenes.length;
  return (
    <div className="sc-lijst" role="list" aria-label="Scènes beheren">
      <p className="mute" style={{ fontSize: 13, lineHeight: 1.45, margin: "0 0 4px" }}>Met de pijlen zet je de scènes op volgorde. Vaste scènes komen uit de app; die kun je aanpassen of verbergen, en altijd terugzetten. {go && <button className="act-link" style={{ fontSize: 13, color: "var(--grid)" }} onClick={() => go("acties", "indelen-licht")}>Welke bovenaan Licht staan: Knoppen indelen ›</button>}</p>
      {d.scenes.map((s, i) => (
        <div key={s.id} role="listitem" className={`sc-rij${s.verborgen ? " weg" : ""}`}>
          <div className="sc-kop">
            <span className="sc-dot" style={{ background: s.dot }} />
            <span className="sc-naam"><b>{s.label}</b><small>{s.verborgen ? "Verborgen" : herkomst(s)}</small></span>
            <button className="sc-pijl" aria-label={`${s.label} omhoog`} disabled={i === 0} onClick={() => d.moveScene(s.id, -1)}>↑</button>
            <button className="sc-pijl" aria-label={`${s.label} omlaag`} disabled={i === n - 1} onClick={() => d.moveScene(s.id, 1)}>↓</button>
            {s.verborgen
              ? <button className="pill" style={{ fontSize: 13 }} onClick={() => d.patchScene(s.id, { verborgen: false })}>Terugzetten</button>
              : <button className="pill" style={{ fontSize: 13 }} aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>{open === s.id ? "Klaar" : "Wijzig"}</button>}
          </div>
          {open === s.id && <SceneEdit d={d} s={s} sluit={() => setOpen(null)} />}
        </div>
      ))}
    </div>
  );
}

function SceneEdit({ d, s, sluit }) {
  const [naam, setNaam] = useState(s.label);
  const [zeker, setZeker] = useState(false);
  const kleuren = SC_KLEUREN.includes(s.dot) ? SC_KLEUREN : [s.dot, ...SC_KLEUREN.slice(0, 5)];
  const bewaarNaam = () => naam.trim() && naam.trim() !== s.label && d.patchScene(s.id, { label: naam.trim() });
  const vastleggen = () => { const lights = d.snapshot(); d.patchScene(s.id, { lights, dot: sceneDot(lights) }); d.say(`${s.label}: huidige lampen vastgelegd`); };
  return (
    <div className="kn-ed">
      <input className="kn-in" value={naam} maxLength={24} aria-label="Naam van de scène" onChange={(e) => setNaam(e.target.value)} onBlur={bewaarNaam} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      <div style={{ display: "flex", gap: 8 }} role="radiogroup" aria-label="Kleur van het bolletje">
        {kleuren.map((c) => <button key={c} className={`kn-kl${c === s.dot ? " on" : ""}`} style={{ background: c }} aria-pressed={c === s.dot} aria-label={`Kleur ${c}`} onClick={() => d.patchScene(s.id, { dot: c })} />)}
      </div>
      <span className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>Lampen wijzigen: zet ze eerst zoals je wilt (plattegrond of per lamp), tik dan op de knop. {s.vast && !Object.keys(s.lights).length ? "Nu gebruikt deze scène de standaardstand." : ""}</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="pill" onClick={() => d.runScene(s.id)}>Probeer</button>
        <button className="pill on" onClick={vastleggen}>Leg huidige lampen vast</button>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {s.vast && s.aangepast && <button className="pill" onClick={() => { d.resetScene(s.id); setNaam(SCENES.find((x) => x.id === s.id).label); }}>Standaard terug</button>}
        {s.vast && <button className="pill" onClick={() => { d.deleteScene(s.id); sluit(); }}>Verberg</button>}
        {s.eigen && !zeker && <button className="pill" style={{ color: "var(--bad)" }} onClick={() => setZeker(true)}>Verwijder</button>}
        {s.eigen && zeker && (
          <>
            <span style={{ alignSelf: "center", fontSize: 13 }}>{s.label} echt weg?</span>
            <button className="pill" style={{ color: "var(--bad)" }} onClick={() => { d.deleteScene(s.id); sluit(); }}>Ja, verwijder</button>
            <button className="pill" onClick={() => setZeker(false)}>Nee</button>
          </>
        )}
      </div>
    </div>
  );
}

export const countOn = (lamps) => lamps.reduce((a, l) => a + (l.off ? 0 : l.onCount || 0), 0);
export const countAll = (lamps) => lamps.reduce((a, l) => a + l.entities.length, 0);
