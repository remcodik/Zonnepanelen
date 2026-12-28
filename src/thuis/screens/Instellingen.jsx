// Instellingen: één plek voor alles wat je één keer instelt en dan vergeet.
// Indeling per onderwerp (menu), met per onderwerp een eigen scherm:
//   tarieven · adres (woonplaats + thuisadres) · werk (werkweek + wekker) · koppelen (aansluiten).
// Wat je vaak verandert (laadmodus, vertrek per dag, scènes, verbruiksdoelen, slimme regels)
// blijft bij de functie zelf; het menu wijst daarheen.
// Opslag: /api/settings (Redis settings:v1). Home Assistant leest dezelfde tarieven.
// Opslaan kan alleen ingelogd.
import { useEffect, useState } from "react";
import { postJson } from "../api.js";
import { nlDate, euro, dayLabel } from "../format.js";
import { tariffFor } from "../../calc.js";
import { logout } from "../Login.jsx";
import WorkWeek from "./WorkWeek.jsx";
import Wekker from "./Wekker.jsx";
import Koppelen from "./Koppelen.jsx";
import Bronnen from "./Bronnen.jsx";
import { IphoneUitleg } from "./Acties.jsx";
import HerinneringenUitleg from "./Herinneringen.jsx";
import { SALDERING_END } from "../../../api/_lib/zonprijs.js";
import { HELPERS, TAKEN } from "../../../api/_lib/thuis-config.js";
import { useWerkweek } from "../werkweek.js";
import { LaadSetup } from "./Planner.jsx";
import Uitklap from "./Uitklap.jsx";
import { aansluiten, YAML } from "../regels.js";
import { overslaan } from "../seinen.js";

const FIELDS = [
  ["stroom", "Stroom", "€/kWh"],
  ["terug", "Terugleververgoeding", "€/kWh"],
  ["kost", "Terugleverkosten", "€/kWh"],
  ["laad", "Laden", "€/kWh vergoed"],
  ["gas", "Gas", "€/m³"],
];
const VAST = [
  ["vast", "Levering stroom", "€/maand"],
  ["net", "Netbeheer stroom", "€/maand"],
  ["gasVast", "Levering gas", "€/maand"],
  ["gasNet", "Netbeheer gas", "€/maand"],
  ["korting", "Vermindering energiebelasting", "€/jaar"],
];
const ALLES = [...FIELDS, ...VAST].map(([k]) => k);
const getal = (v) => (v === "" || v == null ? null : Number(String(v).replace(",", ".")));
const naarRij = (t) => ({ from: t.from, ...Object.fromEntries(ALLES.map((k) => [k, show(t[k])])) });

// Vaste kosten per maand, met de belastingkorting eraf. null als er niets is ingevuld.
function vastPerMaand(r) {
  if (VAST.every(([k]) => getal(r[k]) == null)) return null;
  return VAST.slice(0, 4).reduce((a, [k]) => a + (getal(r[k]) || 0), 0) - (getal(r.korting) || 0) / 12;
}

// Terugleververgoeding min terugleverkosten. null zolang een van de twee leeg of geen getal is.
function nettoTerug(r) {
  const terug = getal(r?.terug), kost = getal(r?.kost);
  return Number.isFinite(terug) && Number.isFinite(kost) ? terug - kost : null;
}

// Cijfers in het blok "Nu geldig": alle tarieven, met netto direct na de terugleverkosten.
function nuGeldig(r) {
  const netto = nettoTerug(r);
  return FIELDS.flatMap(([k, l]) => [[l, getal(r[k])], ...(k === "kost" && netto != null ? [["Teruglevering netto", netto]] : [])]);
}

// Wat een teruggeleverde kWh onder de streep oplevert. Tot 2027 geldt dat alleen voor wat je
// meer teruglevert dan je afneemt; de rest wordt gesaldeerd tegen het stroomtarief.
function NettoTerug({ r }) {
  const netto = nettoTerug(r), stroom = getal(r.stroom);
  if (netto == null) return null;
  return (
    <div className="note">
      Teruglevering netto: <b className="num">{euro(netto, 3)}</b> per kWh (vergoeding min kosten).
      {r.from < SALDERING_END && Number.isFinite(stroom) && <> Tot 2027 geldt dit alleen voor wat je meer teruglevert dan je afneemt. De rest saldeer je en is <b className="num">{euro(stroom - getal(r.kost), 3)}</b> waard.</>}
    </div>
  );
}

