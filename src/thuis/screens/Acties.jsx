// Acties: alle knoppen van het huis op één plek. Elders in de app staan alleen de knoppen die
// bij dat scherm horen (laadmodus bij Laden, scènes bij Lampen) en een link hierheen.
// Op Nu staan maximaal 4 vastgezette acties (ster aan/uit hier).
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { haService } from "../api.js";
import { DEVICES, SCENES } from "../../../api/_lib/thuis-config.js";
import { usePlanCtx } from "./Planner.jsx";
import Vaatwasser from "./Vaatwasser.jsx";

const PIN_KEY = "thuis:vast";
const PIN_DEFAULT = ["laden-nu", "voorverwarmen", "weg", "alles-uit"];
const MAX_PIN = 4;

export function usePins() {
  const [pins, setPins] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PIN_KEY)) || PIN_DEFAULT; } catch { return PIN_DEFAULT; }
  });
  const toggle = (id) => {
    const next = pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id].slice(-MAX_PIN);
    localStorage.setItem(PIN_KEY, JSON.stringify(next));
    setPins(next);
  };
  return [pins, toggle];
}

// Kamers uit de iRobot-kaart (i5+). Echte kamer-id's halen we op de Pi op; tot dan voorbeeld.
const KAMERS = ["Woonkamer", "Keuken", "Eethoek", "Hal en gang"];

// Alle eenknops-acties. on(d, ctx) = staat aan; run(d, ctx) = uitvoeren.
export function actions(d, ctx) {
  const live = d.live;
  const ha = async (fn, ok) => {
    if (!live) return d.say(`Voorbeeld: ${ok}`);
    try { await fn(); d.say(ok); setTimeout(d.reload, 1500); } catch (e) { d.say(e.message); }
  };
  return [
    { id: "laden-nu", k: "Nu vol", group: "auto", icon: P.nu, c: "var(--car)", t: "Nu vol laden", s: ctx.mode === "direct" ? "Laadt meteen op 11 kW" : "Negeert het plan", on: ctx.mode === "direct", run: () => ctx.setMode(ctx.mode === "direct" ? "zon" : "direct") },
    { id: "voorverwarmen", k: "Verwarm auto", group: "auto", icon: P.heat, c: "#E5484D", t: d.car.climate ? "Stop verwarmen" : "Voorverwarmen", s: d.car.climate ? "Auto warmt op" : "Škoda op temperatuur", on: d.car.climate, run: () => d.carAction("climate") },
    {
      id: "weg", k: "Ik ga weg", group: "huis", icon: P.weg, c: "var(--grid)", t: "Ik ga weg", s: "Lampen + tv uit · Roomba start · laden op zon",
      run: () => ha(async () => {
        await d.allOff();
        await haService("media_player", "turn_off", DEVICES.tv.player).catch(() => {});
        await haService("vacuum", "start", DEVICES.roomba.vacuum).catch(() => {});
        if (ctx.mode === "direct") ctx.setMode("zon");
      }, "Tot straks: lampen en tv uit, Roomba zuigt"),
    },
    { id: "alles-uit", k: "Lampen uit", group: "huis", icon: P.lampen, c: "var(--sunf)", t: "Alle lampen uit", s: "Binnen en buiten", run: () => d.allOff() },
    { id: "roomba", k: "Roomba", group: "huis", icon: P.roomba, c: "var(--good)", t: d.devices.roomba === "cleaning" ? "Roomba naar dock" : "Roomba hele huis", s: "Zuigen of terug naar dock", run: () => ha(() => haService("vacuum", d.devices.roomba === "cleaning" ? "return_to_base" : "start", DEVICES.roomba.vacuum), "Roomba gestart") },
    { id: "film", k: "Film", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Filmavond", s: "Tv aan · lampen op Film", run: () => ha(async () => { await haService("media_player", "turn_on", DEVICES.tv.player); await d.runScene("film"); }, "Filmavond") },
  ];
}

function Row({ a, pinned, onPin }) {
  return (
    <div className="row" style={{ gap: 12 }}>
      <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}><Icon d={a.icon} size={19} /></span>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{a.t}</span>
        <span className="mute" style={{ fontSize: 12 }}>{a.s}</span>
      </div>
      <button className={`act-star${pinned ? " on" : ""}`} aria-pressed={pinned} aria-label={pinned ? `${a.t} los van Nu` : `${a.t} vastzetten op Nu`} onClick={onPin}>★</button>
      <button className={`pill${a.on ? " on" : ""}`} style={{ fontSize: 13, fontWeight: 600, padding: "0 14px", minWidth: 64 }} onClick={a.run}>{a.on ? "Aan" : "Start"}</button>
    </div>
  );
}

