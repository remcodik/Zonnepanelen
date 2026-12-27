// Knoppen: elke tab (Dag, Licht, Auto, Huis, Acties) heeft bovenaan een rij knoppen met "Wijzig ›".
// Beheren gebeurt op één plek: Acties > Knoppen indelen (#acties/indelen-<scherm>).
// Acties = alle knoppen van het huis, gegroepeerd, met de grote blokken ingeklapt eronder.
import { useEffect, useState } from "react";
import { Icon, P } from "../icons.jsx";
import { haService } from "../api.js";
import { DEVICES } from "../../../api/_lib/thuis-config.js";
import Vaatwasser from "./Vaatwasser.jsx";
import { useKnoppen, SCHERMEN, MAX, ZICHTBAAR } from "../knoppen.js";
import Uitklap from "./Uitklap.jsx";
import { useBeurten, beurtKnop, APPARATEN } from "../beurten.js";
import { useRoomba, roombaWeek, roombaGestart, ROOMBA_MAX } from "../roomba.js";

// Stappen die je in een eigen knop kunt zetten. Zelfde lijst als de server toestaat (STEP_RE).
export function stepList(d) {
  const sc = (d.scenes || []).filter((x) => !x.verborgen);
  return [
    ["Lampen", [...sc.map((x) => [`scene:${x.id}`, `Scène ${x.label}`]), ["lampen-uit", "Alle lampen uit"]]],
    ["Auto", [["laden-direct", "Laden: Nu vol"], ["laden-zon", "Laden: Zon"], ["laden-goedkoop", "Laden: Goedkoopst"], ["verwarm-aan", "Voorverwarmen aan"], ["verwarm-uit", "Voorverwarmen uit"], ...TEMPS.map((t) => [`temp-${t}`, `Auto op ${t}°`]), ["limiet-80", "Laadlimiet 80%"], ["limiet-100", "Laadlimiet 100%"]]],
    ["Apparaten", [["tv-aan", "Tv aan"], ["tv-uit", "Tv uit"], ["roomba-start", "Roomba start"], ["roomba-dock", "Roomba naar dock"], ["roomba-pauze", "Roomba pauze"], ["tv-stil", "Tv geluid uit"]]],
  ];
}
const TEMPS = [18, 20, 22, 24];
const stepLabel = (d, st) => stepList(d).flatMap(([, l]) => l).find(([k]) => k === st)?.[1] || st;

async function runSteps(d, ctx, steps, label) {
  const live = d.live;
  const ha = (domain, svc, ent) => (live ? haService(domain, svc, ent) : null);
  let gemist = false; // Nu vol heeft dan zelf al gemeld waarom
  let tvFout = null; // tv niet te wekken: de andere stappen gaan door
  try {
    for (const st of steps) {
      if (st.startsWith("scene:")) await d.runScene(st.slice(6));
      else if (st === "lampen-uit") await d.allOff();
      else if (st === "laden-direct") { if (!(await ctx.nuVol.zet(true))) gemist = true; }
      else if (st.startsWith("laden-")) ctx.setMode(st.slice(6));
      else if (st === "verwarm-aan" && !d.car.climate) await d.carAction("climate");
      else if (st === "verwarm-uit" && d.car.climate) await d.carAction("climate");
      else if (st.startsWith("limiet-")) await d.carAction("limit", Number(st.slice(7)));
      else if (st.startsWith("temp-")) await d.carAction("temp", Number(st.slice(5)));
      else if (st === "tv-aan") await ha("media_player", "turn_on", DEVICES.tv.player)?.catch((e) => { tvFout = e; });
      else if (st === "tv-uit") await ha("media_player", "turn_off", DEVICES.tv.player);
      else if (st === "roomba-start") { if (roombaWeek().mag) { await ha("vacuum", "start", DEVICES.roomba.vacuum); roombaGestart(); } }
      else if (st === "roomba-pauze") await ha("vacuum", "pause", DEVICES.roomba.vacuum);
      else if (st === "tv-stil") { if (live) await haService("media_player", "volume_mute", DEVICES.tv.player, { is_volume_muted: true }); }
      else if (st === "roomba-dock") await ha("vacuum", "return_to_base", DEVICES.roomba.vacuum);
    }
    if (tvFout) d.say(tvFout.message);
    else if (!gemist) d.say(live ? `${label}: klaar` : `Voorbeeld: ${label}`);
    if (live) setTimeout(d.reload, 1500);
  } catch (e) {
    d.say(e.message);
  }
}