// Voorstel uit een link: #instellingen/tarieven/<base64url van [{from, stroom, ...}]>. Alleen getallen komen
// erdoor en er wordt niets opgeslagen tot je op Opslaan tikt. Velden die ontbreken komen uit de regel die dan gold.
function leesVoorstel() {
  try {
    const raw = location.hash.split("/")[2];
    if (!raw) return null;
    const list = JSON.parse(atob(raw.replace(/-/g, "+").replace(/_/g, "/")));
    const ok = list.slice(0, 5).filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.from))
      .map((t) => ({ from: t.from, ...Object.fromEntries(ALLES.filter((k) => Number.isFinite(t[k])).map((k) => [k, t[k]])) }));
    return ok.length ? ok : null;
  } catch { return null; }
}
function metVoorstel(tariffs, voorstel) {
  const by = new Map((tariffs || []).map((t) => [t.from, t]));
  for (const v of voorstel || []) by.set(v.from, { ...tariffFor([...by.values()].sort((a, b) => (a.from < b.from ? -1 : 1)), v.from), ...v });
  return [...by.values()].sort((a, b) => (a.from < b.from ? -1 : 1)).map(naarRij);
}

const show = (v) => (v == null ? "" : String(v).replace(".", ","));
const blank = () => naarRij({ from: nlDate() });

