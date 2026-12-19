// Acties: alle knoppen van het huis op één plek. Elders in de app staan alleen de knoppen die
// bij dat scherm horen (laadmodus bij Laden, scènes bij Lampen) en een link hierheen.
// Op Nu staan maximaal 4 vastgezette acties (ster aan/uit hier). Eigen knoppen = reeks vaste stappen.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { haService } from "../api.js";
import { DEVICES, SCENES } from "../../../api/_lib/thuis-config.js";
import { usePlanCtx } from "./Planner.jsx";
import Vaatwasser from "./Vaatwasser.jsx";
import { useKnoppen, MAX_PIN } from "../knoppen.js";

// Stappen die je in een eigen knop kunt zetten. Zelfde lijst als de server toestaat (STEP_RE).
export function stepList(d) {
  const sc = [...SCENES, ...(d.customScenes || []).map((x) => ({ id: x.id, label: x.label }))];
  return [
    ["Lampen", [...sc.map((x) => [`scene:${x.id}`, `Scène ${x.label}`]), ["lampen-uit", "Alle lampen uit"]]],
    ["Auto", [["laden-direct", "Laden: Nu vol"], ["laden-zon", "Laden: Zon"], ["laden-goedkoop", "Laden: Goedkoopst"], ["verwarm-aan", "Voorverwarmen aan"], ["verwarm-uit", "Voorverwarmen uit"]]],
    ["Apparaten", [["tv-aan", "Tv aan"], ["tv-uit", "Tv uit"], ["roomba-start", "Roomba start"], ["roomba-dock", "Roomba naar dock"]]],
  ];
}
const stepLabel = (d, st) => stepList(d).flatMap(([, l]) => l).find(([k]) => k === st)?.[1] || st;

async function runSteps(d, ctx, steps, label) {
  const live = d.live;
  const ha = (domain, svc, ent) => (live ? haService(domain, svc, ent) : null);
  try {
    for (const st of steps) {
      if (st.startsWith("scene:")) await d.runScene(st.slice(6));
      else if (st === "lampen-uit") await d.allOff();
      else if (st.startsWith("laden-")) ctx.setMode(st.slice(6));
      else if (st === "verwarm-aan" && !d.car.climate) await d.carAction("climate");
      else if (st === "verwarm-uit" && d.car.climate) await d.carAction("climate");
      else if (st === "tv-aan") await ha("media_player", "turn_on", DEVICES.tv.player);
      else if (st === "tv-uit") await ha("media_player", "turn_off", DEVICES.tv.player);
      else if (st === "roomba-start") await ha("vacuum", "start", DEVICES.roomba.vacuum);
      else if (st === "roomba-dock") await ha("vacuum", "return_to_base", DEVICES.roomba.vacuum);
    }
    d.say(live ? `${label}: klaar` : `Voorbeeld: ${label}`);
    if (live) setTimeout(d.reload, 1500);
  } catch (e) {
    d.say(e.message);
  }
}

// Kamers uit de iRobot-kaart (i5+). Echte kamer-id's halen we op de Pi op; tot dan voorbeeld.
const KAMERS = ["Woonkamer", "Keuken", "Eethoek", "Hal en gang"];

// Alle eenknops-acties. on(d, ctx) = staat aan; run(d, ctx) = uitvoeren.
export function actions(d, ctx, knoppen = []) {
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
    ...knoppen.map((k) => ({ id: k.id, k: k.label, group: "eigen", icon: P.star, c: k.color, t: k.label, s: k.steps.map((x) => stepLabel(d, x)).join(" · ") || "Nog geen stappen", run: () => runSteps(d, ctx, k.steps, k.label), knop: k })),
    { id: "film", k: "Film", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Filmavond", s: "Tv aan · lampen op Film", run: () => ha(async () => { await haService("media_player", "turn_on", DEVICES.tv.player); await d.runScene("film"); }, "Filmavond") },
  ];
}