function Groep({ title, link, children }) {
  return (
    <div className="card" style={{ padding: "6px 18px 10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "12px 0 4px" }}>
        <h2 className="h2">{title}</h2>
        {link && <button className="act-link" onClick={link.go}>{link.t} ›</button>}
      </div>
      {children}
    </div>
  );
}

// Strook op Nu: de vastgezette acties + "Alle".
export function VasteActies({ d, go, ctx }) {
  const [pins] = usePins();
  const all = actions(d, ctx);
  const list = pins.map((id) => all.find((a) => a.id === id)).filter(Boolean);
  return (
    <div className="act-strip" role="group" aria-label="Snelle acties">
      {list.map((a) => (
        <button key={a.id} className={`act-tile${a.on ? " on" : ""}`} onClick={a.run} style={{ "--ac": a.c }}>
          <span className="act-ic"><Icon d={a.icon} size={18} /></span>
          <span>{a.k || a.t}</span>
        </button>
      ))}
      <button className="act-tile more" onClick={() => go("acties")}>
        <span className="act-ic"><Icon d={P.acties} size={18} /></span>
        <span>Alle</span>
      </button>
    </div>
  );
}

export default function Acties({ d, go }) {
  const ctx = usePlanCtx(d);
  const [pins, togglePin] = usePins();
  const all = actions(d, ctx);
  const by = (g) => all.filter((a) => a.group === g);
  const scenes = [...SCENES, ...(d.customScenes || []).map((s) => ({ id: s.id, label: s.label, dot: "var(--sunf)" }))];

  return (
    <>
      <span className="mute" style={{ fontSize: 13, lineHeight: 1.45, padding: "0 4px" }}>
        Alle knoppen bij elkaar. Met ★ zet je er maximaal {MAX_PIN} vast bovenaan Nu. Instellen (tijden, limieten, adres) blijft in Instellingen.
      </span>

      <Groep title="Auto" link={{ t: "Planning", go: () => go("laden") }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 0 10px", borderBottom: "1px solid var(--line)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Laadmodus</span>
            <button className={`act-star${pins.includes("laden-nu") ? " on" : ""}`} aria-pressed={pins.includes("laden-nu")} aria-label="Nu vol vastzetten op Nu" onClick={() => togglePin("laden-nu")}>★</button>
          </div>
          <div className="seg" role="radiogroup" aria-label="Laadmodus" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            {[["direct", "Nu vol"], ["zon", "Zon"], ["goedkoop", "Goedkoopst"]].map(([k, l]) => (
              <button key={k} aria-pressed={ctx.mode === k} onClick={() => ctx.setMode(k)}>{l}</button>
            ))}
          </div>
          <span className="mute" style={{ fontSize: 12 }}>{ctx.mode === "direct" ? "Laadt meteen vol, negeert het plan." : ctx.mode === "zon" ? "Eerst eigen zon, rest in goedkope uren. Vol vóór vertrek." : "Alleen de goedkoopste uren. Vol vóór vertrek."}</span>
        </div>
        {by("auto").filter((a) => a.id !== "laden-nu").map((a) => <Row key={a.id} a={a} pinned={pins.includes(a.id)} onPin={() => togglePin(a.id)} />)}
      </Groep>

      <Groep title="Huis">
        {by("huis").map((a) => <Row key={a.id} a={a} pinned={pins.includes(a.id)} onPin={() => togglePin(a.id)} />)}
      </Groep>

      <Groep title="Lampscènes" link={{ t: "Per lamp", go: () => go("lampen") }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "8px 0 6px" }}>
          {scenes.map((s) => (
            <button key={s.id} className="pill" onClick={() => d.runScene(s.id)} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: s.dot }} />{s.label}
            </button>
          ))}
        </div>
      </Groep>

      <Groep title="Roomba per kamer">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, padding: "8px 0 6px" }}>
          {KAMERS.map((k) => (
            <button key={k} className="pill" style={{ fontSize: 13 }} onClick={() => d.say(`${k}: kamerknoppen werken zodra de Pi draait`)}>{k}</button>
          ))}
        </div>
        <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>Voorbeeld. De kamers komen uit de kaart van je i5+, die halen we op de Pi op.</span>
      </Groep>

      <Vaatwasser d={d} />

      <Groep title="Op je iPhone">
        <div className="act-ios">
          <div><b>Kijken</b><span>Widgets op je beginscherm (Scriptable): zon, vertrek, afval, laden. Tik = deze app.</span></div>
          <div><b>Knoppen</b><span>Opdrachten-widget met 4 acties, bijv. Nu vol · Zon · Voorverwarmen · Ik ga weg. Werkt zonder de app te openen.</span></div>
          <div><b>Eén favoriet</b><span>Actieknop of Siri: "Ik ga weg".</span></div>
        </div>
        <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>De Opdrachten-knoppen maken we zodra Home Assistant op de Pi draait: elke actie hier krijgt dan een eigen opdracht.</span>
      </Groep>
    </>
  );
}