function Tarieven({ d, go }) {
  const s = d.settings || {};
  const [voorstel, setVoorstel] = useState(leesVoorstel);
  const [rows, setRows] = useState(() => (s.tariffs ? metVoorstel(s.tariffs, voorstel) : []));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  // Instellingen kwamen later binnen dan het scherm opende: alsnog invullen.
  useEffect(() => {
    if (!rows.length && s.tariffs?.length) setRows(metVoorstel(s.tariffs, voorstel));
  }, [s.tariffs, s.place]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = nlDate();
  const sorted = [...rows].map((r, i) => ({ ...r, i })).sort((a, b) => (a.from < b.from ? -1 : 1));
  const activeIdx = [...sorted].reverse().find((r) => r.from && r.from <= today)?.i;
  const set = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/settings", { place: s.place?.name || "", tariffs: rows });
      if (voorstel) { setVoorstel(null); history.replaceState(null, "", "#instellingen/tarieven"); }
      setMsg({ ok: true, t: "Opgeslagen. Home Assistant gebruikt dezelfde tarieven." });
      d.reload();
    } catch (e) {
      setMsg({ ok: false, t: e.message });
    } finally {
      setBusy(false);
    }
  };

  const opslaan = <Opslaan busy={busy || !d.settings} onSave={save} msg={msg} />;

  return (
    <>
      <Back go={go} />
      {msg?.ok && <div className="banner" style={{ color: "var(--good)", fontSize: 15 }}>{msg.t}</div>}
      {voorstel && rows.length > 0 && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h2 className="h2b">Nieuwe tarieven staan klaar</h2>
          <p className="note">Ze zijn ingevuld vanaf {voorstel.map((v) => dayLabel(v.from)).join(" en ")}, maar nog niet opgeslagen. Kloppen ze? Tik op Opslaan. Je laadvergoeding {voorstel.some((v) => v.laad != null) ? "staat er ook in" : "blijft gelijk"}.</p>
          {opslaan}
        </div>
      )}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="mute" style={{ fontSize: 12 }}>{voorstel ? "Straks geldig, na opslaan" : "Nu geldig"}</span>
        {activeIdx != null ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(96px,1fr))", gap: 10, marginTop: 6, alignItems: "end" }}>
            {nuGeldig(rows[activeIdx]).map(([l, v]) => (
              <div key={l} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span className="mute" style={{ fontSize: 11 }}>{l}</span>
                <b className="num" style={{ fontSize: 16 }}>{euro(v, 3)}</b>
              </div>
            ))}
          </div>
        ) : <span style={{ fontSize: 14 }}>Nog geen tarief ingevuld.</span>}
        {activeIdx != null && vastPerMaand(rows[activeIdx]) != null && <p style={{ fontSize: 15, marginTop: 10 }}>Vaste kosten: <b className="num">{euro(vastPerMaand(rows[activeIdx]))}</b> per maand, met de belastingkorting eraf.</p>}
        <p className="note" style={{ marginTop: 8 }}>Eén plek voor je tarieven: de Thuis-app en Home Assistant lezen allebei deze lijst. Een nieuwe regel geldt vanaf zijn datum, de oude blijft voor de periode daarvoor.</p>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="h2">Tarieven</h2>
        {sorted.map((r) => (
          <div key={r.i} className="set-row" style={{ border: r.i === activeIdx ? "1.5px solid var(--good)" : "1px solid var(--line)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label className="set-lbl" style={{ flex: 1 }}>
                <span>Geldt vanaf{r.i === activeIdx ? <b style={{ color: "var(--good)" }}> · nu</b> : r.from > today ? <b style={{ color: "var(--sun)" }}> · toekomst</b> : null}</span>
                <input className="set-in" type="date" value={r.from} onChange={(e) => set(r.i, "from", e.target.value)} />
              </label>
              <button className="pill" style={{ color: "var(--bad)", alignSelf: "flex-end" }} onClick={() => setRows((rs) => rs.filter((_, j) => j !== r.i))} aria-label="Regel verwijderen">Weg</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, alignItems: "end" }}>
              {FIELDS.map(([k, l, hint]) => (
                <label key={k} className="set-lbl">
                  <span>{l} <i>{hint}</i></span>
                  <input className="set-in num" inputMode="decimal" placeholder="0,00" value={r[k]} onChange={(e) => set(r.i, k, e.target.value)} />
                </label>
              ))}
            </div>
            <NettoTerug r={r} />
            <details>
              <summary className="mute" style={{ fontSize: 14, minHeight: 32, cursor: "pointer" }}>Vaste kosten{vastPerMaand(r) != null ? `: ${euro(vastPerMaand(r))} per maand` : " invullen"}</summary>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, alignItems: "end" }}>
                {VAST.map(([k, l, hint]) => (
                  <label key={k} className="set-lbl">
                    <span>{l} <i>{hint}</i></span>
                    <input className="set-in num" inputMode="decimal" placeholder="0,00" value={r[k]} onChange={(e) => set(r.i, k, e.target.value)} />
                  </label>
                ))}
              </div>
            </details>
          </div>
        ))}
        <button className="pill" onClick={() => setRows((rs) => [...rs, blank()])}>+ Nieuw tarief (bijv. per 1 januari)</button>
      </div>

      {!voorstel && opslaan}
    </>
  );
}

const back = { alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", color: "var(--grid)", font: "inherit", fontSize: 15, cursor: "pointer" };
function Back({ go }) {
  return <button onClick={() => go("instellingen")} style={back}>‹ Instellingen</button>;
}

function Opslaan({ busy, onSave, msg }) {
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <button className="pill on" style={{ height: 44, fontSize: 15 }} disabled={busy} onClick={onSave}>{busy ? "Opslaan…" : "Opslaan"}</button>
      {msg && <span style={{ fontSize: 13, color: msg.ok ? "var(--good)" : "var(--bad)" }}>{msg.t}</span>}
    </div>
  );
}

