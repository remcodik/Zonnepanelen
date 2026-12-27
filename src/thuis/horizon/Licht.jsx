// Licht: kies onderaan een kleur en veeg over de lampen op de plattegrond. Het licht valt
// zoals in huis: het stopt bij de muren. De laatst aangeraakte lamp kun je eronder precies instellen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Scenes, SceneBeheer, LampPanel, countOn, countAll, useLive } from "../screens/Lampen.jsx";
import { KnopRij } from "../screens/Acties.jsx";
import Uitklap from "../screens/Uitklap.jsx";
import { Icon, P } from "../icons.jsx";
import { lampCaps } from "../caps.js";
import { hx, rgb, scherp } from "./kleur.js";

// Maten in mm, zelfde tekening als docs/plattegrond.svg.txt.
const FULL = { x: -600, y: 150, w: 11500, h: 14900 };
const VAK = { x: -330, y: -200, w: 8200, h: 14300 };
const HUIS = [[0, 1720], [5000, 1720], [5000, 0], [7140, 0], [7140, 10750], [5700, 10750], [5700, 13480], [4190, 13480], [4190, 13900], [0, 13900]];
const MUREN = [[5000, 1720, 5000, 4500], [5000, 4500, 5750, 4500], [6650, 4500, 7140, 4500], [3350, 7450, 7140, 7450], [3350, 7450, 3350, 8600], [3350, 8600, 3700, 8600], [4250, 8600, 7140, 8600], [4300, 7450, 4300, 8600], [5500, 7450, 5500, 8600], [4400, 8600, 4400, 8750], [4400, 9550, 4400, 10100], [4400, 10100, 5700, 10100], [5700, 10100, 5700, 10750], [4400, 9700, 5200, 9700], [5200, 9700, 5200, 10100]];
const LIJNEN = [...MUREN, ...HUIS.map((p, i) => [...p, ...HUIS[(i + 1) % HUIS.length]])];
// Plek van losse spots binnen een groep.
const SPOTS = {
  spots_w: [[1600, 7150], [1600, 6050], [1600, 6600], [1600, 5500]],
  spots_c: [[1550, 7950], [1550, 8400], [3000, 8400], [3000, 7950]],
};
const BUITEN = new Set(["achter_l", "achter_r", "voordeur"]);
const KIES = "Alleen kiezen"; // tik = lamp selecteren zonder hem aan of uit te zetten
const KWASTEN = [[KIES], ["Uit", null], ["Warm", "#FFC27A", 2700], ["Helder", "#FFF1DC", 4500], ["Gloed", "#FF8A4C"], ["Paars", "#A27BFF"], ["Blauw", "#5AA9FF"], ["Groen", "#5FE0A0"]];

const punten = (lamps) => lamps.flatMap((l) => l.members.map((m, i) => {
  const [x, y] = SPOTS[l.id]?.[i] || [FULL.x + (l.x / 100) * FULL.w, FULL.y + (l.y / 100) * FULL.h];
  return { ...m, x, y, lamp: l, on: m.on && !m.off };
}));

// Lichtvlek: straal per richting tot de eerste muur.
function vlek(p, R) {
  const pts = [];
  for (let q = 0; q < 200; q++) {
    const a = (q / 200) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let m = R;
    for (const [x0, y0, x1, y1] of LIJNEN) {
      const ex = x1 - x0, ey = y1 - y0, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const r = ((x0 - p.x) * ey - (y0 - p.y) * ex) / den, v = ((x0 - p.x) * dy - (y0 - p.y) * dx) / den;
      if (r > 1 && r < m && v >= 0 && v <= 1) m = r;
    }
    pts.push([p.x + dx * m, p.y + dy * m]);
  }
  return pts;
}

