// Acties: alle knoppen van het huis op één plek. Elders in de app staan alleen de knoppen die
// bij dat scherm horen (laadmodus bij Laden, scènes bij Lampen) en een link hierheen.
// Op Nu staan maximaal 4 vastgezette acties (ster aan/uit hier). Eigen knoppen = reeks vaste stappen.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { haService } from "../api.js";
import { DEVICES } from "../../../api/_lib/thuis-config.js";
import Vaatwasser from "./Vaatwasser.jsx";
import { useKnoppen, MAX_PIN, TABS, MAX_TAB } from "../knoppen.js";
import { useRoomba, roombaWeek, roombaGestart, ROOMBA_MAX } from "../roomba.js";

// Stappen die je in een eigen knop kunt zetten. Zelfde lijst als de server toestaat (STEP_RE).
export function stepList(d) {
  const sc = (d.scenes || []).filter((x) => !x.verborgen);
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
  let gemist = false; // Nu vol heeft dan zelf al gemeld waarom
  try {
    for (const st of steps) {
      if (st.startsWith("scene:")) await d.runScene(st.slice(6));
      else if (st === "lampen-uit") await d.allOff();
      else if (st === "laden-direct") { if (!(await ctx.nuVol.zet(true))) gemist = true; }
      else if (st.startsWith("laden-")) ctx.setMode(st.slice(6));
      else if (st === "verwarm-aan" && !d.car.climate) await d.carAction("climate");
      else if (st === "verwarm-uit" && d.car.climate) await d.carAction("climate");
      else if (st === "tv-aan") await ha("media_player", "turn_on", DEVICES.tv.player);
      else if (st === "tv-uit") await ha("media_player", "turn_off", DEVICES.tv.player);
      else if (st === "roomba-start") { if (roombaWeek().mag) { await ha("vacuum", "start", DEVICES.roomba.vacuum); roombaGestart(); } }
      else if (st === "roomba-dock") await ha("vacuum", "return_to_base", DEVICES.roomba.vacuum);
    }
    if (!gemist) d.say(live ? `${label}: klaar` : `Voorbeeld: ${label}`);
    if (live) setTimeout(d.reload, 1500);
  } catch (e) {
    d.say(e.message);
  }
}

// Kamers uit de iRobot-kaart (i5+). Echte kamer-id's halen we op de Pi op; tot dan voorbeeld.
const KAMERS = ["Woonkamer", "Keuken", "Eethoek", "Hal en gang"];