function Adres({ d, go }) {
  const s = d.settings || {};
  const [place, setPlace] = useState(s.place?.name || "");
  const [home, setHome] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (!place && s.place?.name) setPlace(s.place.name); }, [s.place]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/settings", { place, home: home.trim() || undefined });
      setMsg({ ok: true, t: "Opgeslagen." });
      setHome("");
      d.reload();
    } catch (e) {
      setMsg({ ok: false, t: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Back go={go} />
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <label className="set-lbl">
          <span>Woonplaats <i>voor zonverwachting en regen</i></span>
          <input className="set-in" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Bemmel" />
        </label>
        <label className="set-lbl">
          <span>Thuisadres <i>{s.route?.home ? "staat opgeslagen; leeg = zo houden, - = wissen" : "voor de reistijd"}</i></span>
          <input className="set-in" value={home} onChange={(e) => setHome(e.target.value)} placeholder={s.route?.home ? "•••• (opgeslagen)" : "Straat 1, Plaats"} autoComplete="street-address" />
        </label>
        <p className="note">Het thuisadres blijft op de server en wordt alleen gebruikt om de rijtijd naar je werk te berekenen.</p>
      </div>
      <Opslaan busy={busy || !d.settings} onSave={save} msg={msg} />
    </>
  );
}

function Laad({ d, go, ctx }) {
  return (<><Back go={go} /><LaadSetup d={d} ctx={ctx} /></>);
}

// Eén regel aansluiten: hooguit een tekstveld maken, daarna de kant-en-klare tekst plakken in Home Assistant.
function Aansluiten({ r, d, vervang }) {
  const a = aansluiten(r.id, d.states);
  if (!a) return null;
  if (a.mist.length) return <p className="note">Nog niet mogelijk: {a.mist.length === 1 ? "één onderdeel is" : `${a.mist.length} onderdelen zijn`} niet gekoppeld ({a.mist.map((e) => e.split(".")[1].replaceAll("_", " ")).join(", ")}). Doe dat eerst bij Instellingen, Aansluiten.</p>;
  const kopieer = (t, wat) => (navigator.clipboard ? navigator.clipboard.writeText(t).then(() => d.say(`${wat} gekopieerd`), () => d.say("Kopiëren lukt niet")) : d.say("Kopiëren lukt niet"));
  const open = (pad) => d.haUrl && <a className="pill" href={d.haUrl + pad} target="_blank" rel="noreferrer">Open Home Assistant</a>;
  const h = a.helper;
  return (
    <div className="rg-stap">
      {h && !h.ok && (
        <>
          <b>Eerst: tekstveld maken</b>
          <ol>
            <li>Open Home Assistant hieronder. Tik op <b>Maak helper aan</b> en kies <b>Tekst</b>.</li>
            <li>Naam: <b>{h.naam}</b>, precies zo. Tik op <b>Aanmaken</b>.</li>
            <li>Kom terug naar deze pagina. Binnen een halve minuut staat hier stap 2.</li>
          </ol>
          <div className="rg-kn">{open("/config/helpers")}<button className="pill" onClick={() => kopieer(h.naam, "Naam")}>Kopieer naam</button></div>
        </>
      )}
      {(!h || h.ok) && (
        <>
          <b>{vervang ? "Regel vervangen" : h ? "Stap 2: regel plakken" : "Regel plakken"}</b>
          <ol>
            <li>Tik op <b>Kopieer regel</b> en open daarna Home Assistant.</li>
            <li>Tik rechtsboven op de drie puntjes, kies <b>Bewerken in YAML</b>.</li>
            <li>Haal weg wat er staat, plak en tik op <b>Opslaan</b>. Laat de naam staan: daaraan herkent de app de regel.</li>
          </ol>
          <div className="rg-kn"><button className="pill on" onClick={() => kopieer(a.yaml, "Regel")}>Kopieer regel</button>{open(`/config/automation/edit/${vervang ? encodeURIComponent(d.states[r.entity].autoId) : "new"}`)}</div>
          <details className="va-uitleg"><summary>Bekijk de tekst</summary><pre className="rg-yaml">{a.yaml}</pre></details>
        </>
      )}
    </div>
  );
}

function Regels({ d, go }) {
  const [open, setOpen] = useState(null);
  const over = overslaan(d.states), kan = d.live && d.states?.[HELPERS.autoMorgen];
  const staat = (r) => (r.known ? "" : r.nog ? ` · ${r.nog}` : " · nog niet in Home Assistant");
  return (
    <>
      <Back go={go} />
      {!d.live && <p className="note">Voorbeeld: thuis verandert er nog niets.</p>}
      {d.rules.map((r) => (
        <div key={r.id} className="rg">
          <div className="row">
            <span style={{ width: 10, height: 10, borderRadius: 5, flex: "none", background: r.c, opacity: r.known ? 1 : 0.4 }} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 500 }}>{r.t}</span>
              <span className="mute" style={{ fontSize: 13, lineHeight: 1.35 }}>{r.s}{staat(r)}</span>
            </div>
            {r.known
              ? <button className="switch sm" aria-label={r.t} aria-pressed={r.on} onClick={() => d.toggleRule(r)}><span /></button>
              : !r.nog && <button className="pill" aria-expanded={open === r.id} aria-label={`${r.t} aansluiten`} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Sluit" : "Aansluiten"}</button>}
          </div>
          {r.known && r.on && kan && YAML[r.id] && <button className="rg-nieuw" onClick={() => d.slaOver(r.id, !over.includes(r.id))}>{over.includes(r.id) ? "Vandaag overgeslagen, zet terug" : "Vandaag overslaan"}</button>}
          {r.known && d.live && YAML[r.id] && d.states?.[r.entity]?.autoId && <button className="rg-nieuw" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Sluit" : "Nieuwste tekst plakken"}</button>}
          {open === r.id && r.known && <Aansluiten r={r} d={d} vervang />}
          {open === r.id && !r.known && <>{r.let && <p className="note">{r.let}</p>}<Aansluiten r={r} d={d} /></>}
        </div>
      ))}
    </>
  );
}

function Werk({ d, go }) {
  return (
    <>
      <Back go={go} />
      <WorkWeek d={d} setup />
      <Wekker d={d} setup />
    </>
  );
}

// Eén regel in het menu.
function Item({ icon, bg, title, sub, onClick }) {
  return (
    <button className="set-item" onClick={onClick}>
      <span className="set-ico" style={{ background: bg }}>{icon}</span>
      <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <b style={{ fontSize: 15, fontWeight: 600 }}>{title}</b>
        <span className="mute" style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span>
      </span>
      <span className="mute" style={{ fontSize: 20 }}>›</span>
    </button>
  );
}

const bronSub = (d) => {
  const l = d.sources || [];
  const bad = l.filter((s) => ["storing", "oud", "ontbreekt"].includes(s.status)).length;
  return bad ? `${bad} ${bad === 1 ? "bron heeft" : "bronnen hebben"} een probleem` : "Laatst bijgewerkt per bron, storingen, energiebalans";
};

function Menu({ d, go, auth, theme }) {
  const s = d.settings || {};
  const week = useWerkweek();
  const cur = s.current;
  const regels = d.rules.filter((r) => r.on && r.known).length;
  const dagen = week.on ? ["zo", "ma", "di", "wo", "do", "vr", "za"].filter((_, i) => week.days[i]) : [];
  const dagTxt = !week.on ? "uit" : dagen.join(" ");
  return (
    <>
      <span className="set-sec">Geld</span>
      <div className="card set-group">
        <Item icon="€" bg="var(--sunf)" title="Tarieven" onClick={() => go("instellingen", "tarieven")}
          sub={cur ? `Stroom ${euro(cur.stroom, 3)} · terug ${cur.kost && nettoTerug(cur) != null ? `netto ${euro(nettoTerug(cur), 3)}` : euro(cur.terug, 3)} · laden ${euro(cur.laad, 2)}` : "Stroom, terug, laden, gas"} />
      </div>

      <span className="set-sec">Huis en werk</span>
      <div className="card set-group">
        <Item icon="⌂" bg="var(--chip)" title="Woonplaats en thuisadres" onClick={() => go("instellingen", "adres")}
          sub={`${s.place?.name || "Woonplaats niet ingevuld"} · thuisadres ${s.route?.home ? "opgeslagen" : "ontbreekt"}`} />
        <Item icon="⏰" bg="var(--chip)" title="Werkweek en wekker" onClick={() => go("instellingen", "werk")}
          sub={week.on ? `${dagTxt} · op werk ${week.arrive} · bestemming per dag · wekker` : "Werkweek staat uit"} />
        <Item icon="⚡" bg="var(--chip)" title="Slim laden" onClick={() => go("instellingen", "laden")}
          sub={`Laadlimiet ${d.car?.target ?? 80}% · zon voorrang ${(localStorage.getItem("thuis:laadmodus") || "zon") === "goedkoop" ? "uit" : "aan"}`} />
        <Item icon="⚙" bg="var(--chip)" title="Slimme regels" onClick={() => go("instellingen", "regels")} sub={`${regels} ${regels === 1 ? "staat" : "staan"} aan${d.live ? "" : " · voorbeeld"}`} />
      </div>

      <span className="set-sec">Koppelingen</span>
      <div className="card set-group">
        <Item icon="●" bg="var(--chip)" title="Bronnen en status" onClick={() => go("instellingen", "bronnen")} sub={bronSub(d)} />
        <Item icon="✓" bg="var(--good)" title="Aansluiten" onClick={() => go("instellingen", "koppelen")} sub="Checklist per bron: wat werkt al, wat moet nog" />
        <Item icon="☑" bg="var(--chip)" title="Herinneringen" onClick={() => go("instellingen", "herinneringen")} sub={d.states?.[TAKEN] ? "Gekoppeld, staat op Dag" : "Lijst van je iPhone op Dag zetten"} />
      </div>
      {!d.doorbell && (
        <Uitklap titel="Nog niet gekoppeld" sub="Ring-deurbel">
          <p className="note">Voeg de Ring-integratie toe in Home Assistant. Daarna staat de deurbel vanzelf op Huis › Rond het huis.</p>
        </Uitklap>
      )}

      <span className="set-sec">App</span>
      <div className="card set-group">
        <Item icon={theme?.dark ? "☀" : "☾"} bg="var(--chip)" title={theme?.dark ? "Licht thema" : "Donker thema"} onClick={theme?.toggle} sub="Wissel tussen licht en donker" />
        <Item icon="↻" bg="var(--chip)" title={d.loading ? "Verversen…" : "Alles verversen"} onClick={d.reload} sub="Haalt alle cijfers opnieuw op" />
        <Item icon="▭" bg="var(--chip)" title="Wandstand" onClick={() => go("wand")} sub="iPad aan de muur: keert vanzelf terug naar Dag" />
        <Item icon="▦" bg="var(--sunf)" title="Widgets" onClick={() => { location.href = "/thuis/w.html"; }} sub="Losse widgets voor beginscherm en pc, plus iPhone-widgets" />
      </div>

      <IphoneUitleg />
      <Uitklap titel="Elders in de app" sub="Vertrek, scènes, knoppen, doel">
        <Item icon="⚡" bg="var(--chip)" title="Vertrek en nu vol laden" onClick={() => go("laden")} sub="Auto: vertrektijd en laadadvies; Nu vol en Verwarm zijn knoppen" />
        <Item icon="💡" bg="var(--chip)" title="Scènes" onClick={() => go("lampen", "scenes")} sub="Licht: scènes maken, wijzigen en verbergen" />
        <Item icon="▦" bg="var(--chip)" title="Knoppen" onClick={() => go("acties", "indelen-dag")} sub="Welke knoppen bovenaan Dag, Licht, Auto en Huis staan" />
        <Item icon="↓" bg="var(--chip)" title="Verbruiksdoelen" onClick={() => go("inzicht", "zuinig")} sub="Inzicht › Stroom en Gas" />
      </Uitklap>

      {auth?.required && <button onClick={logout} className="pill" style={{ alignSelf: "center", color: "var(--bad)" }}>Uitloggen</button>}
    </>
  );
}

export default function Instellingen({ d, go, ctx, sub, auth, theme }) {
  if (sub === "tarieven") return <Tarieven d={d} go={go} />;
  if (sub === "adres") return <Adres d={d} go={go} />;
  if (sub === "werk") return <Werk d={d} go={go} />;
  if (sub === "regels") return <Regels d={d} go={go} />;
  if (sub === "laden") return <Laad d={d} go={go} ctx={ctx} />;
  if (sub === "koppelen") return <Koppelen d={d} go={go} />;
  if (sub === "bronnen") return <><Back go={go} /><Bronnen d={d} /></>;
  if (sub === "herinneringen") return <><Back go={go} /><HerinneringenUitleg d={d} /></>;
  return <Menu d={d} go={go} auth={auth} theme={theme} />;
}