function teken(el, w, list, sel, donker) {
  const k = w / VAK.w, h = VAK.h * k, g = scherp(el, w, h), P = (x, y) => [(x - VAK.x) * k, (y - VAK.y) * k];
  const C = donker ? { vloer: "#141a36", muur: "#5b679a", rand: "#a9b4e0", uit: "#080c1e", uitR: "#8f9bcb" } : { vloer: "#2a3050", muur: "#7c87b4", rand: "#3d4668", uit: "#1a2040", uitR: "#b9c2e6" };
  const huis = () => { g.beginPath(); HUIS.forEach((p, i) => (i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p)))); g.closePath(); };
  huis(); g.fillStyle = C.vloer; g.fill();
  g.globalCompositeOperation = donker ? "lighter" : "source-over";
  for (const p of list) {
    if (!p.on) continue;
    const R = BUITEN.has(p.lamp.id) ? 500 + p.bri * 9 : 1100 + p.bri * 17, c = hx(p.c), c0 = P(p.x, p.y), o = 0.1 + p.bri / 330;
    const G = g.createRadialGradient(...c0, 0, ...c0, R * k);
    G.addColorStop(0, rgb(c, o)); G.addColorStop(0.4, rgb(c, o * 0.45)); G.addColorStop(1, rgb(c, 0));
    g.fillStyle = G; g.beginPath(); vlek(p, R).forEach((q, i) => (i ? g.lineTo(...P(...q)) : g.moveTo(...P(...q)))); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = "source-over";
  g.strokeStyle = C.muur; g.lineWidth = 2; g.lineCap = "square";
  MUREN.forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(...P(a, b)); g.lineTo(...P(c, d)); g.stroke(); });
  huis(); g.strokeStyle = C.rand; g.lineWidth = 3.5; g.stroke();
  const s = Math.max(1, w / 300);
  for (const p of list) {
    const c = P(p.x, p.y);
    if (p.lamp.id === sel) { g.beginPath(); g.arc(...c, 11 * s, 0, 7); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.5; g.stroke(); }
    g.beginPath(); g.arc(...c, (p.on ? 6 : 4.5) * s, 0, 7);
    if (p.on) { g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2.5 * s; g.strokeStyle = p.c; g.stroke(); }
    else { g.fillStyle = C.uit; g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.uitR; if (p.off) g.setLineDash([2, 3]); g.stroke(); g.setLineDash([]); }
  }
}