// Kamers uit de iRobot-kaart (i5+). Echte kamer-id's halen we op de Pi op; tot dan voorbeeld.
const KAMERS = ["Woonkamer", "Keuken", "Eethoek", "Hal en gang"];

// Alle eenknops-acties. on(d, ctx) = staat aan; run(d, ctx) = uitvoeren.
// Alle knoppen die je op een scherm kunt zetten, met eigen namen toegepast. Scènes zijn knoppen "scene:<id>".
export function actions(d, ctx, knoppen = [], namen = {}) {
  const scenes = (d.scenes || []).filter((x) => !x.verborgen).map((x) => ({
    id: `scene:${x.id}`, k: x.label, group: "licht", dot: x.dot, c: x.dot, t: `Scène ${x.label}`, s: x.vast ? "Lampscène" : "Eigen lampscène", run: () => d.runScene(x.id),
  }));
  return [...basisActies(d, ctx, knoppen), ...scenes].map((a) => (namen[a.id] && !a.knop ? { ...a, k: namen[a.id], t: namen[a.id], standaard: a.t } : a));
}
export const ADVIES = ["laden-zon", "laden-goedkoop"];
function basisActies(d, ctx, knoppen) {
  const live = d.live;
  const ha = async (fn, ok) => {
    if (!live) return d.say(`Voorbeeld: ${ok}`);
    try { await fn(); d.say(ok); setTimeout(d.reload, 1500); } catch (e) { d.say(e.message); }
  };
  return [
    { id: "laden-nu", k: "Nu vol", group: "auto", icon: P.nu, c: "var(--car)", t: "Nu vol laden", s: ctx.nuVol.aan ? (d.car.charging ? "Laadt nu, tik om te stoppen" : "Start doorgegeven") : "Start het laden meteen", on: ctx.nuVol.aan, run: () => ctx.nuVol.zet(!ctx.nuVol.aan) },
    { id: "voorverwarmen", k: "Verwarm auto", group: "auto", icon: P.heat, c: "#E5484D", t: d.car.climate ? "Stop verwarmen" : "Voorverwarmen", s: d.car.climate ? "Auto warmt op" : "Škoda op temperatuur", on: d.car.climate, run: () => d.carAction("climate") },
    { id: "limiet-80", k: "Limiet 80%", group: "auto", icon: P.laden, c: "var(--car)", t: "Laadlimiet 80%", s: d.car.target === 80 ? "Staat op 80%" : `Nu ${d.car.target ?? "?"}%, zet op 80%`, on: d.car.target === 80, run: () => d.carAction("limit", 80) },
    { id: "limiet-100", k: "Limiet 100%", group: "auto", icon: P.laden, c: "var(--car)", t: "Laadlimiet 100%", s: d.car.target === 100 ? "Staat op 100%" : "Voor een lange rit", on: d.car.target === 100, run: () => d.carAction("limit", 100) },
    { id: "temperatuur", k: `Auto ${d.car.temp ?? 20}°`, group: "auto", icon: P.heat, c: "#E5484D", t: `Temperatuur ${d.car.temp ?? 20}°`, s: "Tik voor 18, 20, 22 of 24 graden", run: () => { const i = TEMPS.indexOf(d.car.temp); return d.carAction("temp", TEMPS[(i + 1) % TEMPS.length]); } },
    { id: "laden-zon", k: "Op zon", group: "auto", icon: P.zon, c: "var(--sunf)", t: "Laadadvies: op zon", s: "Alleen het advies: eerst eigen zon, rest in goedkope uren", on: ctx.mode === "zon", run: () => { ctx.setMode("zon"); d.say("Laadadvies: op zon. De auto laadt niet anders."); } },
    { id: "laden-goedkoop", k: "Goedkoopst", group: "auto", icon: P.euro, c: "#A98CFF", t: "Laadadvies: goedkoopst", s: "Alleen het advies: de goedkoopste uren", on: ctx.mode === "goedkoop", run: () => { ctx.setMode("goedkoop"); d.say("Laadadvies: goedkoopste uren. De auto laadt niet anders."); } },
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
    { id: "tv", k: d.devices.tv === "on" ? "Tv uit" : "Tv aan", group: "huis", icon: P.tv, c: "#9B7BFF", t: d.devices.tv === "on" ? "Tv uitzetten" : "Tv aanzetten", s: d.devices.tv === "on" ? "Samsung-tv staat aan" : "Samsung-tv staat uit", on: d.devices.tv === "on", run: () => ha(() => haService("media_player", d.devices.tv === "on" ? "turn_off" : "turn_on", DEVICES.tv.player), d.devices.tv === "on" ? "Tv gaat uit" : "Tv gaat aan") },
    { id: "tv-zachter", k: "Tv zachter", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Tv zachter", s: "Volume een stap omlaag", run: () => ha(() => haService("media_player", "volume_down", DEVICES.tv.player), "Tv zachter") },
    { id: "tv-harder", k: "Tv harder", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Tv harder", s: "Volume een stap omhoog", run: () => ha(() => haService("media_player", "volume_up", DEVICES.tv.player), "Tv harder") },
    { id: "tv-stil", k: "Tv stil", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Tv geluid uit", s: "Geluid uit (tik op Tv harder of zachter om terug te gaan)", run: () => ha(() => haService("media_player", "volume_mute", DEVICES.tv.player, { is_volume_muted: true }), "Tv stil") },
    { id: "roomba-dock", k: "Roomba dock", group: "huis", icon: P.roomba, c: "var(--good)", t: "Roomba naar dock", s: d.devices.roomba === "docked" ? "Staat al in het dock" : "Stopt en rijdt terug", run: () => ha(() => haService("vacuum", "return_to_base", DEVICES.roomba.vacuum), "Roomba gaat naar dock") },
    { id: "roomba-pauze", k: "Roomba pauze", group: "huis", icon: P.roomba, c: "var(--good)", t: "Roomba pauze", s: "Even stil, bijvoorbeeld bij bellen", run: () => ha(() => haService("vacuum", "pause", DEVICES.roomba.vacuum), "Roomba staat stil") },
    ...Object.keys(APPARATEN).map((app) => ({ id: `beurt-${app}`, group: "huis", icon: P[app], c: APPARATEN[app].kleur, ...beurtKnop(app, d.say) })),
    { id: "film", k: "Film", group: "huis", icon: P.tv, c: "#9B7BFF", t: "Filmavond", s: "Tv aan · lampen op Film", run: () => ha(async () => { const tv = haService("media_player", "turn_on", DEVICES.tv.player).catch((e) => e); await d.runScene("film"); const fout = await tv; if (fout instanceof Error) throw fout; }, "Filmavond") },
  ];
}

const GROEPEN = [["auto", "Auto"], ["huis", "Huis"], ["licht", "Lampscènes"], ["eigen", "Eigen knoppen"]];
const NAAM = Object.fromEntries(SCHERMEN.map(([t, l]) => [t, l]));

// Eén knop als tegel. Scènes tonen hun kleurbolletje.
export function Tegel({ a }) {
  return (
    <button className={`act-tile${a.on ? " on" : ""}`} onClick={a.run} style={{ "--ac": a.c }} aria-pressed={a.on ? true : undefined}>
      <span className="act-ic">{a.dot ? <i className="sc-dot groot" style={{ background: a.dot, boxShadow: `0 0 10px ${a.dot}` }} /> : <Icon d={a.icon} size={18} />}</span>
      <span>{a.k || a.t}</span>
    </button>
  );
}

const useAlles = (d, ctx) => {
  const kn = useKnoppen(d.scenes);
  useBeurten();
  return { kn, all: actions(d, ctx, kn.knoppen, kn.namen) };
};
const opScherm = (kn, all, t) => kn.schermen[t].map((id) => all.find((a) => a.id === id)).filter(Boolean);

// Knoppenrij bovenaan een tab: kop "Knoppen", rechts "Wijzig ›", daaronder 4 tegels.
// Heeft het scherm meer knoppen, dan klapt "Meer knoppen" de rest uit (zelfde tegels).
export function KnopRij({ d, ctx, go, scherm, titel = "Knoppen" }) {
  useRoomba(d.live);
  const { kn, all } = useAlles(d, ctx);
  const [open, setOpen] = useState(false);
  const list = opScherm(kn, all, scherm);
  const extra = list.slice(ZICHTBAAR);
  const zicht = open ? list : list.slice(0, ZICHTBAAR);
  return (
    <section className="kr" aria-label={`${titel} op ${NAAM[scherm]}`}>
      <div className="hz-sh"><h2>{titel}</h2><button className="act-link" onClick={() => go("acties", `indelen-${scherm}`)}>Wijzig ›</button></div>
      <div className="act-grid">
        {zicht.map((a) => <Tegel key={a.id} a={a} />)}
        {!list.length && <button className="act-tile more" onClick={() => go("acties", `indelen-${scherm}`)}><span className="act-ic">+</span><span>Knop kiezen</span></button>}
      </div>
      {extra.length > 0 && <button className="kr-meer" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Minder knoppen ▴" : `Meer knoppen (${extra.length}) ▾`}</button>}
      {zicht.some((a) => ADVIES.includes(a.id)) && <p className="mute kr-noot">Op zon en Goedkoopst veranderen alleen het laadadvies. De auto laadt daardoor niet anders.</p>}
    </section>
  );
}

// Strook op Dag: zelfde knoppen en vorm. Dag scrolt niet, dus de vijfde tegel is "Meer" (klapt de rest
// over het scherm uit) of, zonder extra knoppen, "Wijzig".
export function VasteActies({ d, go, ctx }) {
  useRoomba(d.live);
  const { kn, all } = useAlles(d, ctx);
  const [open, setOpen] = useState(false);
  const list = opScherm(kn, all, "dag");
  const extra = list.slice(ZICHTBAAR);
  return (
    <div className="dag-knoppen">
      {open && (
        <div className="dag-meer" role="dialog" aria-label="Meer knoppen">
          <div className="hz-sh"><h2>Meer knoppen</h2><button className="act-link" onClick={() => go("acties", "indelen-dag")}>Wijzig ›</button></div>
          <div className="act-grid">{extra.map((a) => <Tegel key={a.id} a={{ ...a, run: () => { setOpen(false); a.run(); } }} />)}</div>
        </div>
      )}
      <div className="act-strip" role="group" aria-label="Knoppen op Dag">
        {list.slice(0, ZICHTBAAR).map((a) => <Tegel key={a.id} a={a} />)}
        {extra.length ? (
          <button className="act-tile more" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="act-ic">{open ? "✕" : `+${extra.length}`}</span>
            <span>{open ? "Sluit" : "Meer"}</span>
          </button>
        ) : (
          <button className="act-tile more" onClick={() => go("acties", "indelen-dag")}>
            <span className="act-ic"><Icon d={P.acties} size={18} /></span>
            <span>Wijzig</span>
          </button>
        )}
      </div>
    </div>
  );
}

const KLEUREN = ["#5E9BFF", "#FFB23F", "#3DD68C", "#A98CFF", "#E5484D", "#FF8A5C"];

function Editor({ d, k, onCancel, onSave, onDelete }) {
  const [label, setLabel] = useState(k.label);
  const [color, setColor] = useState(k.color);
  const [steps, setSteps] = useState(k.steps);
  const [zeker, setZeker] = useState(false);
  const flip = (st) => setSteps(steps.includes(st) ? steps.filter((x) => x !== st) : [...steps, st].slice(0, 8));
  const ok = label.trim() && steps.length;
  return (
    <div className="kn-ed">
      <b style={{ fontSize: 16 }}>{k.nieuw ? "Nieuwe eigen knop" : `Knop ${k.label} wijzigen`}</b>
      <input className="kn-in" value={label} maxLength={24} placeholder="Naam, bijv. Bedtijd" onChange={(e) => setLabel(e.target.value)} aria-label="Naam van de knop" />
      <div style={{ display: "flex", gap: 8 }} role="radiogroup" aria-label="Kleur">
        {KLEUREN.map((c) => <button key={c} className={`kn-kl${c === color ? " on" : ""}`} style={{ background: c }} aria-pressed={c === color} aria-label={`Kleur ${c}`} onClick={() => setColor(c)} />)}
      </div>
      <span className="mute" style={{ fontSize: 13 }}>Wat doet de knop? Tik de stappen aan in de volgorde die je wilt.</span>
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
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="pill on" style={{ flex: 1, height: 42, opacity: ok ? 1 : 0.5 }} disabled={!ok} onClick={() => onSave({ id: k.id, label: label.trim(), color, steps })}>Bewaar</button>
        <button className="pill" style={{ height: 42 }} onClick={onCancel}>Annuleer</button>
        {onDelete && !zeker && <button className="pill" style={{ height: 42, color: "var(--bad)" }} onClick={() => setZeker(true)}>Verwijder</button>}
      </div>
      {onDelete && zeker && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14 }}>{k.label} echt weg, van alle schermen?</span>
          <button className="pill" style={{ color: "var(--bad)" }} onClick={onDelete}>Ja, verwijder</button>
          <button className="pill" onClick={() => setZeker(false)}>Nee</button>
        </div>
      )}
    </div>
  );
}

// Eén plek om alle knoppen te beheren: kies een scherm, zet knoppen erop (+), haal weg (✕), verschuif (↑↓).
export function Indelen({ d, ctx, go, scherm: s0 }) {
  useRoomba(d.live);
  const { kn, all } = useAlles(d, ctx);
  const [scherm, setScherm] = useState(SCHERMEN.some(([t]) => t === s0) ? s0 : "dag");
  const [edit, setEdit] = useState(null);
  const [naam, setNaam] = useState(null);
  const op = opScherm(kn, all, scherm);
  const vol = kn.vol(scherm);
  const kies = (t) => { setScherm(t); setEdit(null); setNaam(null); history.replaceState(null, "", `#acties/indelen-${t}`); };
  const nieuw = () => setEdit({ id: `k${Date.now()}`, label: "", color: KLEUREN[0], steps: [], nieuw: true });

  if (edit)
    return <Editor d={d} k={edit} onCancel={() => setEdit(null)} onSave={(k) => { kn.saveKnop(k, scherm); setEdit(null); }} onDelete={edit.nieuw ? null : () => { kn.deleteKnop(edit.id); setEdit(null); }} />;

  const regel = (a, i) => (
    <div key={a.id}>
    {i === 0 && <div className="ind-deel"><b>Altijd in beeld</b><span>eerste {ZICHTBAAR}</span></div>}
    {i === ZICHTBAAR && <div className="ind-deel"><b>Achter "Meer knoppen"</b><span>klapt uit</span></div>}
    <div className={`ind-rij${i >= ZICHTBAAR ? " in" : ""}`}>
      <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}>{a.dot ? <i className="sc-dot groot" style={{ background: a.dot }} /> : <Icon d={a.icon} size={18} />}</span>
      {naam === a.id ? (
        <input className="kn-in kn-naam" autoFocus defaultValue={kn.namen[a.id] || ""} placeholder={a.standaard || a.t} maxLength={24} aria-label={`Naam van ${a.standaard || a.t}`}
          onBlur={(e) => { kn.setNaam(a.id, e.target.value); setNaam(null); }} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      ) : (
        <button className="ind-naam" onClick={() => (a.knop ? setEdit(a.knop) : a.dot ? go("lampen", "scenes") : setNaam(a.id))} aria-label={`${a.k || a.t} wijzigen`}>
          <b>{a.k || a.t}</b><small>{a.knop ? "Eigen knop · tik om te wijzigen" : a.dot ? "Scène · tik om de lampen te wijzigen" : a.standaard ? `Was: ${a.standaard} · tik om te wijzigen` : "Tik om de naam te wijzigen"}</small>
        </button>
      )}
      <span className="ind-knop">
        <button aria-label="Omhoog" disabled={i === 0} onClick={() => kn.schuif(scherm, a.id, -1)}>↑</button>
        <button aria-label="Omlaag" disabled={i === op.length - 1} onClick={() => kn.schuif(scherm, a.id, 1)}>↓</button>
        <button aria-label={`Haal ${a.k || a.t} weg van ${NAAM[scherm]}`} onClick={() => kn.haalWeg(scherm, a.id)}>✕</button>
      </span>
    </div>
    {op.length > ZICHTBAAR && <button className="ind-wissel" onClick={() => kn.zichtbaar(scherm, a.id, i >= ZICHTBAAR)}>{i >= ZICHTBAAR ? "▲ Altijd in beeld" : "▼ Naar Meer"}</button>}
    </div>
  );
  return (
    <>
      <p className="mute" style={{ fontSize: 13, lineHeight: 1.45, margin: "0 4px" }}>Hier beheer je alle knoppen. Kies een scherm: bovenaan staat wat erop staat, daaronder wat je kunt toevoegen. De eerste {ZICHTBAAR} staan altijd in beeld, de rest klapt uit met "Meer knoppen".</p>
      <div className="seg hz-seg ind-seg" role="radiogroup" aria-label="Scherm">
        {SCHERMEN.map(([t, l]) => <button key={t} aria-pressed={t === scherm} onClick={() => kies(t)}>{l}<small>{kn.schermen[t].length}/{MAX[t]}</small></button>)}
      </div>
      <section className="hz-sec" style={{ borderTop: 0, marginTop: 0 }}>
        <div className="hz-sh"><h2>Op {NAAM[scherm]}</h2><span className="mute" style={{ fontSize: 13 }}>{vol ? `Vol (max. ${MAX[scherm]})` : `Nog ${MAX[scherm] - op.length} vrij`}</span></div>
        {op.map(regel)}
        {!op.length && <p className="mute" style={{ fontSize: 14 }}>Nog geen knoppen. Voeg er hieronder een toe.</p>}
      </section>
      {GROEPEN.map(([g, gl]) => {
        const rest = all.filter((a) => a.group === g && !kn.schermen[scherm].includes(a.id));
        if (!rest.length && g !== "eigen") return null;
        return (
          <section key={g} className="hz-sec">
            <div className="hz-sh"><h2>{gl}</h2>{g === "eigen" && <button className="act-link" onClick={nieuw}>+ Eigen knop ›</button>}</div>
            {rest.map((a) => (
              <div key={a.id} className="ind-rij uit">
                <span className="act-ic" style={{ color: a.c, background: `color-mix(in srgb,${a.c} 15%,transparent)` }}>{a.dot ? <i className="sc-dot groot" style={{ background: a.dot }} /> : <Icon d={a.icon} size={18} />}</span>
                <button className="ind-naam" onClick={() => (a.knop ? setEdit(a.knop) : null)} disabled={!a.knop}><b>{a.k || a.t}</b><small>{a.s}</small></button>
                <span className="ind-knop"><button aria-label={`Zet ${a.k || a.t} op ${NAAM[scherm]}`} disabled={vol} onClick={() => kn.voegToe(scherm, a.id)}>+</button></span>
              </div>
            ))}
            {g === "eigen" && !kn.knoppen.length && <p className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>Maak je eigen knop, bijv. "Bedtijd": scène Nacht + tv uit + laden goedkoopst.</p>}
          </section>
        );
      })}
      {vol && <p className="note">{NAAM[scherm]} is vol. Haal eerst een knop weg (✕) om een andere toe te voegen.</p>}
      <p className="mute" style={{ fontSize: 12, lineHeight: 1.45, margin: "8px 4px" }}>Scènes zelf (lampen, kleur, volgorde, verbergen) wijzig je bij Licht &gt; Scènes, want daar zie je de lampen.</p>
    </>
  );
}