// Alle eenknops-acties. on(d, ctx) = staat aan; run(d, ctx) = uitvoeren.
export function actions(d, ctx, knoppen = [], namen = {}) {
  return basisActies(d, ctx, knoppen).map((a) => (namen[a.id] && !a.knop ? { ...a, k: namen[a.id], t: namen[a.id], standaard: a.t } : a));
}
function basisActies(d, ctx, knoppen) {
  const live = d.live;
  const ha = async (fn, ok) => {
    if (!live) return d.say(`Voorbeeld: ${ok}`);
    try { await fn(); d.say(ok); setTimeout(d.reload, 1500); } catch (e) { d.say(e.message); }
  };
  return [
    { id: "laden-nu", k: "Nu vol", group: "auto", icon: P.nu, c: "var(--car)", t: "Nu vol laden", s: ctx.nuVol.aan ? (d.car.charging ? "Laadt nu, tik om te stoppen" : "Start doorgegeven") : "Start het laden meteen", on: ctx.nuVol.aan, run: () => ctx.nuVol.zet(!ctx.nuVol.aan) },
    { id: "voorverwarmen", k: "Verwarm auto", group: "auto", icon: P.heat, c: "#E5484D", t: d.car.climate ? "Stop verwarmen" : "Voorverwarmen", s: d.car.climate ? "Auto warmt op" : "Škoda op temperatuur", on: d.car.climate, run: () => d.carAction("climate") },
    {
      id: "weg", k: "Ik ga weg", group: "huis", icon: P.weg, c: "var(--grid)", t: "Ik ga weg", s: `Lampen + tv uit · Roomba start (max. ${ROOMBA_MAX}× per week) · laden op zon`,
      run: () => {
        const r = roombaWeek();
        const zuigen = r.mag ? `Roomba zuigt (${r.n + 1} van ${r.max})` : r.today ? "Roomba was vandaag al" : `Roomba slaat over, al ${r.max}× deze week`;
        if (!live) { d.allOff(); if (r.mag) roombaGestart(); if (ctx.mode === "direct") ctx.setMode("zon"); }
        return ha(async () => {
        await d.allOff();
        await haService("media_player", "turn_off", DEVICES.tv.player).catch(() => {});
        if (r.mag) await haService("vacuum", "start", DEVICES.roomba.vacuum).then(roombaGestart).catch(() => {});
        if (ctx.mode === "direct") ctx.setMode("zon");
        }, `Tot straks: lampen en tv uit. ${zuigen}`);
      },
    },
    { id: "alles-uit", k: "Lampen uit", group: "huis", icon: P.lampen, c: "var(--sunf)", t: "Alle lampen uit", s: "Binnen en buiten", run: () => d.allOff() },
    { id: "roomba", k: "Roomba", group: "huis", icon: P.roomba, c: "var(--good)", t: d.devices.roomba === "cleaning" ? "Roomba naar dock" : "Roomba hele huis", s: "Zuigen of terug naar dock", run: () => ha(() => haService("vacuum", d.devices.roomba === "cleaning" ? "return_to_base" : "start", DEVICES.roomba.vacuum).then(() => d.devices.roomba !== "cleaning" && roombaGestart()), d.devices.roomba === "cleaning" ? "Roomba gaat naar dock" : "Roomba gestart") },
    ...knoppen.map((k) => ({ id: k.id, k: k.label, group: "eigen", icon: P.star, c: k.color, t: k.label, s: k.steps.map((x) => stepLabel(d, x)).join(" · ") || "Nog geen stappen", run: () => runSteps(d, ctx, k.steps, k.label), knop: k })),
    { id: "film", k: "Film", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Filmavond", s: "Tv aan · lampen op Film", run: () => ha(async () => { await haService("media_player", "turn_on", DEVICES.tv.player); await d.runScene("film"); }, "Filmavond") },
  ];
}

function PlaceSeg({ value, onChange, nu = true }) {
  const opts = nu ? [["nu", "Dag"], ["hier", "Toon"], ["meer", "Klap in"]] : [["hier", "Open"], ["meer", "Klap in"]];
  return (
    <div className="seg act-place" role="radiogroup" aria-label="Waar staat deze knop" style={{ gridTemplateColumns: `repeat(${opts.length},minmax(0,1fr))` }}>
      {opts.map(([k, l]) => <button key={k} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

// Waar staat een actie nog meer bovenaan: Licht, Auto, Huis (aan/uit per scherm).
function TabKeuze({ id, kn }) {
  return (
    <div className="kn-tabs" role="group" aria-label="Ook bovenaan op">
      <span className="mute">Ook bovenaan op</span>
      {TABS.map(([t, l]) => {
        const on = kn.tabs[t].includes(id);
        return <button key={t} className={`kn-st${on ? " on" : ""}`} aria-pressed={on} onClick={() => kn.setTab(t, id, !on)}>{l}</button>;
      })}
    </div>
  );
}

function Row({ a, edit, place, onPlace, onEdit, kn }) {
  if (edit)
    return (
      <div className="row kn-row" style={{ gap: 10, flexWrap: "wrap" }}>
        <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}><Icon d={a.icon} size={19} /></span>
        {a.knop ? (
          <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{a.t}<button className="act-link" style={{ display: "block", fontSize: 12, marginTop: 2 }} onClick={onEdit}>Wijzig knop</button></span>
        ) : (
          <input className="kn-in kn-naam" defaultValue={kn.namen[a.id] || ""} placeholder={a.standaard || a.t} maxLength={24} aria-label={`Naam van ${a.standaard || a.t}`} onBlur={(e) => kn.setNaam(a.id, e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        )}
        <PlaceSeg value={place} onChange={onPlace} />
        <TabKeuze id={a.id} kn={kn} />
      </div>
    );
  return (
    <div className="row" style={{ gap: 12 }}>
      <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}><Icon d={a.icon} size={19} /></span>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600 }}>{a.t}{place === "nu" && <span className="act-nu">op Dag</span>}</span>
        <span className="mute" style={{ fontSize: 12 }}>{a.s}</span>
        {onEdit && <button className="act-link" style={{ alignSelf: "flex-start", fontSize: 12, marginTop: 2 }} onClick={onEdit}>Wijzig</button>}
      </div>
      <button className={`pill${a.on ? " on" : ""}`} style={{ fontSize: 13, fontWeight: 600, padding: "0 14px", minWidth: 64 }} onClick={a.run}>{a.on ? "Aan" : "Start"}</button>
    </div>
  );
}

function Groep({ title, link, right, children, more, open, onToggle }) {
  return (
    <div className="card" style={{ padding: "6px 18px 10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "12px 0 4px" }}>
        <h2 className="h2">{title}</h2>
        {right || (link && <button className="act-link" onClick={link.go}>{link.t} ›</button>)}
      </div>
      {children}
      {more && (
        <button className="act-link" style={{ padding: "8px 0 4px" }} onClick={onToggle} aria-expanded={open}>{open ? "Minder ▴" : `${more} ▾`}</button>
      )}
    </div>
  );
}

// Strook op Nu: de vastgezette acties + "Alle".
export function VasteActies({ d, go, ctx }) {
  useRoomba(d.live);
  const { pins, knoppen, namen } = useKnoppen();
  const all = actions(d, ctx, knoppen, namen);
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

// Favoriete acties bovenaan Licht, Auto of Huis. Kiezen gaat via Acties > Indeling.
export function TabActies({ d, go, ctx, tab, voor = null, titel = "Snel", kies = null, compact = false }) {
  useRoomba(d.live);
  const { tabs, knoppen, namen } = useKnoppen();
  const all = actions(d, ctx, knoppen, namen);
  const list = (tabs[tab] || []).map((id) => all.find((a) => a.id === id)).filter(Boolean);
  if (!list.length && !voor) return null;
  return (
    <section className="hz-fav" aria-label={`${titel}: favorieten`}>
      <div className="hz-sh"><h2>{titel}</h2><button className="act-link" onClick={kies ? kies.go : () => go("acties", "indeling")}>{kies ? kies.t : "Kies"} ›</button></div>
      {compact ? (
        <div className="hz-favrij">
          {voor}
          {list.map((a) => (
            <button key={a.id} className="scene-chip" aria-pressed={!!a.on} onClick={a.run}>
              <Icon d={a.icon} size={16} style={{ color: a.c }} />{a.k || a.t}
            </button>
          ))}
        </div>
      ) : (
        <div className="act-grid">
          {voor}
          {list.map((a) => (
            <button key={a.id} className={`act-tile${a.on ? " on" : ""}`} onClick={a.run} style={{ "--ac": a.c }}>
              <span className="act-ic"><Icon d={a.icon} size={18} /></span>
              <span>{a.k || a.t}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

const KLEUREN = ["#5E9BFF", "#FFB23F", "#3DD68C", "#A98CFF", "#E5484D", "#FF8A5C"];

function Editor({ d, k, plek0, onCancel, onSave, onDelete }) {
  const [label, setLabel] = useState(k.label);
  const [color, setColor] = useState(k.color);
  const [steps, setSteps] = useState(k.steps);
  const [plek, setPlek] = useState(plek0);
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
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span className="mute" style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".04em" }}>Bovenaan op</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {[["dag", "Dag"], ...TABS].map(([t, l]) => <button key={t} className={`kn-st${plek[t] ? " on" : ""}`} aria-pressed={!!plek[t]} onClick={() => setPlek({ ...plek, [t]: !plek[t] })}>{l}</button>)}
        </div>
        <span className="mute" style={{ fontSize: 12 }}>Dag max. {MAX_PIN}, andere schermen max. {MAX_TAB}; de oudste gaat eraf.</span>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="pill on" style={{ flex: 1, height: 42, opacity: ok ? 1 : 0.5 }} disabled={!ok} onClick={() => onSave({ id: k.id, label: label.trim(), color, steps }, plek)}>Bewaar</button>
        <button className="pill" style={{ height: 42 }} onClick={onCancel}>Annuleer</button>
        {onDelete && <button className="pill" style={{ height: 42, color: "var(--bad)" }} onClick={onDelete}>Verwijder</button>}
      </div>
    </div>
  );
}

export default function Acties({ d, go, ctx, sub }) {
  useRoomba(d.live);
  const kn = useKnoppen();
  const { pins, placeOf, setPlace } = kn;
  const [edit, setEdit] = useState(null);
  const [indeling, setIndeling] = useState(sub === "indeling");
  const all = actions(d, ctx, kn.knoppen, kn.namen);
  const scenes = (d.scenes || []).filter((s) => !s.verborgen);

  const row = (a) => <Row key={a.id} a={a} kn={kn} edit={indeling} place={placeOf(a.id)} onPlace={(p) => setPlace(a.id, p)} onEdit={a.knop ? () => { setIndeling(false); setEdit(a.knop); } : null} />;
  // Blokken die als geheel naar "Meer" kunnen.
  const BLOK = {
    "g-laadmodus": { t: "Laadmodus", link: { t: "Planning", go: () => go("laden") }, body: (
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 0 6px" }}>
        <div className="seg" role="radiogroup" aria-label="Laadmodus" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {[["direct", "Nu vol"], ["zon", "Zon"], ["goedkoop", "Goedkoopst"]].map(([k, l]) => (
            <button key={k} aria-pressed={ctx.mode === k} onClick={() => (k === "direct" ? ctx.nuVol.zet(true) : ctx.setMode(k))}>{l}</button>
          ))}
        </div>
        <span className="mute" style={{ fontSize: 12 }}>{ctx.mode === "direct" ? "Start het laden meteen, tot de laadlimiet." : ctx.mode === "zon" ? "Advies: eerst eigen zon, rest in goedkope uren." : "Advies: alleen de goedkoopste uren."}</span>
      </div>
    ) },
    "g-scenes": { t: "Lampscènes", link: { t: "Beheer", go: () => go("lampen", "scenes") }, body: (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "8px 0 6px" }}>
        {scenes.map((s) => (
          <button key={s.id} className="pill" onClick={() => d.runScene(s.id)} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <span style={{ width: 10, height: 10, borderRadius: 5, background: s.dot }} />{s.label}
          </button>
        ))}
      </div>
    ) },
    "g-roomba": { t: "Roomba per kamer", body: (
      <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, padding: "8px 0 6px" }}>
          {KAMERS.map((k) => <button key={k} className="pill" style={{ fontSize: 13 }} onClick={() => d.say(`${k}: kamerknoppen werken zodra de Pi draait`)}>{k}</button>)}
        </div>
        <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>Voorbeeld. De kamers komen uit de kaart van je i5+, die halen we op de Pi op.</span>
      </>
    ) },
    "g-vaat": { t: "Vaatwasser", card: true, body: <Vaatwasser d={d} /> },
    "g-iphone": { t: "Op je iPhone", body: (
      <>
        <div className="act-ios">
          <div><b>Kijken</b><span>Widgets op je beginscherm (Scriptable): zon, vertrek, afval, laden. Tik = deze app.</span></div>
          <div><b>Knoppen</b><span>Opdrachten-widget met 4 acties, bijv. Nu vol · Zon · Voorverwarmen · Ik ga weg. Werkt zonder de app te openen.</span></div>
          <div><b>Eén favoriet</b><span>Actieknop of Siri: "Ik ga weg".</span></div>
        </div>
        <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>De Opdrachten-knoppen maken we zodra Home Assistant op de Pi draait: elke actie hier krijgt dan een eigen opdracht.</span>
      </>
    ) },
  };
  const [open, setOpen] = useState({});
  const flipOpen = (g) => setOpen((o) => ({ ...o, [g]: !o[g] }));
  // Blok op "Klap in": ingeklapt alleen de titel, uitklappen toont de inhoud (zoals de afvalkaart).
  const blok = (id) => {
    const b = BLOK[id];
    if (indeling) return <Groep key={id} title={b.t} right={<PlaceSeg nu={false} value={placeOf(id)} onChange={(p) => setPlace(id, p)} />} />;
    const dicht = placeOf(id) === "meer" && !open[id];
    if (b.card && !dicht && placeOf(id) !== "meer") return <div key={id}>{b.body}</div>;
    return (
      <Groep key={id} title={b.t} link={dicht ? null : b.link} more={placeOf(id) === "meer" ? "Tonen" : null} open={open[id]} onToggle={() => flipOpen(id)}>
        {!dicht && b.body}
      </Groep>
    );
  };
  // Sectie met rijen: ingeklapt alleen de knoppen op Nu/Toon; "Klap in"-knoppen na uitklappen.
  const sectie = (g, title, extra = {}) => {
    const list = all.filter((a) => a.group === g);
    const vast = list.filter((a) => placeOf(a.id) !== "meer");
    const dicht = list.filter((a) => placeOf(a.id) === "meer");
    if (!list.length && !extra.always) return null;
    // Ingeklapt: de gekozen knoppen als compacte tegels (4 per rij). Uitgeklapt: alles met uitleg.
    const uit = indeling || open[g];
    return (
      <Groep key={g} title={title} link={extra.link} more={!indeling && list.length ? (open[g] ? "Minder" : dicht.length ? `Alle ${list.length}` : "Details") : null} open={open[g]} onToggle={() => flipOpen(g)}>
        {extra.top}
        {uit ? list.map(row) : vast.length > 0 && (
          <div className="act-grid">
            {vast.map((a) => (
              <button key={a.id} className={`act-tile${a.on ? " on" : ""}`} onClick={a.run} style={{ "--ac": a.c }}>
                <span className="act-ic"><Icon d={a.icon} size={18} /></span>
                <span>{a.k || a.t}</span>
              </button>
            ))}
          </div>
        )}
        {extra.bottom}
      </Groep>
    );
  };
  const nieuw = () => setEdit({ id: `k${Date.now()}`, label: "", color: KLEUREN[0], steps: [], nieuw: true });

  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "0 4px" }}>
        <span className="mute" style={{ flex: 1, fontSize: 13, lineHeight: 1.45 }}>
          {indeling ? `Dag = ook op het Dag-scherm (max. ${MAX_PIN}). Toon = als tegel zichtbaar. Klap in = pas na uitklappen. Met "Ook bovenaan op" zet je een knop bovenaan Licht, Auto of Huis. Tik op een naam om hem te wijzigen.` : "Tik op een tegel om hem te starten. Met Indeling kies je namen, wat zichtbaar is en op welk scherm een knop bovenaan staat."}
        </span>
        <button className={`pill${indeling ? " on" : ""}`} style={{ fontSize: 13, fontWeight: 600, flex: "none" }} onClick={() => { setIndeling(!indeling); setEdit(null); }}>{indeling ? "Klaar" : "Indeling"}</button>
      </div>

      {edit ? (
        <Groep title="Eigen knoppen">
          <Editor d={d} k={edit} plek0={{ dag: pins.includes(edit.id) || (edit.nieuw && pins.length < MAX_PIN), ...Object.fromEntries(TABS.map(([t]) => [t, kn.tabs[t].includes(edit.id)])) }} onCancel={() => setEdit(null)} onSave={(k, plek) => { kn.saveKnop(k, plek); setEdit(null); }} onDelete={edit.nieuw ? null : () => { kn.deleteKnop(edit.id); setEdit(null); }} />
        </Groep>
      ) : sectie("eigen", "Eigen knoppen", { always: true, link: indeling ? null : { t: "+ Nieuwe knop", go: nieuw }, bottom: !kn.knoppen.length && <span className="mute" style={{ display: "block", fontSize: 12, lineHeight: 1.45, padding: "6px 0 8px" }}>Maak je eigen knop, bijv. "Bedtijd": scène Nacht + tv uit + laden goedkoopst.</span> })}
      {sectie("auto", "Auto")}
      {blok("g-laadmodus")}
      {sectie("huis", "Huis")}
      {["g-scenes", "g-roomba", "g-vaat", "g-iphone"].map(blok)}
    </>
  );
}