export default function Licht({ d, dark, ipad, go, ctx, beheer: beheer0 = false }) {
  const [beheer, setBeheer] = useState(beheer0);
  useEffect(() => { if (beheer0) setBeheer(true); }, [beheer0]);
  const [gekozen, setGekozen] = useState(null); // lamp aangetikt met "Alleen kiezen": klap "Eén lamp" open
  const [kwast, setKwast] = useState(2);
  const [bri, setBri] = useState(70);
  const [sel, setSel] = useState("eettafel");
  const [scene, setScene] = useState(null);
  const [tip, setTip] = useState("");
  const [w, setW] = useState(0);
  const cv = useRef(), vak = useRef(), streek = useRef(null);
  const list = useMemo(() => punten(d.lamps), [d.lamps]);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.floor(Math.min(e.contentRect.width, (window.innerHeight * (ipad ? 0.74 : 0.6) * VAK.w) / VAK.h))));
    ro.observe(vak.current);
    return () => ro.disconnect();
  }, [ipad]);
  useEffect(() => { if (w) teken(cv.current, w, list, sel, dark); }, [w, list, sel, dark]);

  const raak = (e, eerste) => {
    const r = cv.current.getBoundingClientRect(), mm = VAK.w / r.width, x = VAK.x + (e.clientX - r.left) * mm, y = VAK.y + (e.clientY - r.top) * mm;
    let hit = null, bd = (eerste ? 26 : 20) * mm;
    for (const p of list) { const a = Math.hypot(p.x - x, p.y - y); if (a < bd) { bd = a; hit = p; } }
    if (!hit || streek.current.has(hit.id)) return;
    streek.current.add(hit.id);
    setSel(hit.lamp.id);
    if (hit.off) return setTip(`${hit.lamp.name} is niet bereikbaar. Staat de wandschakelaar uit?`);
    const [naam, c, kelvin] = KWASTEN[kwast], caps = lampCaps(hit.lamp);
    if (naam === KIES) { setGekozen(`${hit.lamp.id}-${Date.now()}`); return setTip(`${hit.lamp.name} gekozen (niet geschakeld). Regel hem met de schuif, of hieronder bij Eén lamp precies.`); }
    const patch = !c ? { on: false } : { on: true, ...(caps.dim ? { bri } : {}), ...(kelvin && caps.ct ? { kelvin } : caps.color ? { c } : {}) };
    // Nog een keer tikken met dezelfde kleur doet de lamp uit.
    const zelfde = eerste && hit.on && c && (!caps.dim || Math.abs(hit.bri - bri) < 3) && (!caps.color || (kelvin ? hit.kelvin === kelvin : hit.c.toUpperCase() === c));
    setScene(null);
    setTip(c && !kelvin && !caps.color ? `${hit.lamp.name} kan geen kleur, dus gewoon wit.` : "");
    d.setLamp(hit.lamp.id, zelfde ? { on: false } : patch, [hit.id]);
  };

  const lamp = d.lamps.find((l) => l.id === sel);
  const aan = countOn(d.lamps);
  // Bij Kies regelt de schuif meteen de gekozen lamp, anders geldt hij voor de volgende lamp die je aantikt.
  const kies = KWASTEN[kwast][0] === KIES;
  const [lampBri, setLampBri] = useLive(lamp?.on ? lamp.bri : 0, (v) => { setScene(null); d.setLamp(lamp.id, { on: true, bri: v }); });
  const vast = kies && (!lamp || lamp.off || !lampCaps(lamp).dim);
  const stand = kies ? lampBri : bri;
  const briLabel = !kies ? "Helderheid voor de volgende lamp" : !lamp ? "Kies een lamp" : lamp.off ? `${lamp.name} is niet bereikbaar` : vast ? `${lamp.name} kan niet dimmen` : `Helderheid ${lamp.name}`;
  const plan = (
    <div className="hz-plan">
      <div ref={vak} className="hz-planvak">
        <canvas ref={cv} style={{ width: w, height: (w * VAK.h) / VAK.w }} role="img" aria-label={`Plattegrond, ${aan} lampen aan. Per lamp instellen kan in de lijst hieronder.`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); streek.current = new Set(); raak(e, true); }}
          onPointerMove={(e) => streek.current && raak(e, false)} onPointerUp={() => { streek.current = null; }} onPointerCancel={() => { streek.current = null; }} />
      </div>
      <div className="hz-kwasten" role="group" aria-label="Kleur om mee te vegen">
        {KWASTEN.map(([n, c], i) => (
          <button key={n} aria-pressed={i === kwast} onClick={() => setKwast(i)}><i style={c ? { background: c } : null} className={c ? "" : n === KIES ? "kies" : "uit"}>{n === KIES && <Icon d={P.hand} size={20} />}</i>{n}</button>
        ))}
      </div>
    </div>
  );
  const rest = (
    <>
      <label className="hz-bri"><span>{briLabel}</span><input className="rng" type="range" min="1" max="100" disabled={vast} value={Math.max(1, stand)} onChange={(e) => (kies ? setLampBri : setBri)(+e.target.value)} style={{ "--p": `${stand}%`, "--fill": "var(--sunf)", opacity: vast ? 0.4 : 1 }} /><b>{vast ? "" : kies && !lamp.on && !lampBri ? "uit" : `${stand}%`}</b></label>
      {!d.live && <p className="note">Voorbeeld: de lampen reageren hier, maar thuis gebeurt nog niets tot de Pi draait.</p>}
      <Uitklap titel="Scènes" sub="Starten, eigen scène maken, beheren" id="sc-beheer" open={beheer0}>
        <div className="hz-sh" style={{ marginTop: 4 }}>
          <span className="mute" style={{ fontSize: 13 }}>{beheer ? "Naam, kleur, lampen, volgorde" : "Tik om te starten"}</span>
          <span style={{ display: "flex", gap: 16 }}>
            {!beheer && <button className="act-link" onClick={() => { setScene(null); d.allOff(); }}>Alles uit</button>}
            <button className="act-link" aria-pressed={beheer} onClick={() => setBeheer(!beheer)}>{beheer ? "Klaar" : "Beheer"}</button>
          </span>
        </div>
        {beheer ? <SceneBeheer d={d} go={go} /> : <Scenes d={d} scene={scene} setScene={setScene} onBeheer={() => setBeheer(true)} />}
      </Uitklap>
      <Uitklap titel="Eén lamp precies instellen" sub={lamp ? `Gekozen: ${lamp.name}` : "Aan/uit, helderheid, kleur"} open={gekozen} stil>
        <div className="hz-chips" role="group" aria-label="Lamp kiezen">
          {d.lamps.map((l) => <button key={l.id} aria-pressed={l.id === sel} onClick={() => setSel(l.id)}><i style={{ background: l.on && !l.off ? l.c : "transparent" }} />{l.name}</button>)}
        </div>
        {lamp && <LampPanel d={d} lamp={lamp} />}
      </Uitklap>
    </>
  );
  const favs = <KnopRij d={d} ctx={ctx} go={go} scherm="licht" />;
  const kop = <p className="hz-zin" aria-live="polite">{tip || (kies ? "Alleen kiezen: tik een lamp om hem in te stellen. Hij gaat niet aan of uit." : aan ? `${aan} van ${countAll(d.lamps)} lampen aan. Kies een kleur en veeg over de lampen.` : d.stil && !d.stil.at ? "Welke lampen aan zijn, is nu niet bekend." : "Alles is uit. Kies een kleur en tik een lamp aan.")}</p>;
  if (ipad) return <div className="hz-twee"><div>{favs}{kop}{plan}</div><div>{rest}</div></div>;
  return <>{favs}{kop}{plan}{rest}</>;
}