// Acties-tab: zelfde opbouw als de andere tabs. Knoppen bovenaan, dan alle knoppen per groep, onderaan ingeklapt de grote blokken.
export default function Acties({ d, go, ctx, sub }) {
  useRoomba(d.live);
  const { kn, all } = useAlles(d, ctx);
  useEffect(() => { if (sub && sub !== "zon") document.getElementById(`ak-${sub}`)?.scrollIntoView({ behavior: "smooth" }); }, [sub]);
  if (sub?.startsWith("indelen")) return <Indelen d={d} ctx={ctx} go={go} scherm={sub.split("-")[1]} />;
  return (
    <>
      <KnopRij d={d} ctx={ctx} go={go} scherm="acties" />
      {GROEPEN.map(([g, gl]) => {
        const list = all.filter((a) => a.group === g);
        if (!list.length && g !== "eigen") return null;
        return (
          <section key={g} className="hz-sec" id={`ak-${g}`}>
            <div className="hz-sh"><h2>{gl}</h2>{g === "licht" ? <button className="act-link" onClick={() => go("lampen", "scenes")}>Scènes ›</button> : g === "eigen" ? <button className="act-link" onClick={() => go("acties", "indelen-acties")}>+ Eigen knop ›</button> : null}</div>
            <div className="act-grid">{list.map((a) => <Tegel key={a.id} a={a} />)}</div>
            {g === "eigen" && !kn.knoppen.length && <p className="mute" style={{ fontSize: 13 }}>Nog geen eigen knoppen.</p>}
            {g === "auto" && <p className="mute kr-noot">Op zon en Goedkoopst veranderen alleen het laadadvies.</p>}
          </section>
        );
      })}
      <Uitklap titel="Roomba per kamer" sub="Voorbeeld tot de Pi" id="ak-roomba" open={sub === "roomba"}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, padding: "4px 0 6px" }}>
          {KAMERS.map((k) => <button key={k} className="pill" style={{ fontSize: 13 }} onClick={() => d.say(`${k}: kamerknoppen werken zodra de kamers uit de Roomba zijn opgehaald`)}>{k}</button>)}
        </div>
        <span className="mute" style={{ fontSize: 12, lineHeight: 1.45 }}>De kamers komen uit de kaart van je i5+, die halen we via Home Assistant op.</span>
      </Uitklap>
      <Uitklap titel="Vaatwasser" sub="Nu, op zon of goedkoopst starten" id="ak-vaat" open={sub === "vaat"}>
        <Vaatwasser d={d} />
      </Uitklap>
      <Uitklap titel="Op je iPhone" sub="Widgets en Opdrachten" id="ak-iphone">
        <div className="act-ios">
          <div><b>Kijken</b><span>Widgets op je beginscherm (Scriptable): zon, vertrek, afval, laden. Tik = deze app.</span></div>
          <div><b>Knoppen</b><span>Opdrachten-widget met 4 acties, bijv. Nu vol · Zon · Voorverwarmen · Ik ga weg. Werkt zonder de app te openen.</span></div>
          <div><b>Eén favoriet</b><span>Actieknop of Siri: "Ik ga weg".</span></div>
        </div>
      </Uitklap>
    </>
  );
}