function Row({ a, pinned, onPin, onEdit }) {
  return (
    <div className="row" style={{ gap: 12 }}>
      <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}><Icon d={a.icon} size={19} /></span>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{a.t}</span>
        <span className="mute" style={{ fontSize: 12 }}>{a.s}</span>
        {onEdit && <button className="act-link" style={{ alignSelf: "flex-start", fontSize: 12, marginTop: 2 }} onClick={onEdit}>Wijzig</button>}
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
  const { pins, knoppen } = useKnoppen();
  const all = actions(d, ctx, knoppen);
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

const KLEUREN = ["#5E9BFF", "#FFB23F", "#3DD68C", "#A98CFF", "#E5484D", "#FF8A5C"];

function Editor({ d, k, onNu, onCancel, onSave, onDelete }) {
  const [label, setLabel] = useState(k.label);
  const [color, setColor] = useState(k.color);
  const [steps, setSteps] = useState(k.steps);
  const [nu, setNu] = useState(onNu);
  const flip = (st) => setSteps(steps.includes(st) ? steps.filter((x) => x !== st) : [...steps, st].slice(0, 8));
  const ok = label.trim() && steps.length;
  return (
    <div className="kn-ed">
      <input className="kn-in" value={label} maxLength={24} placeholder="Naam, bijv. Bedtijd" onChange={(e) => setLabel(e.target.value)} aria-label="Naam van de knop" />
      <div style={{ display: "flex", gap: 8 }} role="radiogroup" aria-label="Kleur">
        {KLEUREN.map((c) => <button key={c} className={`kn-kl${c === color ? " on" : ""}`} style={{ background: c }} aria-pressed={c === color} aria-label={`Kleur ${c}`} onClick={() => setColor(c)} />)}
      </div>
      {stepList(d).map(([g, list]) => (
        <div key={g} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="mute" style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".04em" }}>{g}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {list.map(([st, l]) => {
              const i = steps.indexOf(st);
              return <button key={st} className={`kn-st${i >= 0 ? " on" : ""}`} aria-pressed={i >= 0} onClick={() => flip(st)}>{i >= 0 && <b>{i + 1}</b>}{l}</button>;
            })}
          </div>
        </div>
      ))}
      <div className="row" style={{ gap: 12, padding: "4px 0" }}>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>Op het Nu-scherm<br /><span className="mute" style={{ fontSize: 12, fontWeight: 400 }}>Max. {MAX_PIN}; de oudste gaat eraf</span></span>
        <button className="switch sm" aria-label="Op het Nu-scherm" aria-pressed={nu} onClick={() => setNu(!nu)}><span /></button>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="pill on" style={{ flex: 1, height: 42, opacity: ok ? 1 : 0.5 }} disabled={!ok} onClick={() => onSave({ id: k.id, label: label.trim(), color, steps }, nu)}>Bewaar</button>
        <button className="pill" style={{ height: 42 }} onClick={onCancel}>Annuleer</button>
        {onDelete && <button className="pill" style={{ height: 42, color: "var(--bad)" }} onClick={onDelete}>Verwijder</button>}
      </div>
    </div>
  );
}

export default function Acties({ d, go }) {
  const ctx = usePlanCtx(d);
  const kn = useKnoppen();
  const { pins, togglePin } = kn;
  const [edit, setEdit] = useState(null);
  const all = actions(d, ctx, kn.knoppen);
  const by = (g) => all.filter((a) => a.group === g);
  const scenes = [...SCENES, ...(d.customScenes || []).map((s) => ({ id: s.id, label: s.label, dot: "var(--sunf)" }))];

  return (
    <>
      <span className="mute" style={{ fontSize: 13, lineHeight: 1.45, padding: "0 4px" }}>
        Alle knoppen bij elkaar. Met ★ zet je er maximaal {MAX_PIN} vast bovenaan Nu. Instellen (tijden, limieten, adres) blijft in Instellingen.
      </span>

      <Groep title="Eigen knoppen" link={edit ? null : { t: "+ Nieuwe knop", go: () => setEdit({ id: `k${Date.now()}`, label: "", color: KLEUREN[0], steps: [], nieuw: true }) }}>
        {edit && <Editor d={d} k={edit} onNu={pins.includes(edit.id) || (edit.nieuw && pins.length < MAX_PIN)} onCancel={() => setEdit(null)} onSave={(k, nu) => { kn.saveKnop(k, nu); setEdit(null); }} onDelete={edit.nieuw ? null : () => { kn.deleteKnop(edit.id); setEdit(null); }} />}
        {!edit && by("eigen").map((a) => <Row key={a.id} a={a} pinned={pins.includes(a.id)} onPin={() => togglePin(a.id)} onEdit={() => setEdit(a.knop)} />)}
        {!edit && !kn.knoppen.length && <span className="mute" style={{ display: "block", fontSize: 12, lineHeight: 1.45, padding: "6px 0 8px" }}>Maak je eigen knop, bijv. "Bedtijd": scène Nacht + tv uit + laden goedkoopst. Met ★ zet je hem op Nu.</span>}
      </Groep>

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
