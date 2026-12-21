// Instellingen: één plek voor alles wat je één keer instelt en dan vergeet.
// Indeling per onderwerp (menu), met per onderwerp een eigen scherm:
//   tarieven · adres (woonplaats + thuisadres) · werk (werkweek + wekker) · koppelen (aansluiten).
// Wat je vaak verandert (laadmodus, vertrek per dag, scènes, besparingsdoel, slimme regels)
// blijft bij de functie zelf; het menu wijst daarheen.
// Zelfde opslag als het oude dashboard (/api/settings, Redis settings:v1), dus één plek:
// wat je hier opslaat, gebruiken de app, het oude dashboard en Home Assistant.
// Opslaan vraagt de pincode (env SETTINGS_PIN).
import { useEffect, useState } from "react";
import { postJson } from "../api.js";
import { nlDate, euro } from "../format.js";
import { logout } from "../Login.jsx";
import WorkWeek from "./WorkWeek.jsx";
import Wekker from "./Wekker.jsx";
import Koppelen from "./Koppelen.jsx";
import Bronnen from "./Bronnen.jsx";
import { useWerkweek } from "../werkweek.js";
import { ontwerp, kiesOntwerp, tabNaam } from "../ontwerp.js";
import { usePlanCtx, LaadSetup } from "./Planner.jsx";

const FIELDS = [
  ["stroom", "Stroom", "€/kWh"],
  ["terug", "Terug", "€/kWh, mag −"],
  ["laad", "Laden", "€/kWh vergoed"],
  ["gas", "Gas", "€/m³"],
];
const show = (v) => (v == null ? "" : String(v).replace(".", ","));
const blank = () => ({ from: nlDate(), stroom: "", terug: "", laad: "", gas: "" });

function Tarieven({ d, go }) {
  const s = d.settings || {};
  const [rows, setRows] = useState(() => (s.tariffs || []).map((t) => ({ ...t, stroom: show(t.stroom), terug: show(t.terug), laad: show(t.laad), gas: show(t.gas) })));
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  // Instellingen kwamen later binnen dan het scherm opende: alsnog invullen.
  useEffect(() => {
    if (!rows.length && s.tariffs?.length) setRows(s.tariffs.map((t) => ({ ...t, stroom: show(t.stroom), terug: show(t.terug), laad: show(t.laad), gas: show(t.gas) })));
  }, [s.tariffs, s.place]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = nlDate();
  const sorted = [...rows].map((r, i) => ({ ...r, i })).sort((a, b) => (a.from < b.from ? -1 : 1));
  const activeIdx = [...sorted].reverse().find((r) => r.from && r.from <= today)?.i;
  const set = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/settings", { pin, place: s.place?.name || "", tariffs: rows });
      setMsg({ ok: true, t: "Opgeslagen. Het oude dashboard en Home Assistant gebruiken dezelfde tarieven." });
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
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="mute" style={{ fontSize: 12 }}>Nu geldig</span>
        {activeIdx != null ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8, marginTop: 6 }}>
            {FIELDS.map(([k, l]) => (
              <div key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span className="mute" style={{ fontSize: 11 }}>{l}</span>
                <b className="num" style={{ fontSize: 16 }}>{rows[activeIdx][k] === "" ? "–" : euro(Number(String(rows[activeIdx][k]).replace(",", ".")), 3)}</b>
              </div>
            ))}
          </div>
        ) : <span style={{ fontSize: 14 }}>Nog geen tarief ingevuld.</span>}
        <p className="note" style={{ marginTop: 8 }}>Eén plek voor je tarieven: de Thuis-app, het oude dashboard en Home Assistant lezen allemaal deze lijst. Een nieuwe regel geldt vanaf zijn datum, de oude blijft voor de periode daarvoor.</p>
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
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
              {FIELDS.map(([k, l, hint]) => (
                <label key={k} className="set-lbl">
                  <span>{l} <i>{hint}</i></span>
                  <input className="set-in num" inputMode="decimal" placeholder="0,00" value={r[k]} onChange={(e) => set(r.i, k, e.target.value)} />
                </label>
              ))}
            </div>
          </div>
        ))}
        <button className="pill" onClick={() => setRows((rs) => [...rs, blank()])}>+ Nieuw tarief (bijv. per 1 januari)</button>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label className="set-lbl">
          <span>Pincode <i>nodig om op te slaan</i></span>
          <input className="set-in num" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        <button className="pill on" style={{ height: 44, fontSize: 15 }} disabled={busy || !pin} onClick={save}>{busy ? "Opslaan…" : "Opslaan"}</button>
        {msg && <span style={{ fontSize: 13, color: msg.ok ? "var(--good)" : "var(--bad)" }}>{msg.t}</span>}
      </div>
    </>
  );
}

const back = { alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", color: "var(--grid)", font: "inherit", fontSize: 15, cursor: "pointer" };
function Back({ go }) {
  return <button onClick={() => go("instellingen")} style={back}>‹ Instellingen</button>;
}

function Opslaan({ busy, pin, setPin, onSave, msg }) {
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <label className="set-lbl">
        <span>Pincode <i>nodig om op te slaan</i></span>
        <input className="set-in num" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
      </label>
      <button className="pill on" style={{ height: 44, fontSize: 15 }} disabled={busy || !pin} onClick={onSave}>{busy ? "Opslaan…" : "Opslaan"}</button>
      {msg && <span style={{ fontSize: 13, color: msg.ok ? "var(--good)" : "var(--bad)" }}>{msg.t}</span>}
    </div>
  );
}

function Adres({ d, go }) {
  const s = d.settings || {};
  const [place, setPlace] = useState(s.place?.name || "");
  const [home, setHome] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (!place && s.place?.name) setPlace(s.place.name); }, [s.place]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/settings", { pin, place, home: home.trim() || undefined });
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
          <span>Thuisadres <i>{s.route?.home ? "staat opgeslagen; leeg laten = zo houden" : "voor de reistijd"}</i></span>
          <input className="set-in" value={home} onChange={(e) => setHome(e.target.value)} placeholder={s.route?.home ? "•••• (opgeslagen)" : "Straat 1, Plaats"} autoComplete="street-address" />
        </label>
        <p className="note">Het thuisadres blijft op de server en wordt alleen gebruikt om de rijtijd naar je werk te berekenen.</p>
      </div>
      <Opslaan busy={busy} pin={pin} setPin={setPin} onSave={save} msg={msg} />
    </>
  );
}

function Laad({ d, go }) {
  const ctx = usePlanCtx(d);
  return (<><Back go={go} /><LaadSetup d={d} ctx={ctx} /></>);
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
  const dagen = week.on ? ["zo", "ma", "di", "wo", "do", "vr", "za"].filter((_, i) => week.days[i]) : [];
  const dagTxt = !week.on ? "uit" : dagen.join(" ");
  return (
    <>
      <p className="note" style={{ padding: "0 4px" }}>Hier staat alles wat je één keer instelt. Wat je vaker aanpast, zoals laadmodus of scènes, staat bij de functie zelf (onderaan).</p>

      <span className="set-sec">Geld</span>
      <div className="card set-group">
        <Item icon="€" bg="var(--sunf)" title="Tarieven" onClick={() => go("instellingen", "tarieven")}
          sub={cur ? `Stroom ${euro(cur.stroom, 3)} · terug ${euro(cur.terug, 3)} · laden ${euro(cur.laad, 2)}` : "Stroom, terug, laden, gas"} />
      </div>

      <span className="set-sec">Huis en werk</span>
      <div className="card set-group">
        <Item icon="⌂" bg="var(--chip)" title="Woonplaats en thuisadres" onClick={() => go("instellingen", "adres")}
          sub={`${s.place?.name || "Woonplaats niet ingevuld"} · thuisadres ${s.route?.home ? "opgeslagen" : "ontbreekt"}`} />
        <Item icon="⏰" bg="var(--chip)" title="Werkweek en wekker" onClick={() => go("instellingen", "werk")}
          sub={week.on ? `${dagTxt} · op werk ${week.arrive} · bestemming per dag · wekker` : "Werkweek staat uit"} />
        <Item icon="⚡" bg="var(--chip)" title="Slim laden" onClick={() => go("instellingen", "laden")}
          sub={`Laadlimiet ${d.car?.target ?? 80}% · zon voorrang ${(localStorage.getItem("thuis:laadmodus") || "zon") === "goedkoop" ? "uit" : "aan"}`} />
      </div>

      <span className="set-sec">Koppelingen</span>
      <div className="card set-group">
        <Item icon="●" bg="var(--chip)" title="Bronnen en status" onClick={() => go("instellingen", "bronnen")} sub={bronSub(d)} />
        <Item icon="✓" bg="var(--good)" title="Aansluiten" onClick={() => go("instellingen", "koppelen")} sub="Checklist per bron: wat werkt al, wat moet nog" />
      </div>

      <span className="set-sec">Staat bij de functie</span>
      <div className="card set-group">
        <Item icon="⚡" bg="var(--chip)" title="Vertrek en nu vol laden" onClick={() => go("laden")} sub={`${tabNaam("laden")}: vertrektijd, nu vol, voorverwarmen`} />
        <Item icon="💡" bg="var(--chip)" title="Scènes" onClick={() => go("lampen")} sub={`${tabNaam("lampen")}: eigen scènes maken en wissen`} />
        <Item icon="↓" bg="var(--chip)" title="Besparingsdoel" onClick={() => go("inzicht", "zuinig")} sub={`Inzicht › ${tabNaam("zuinig")}`} />
        <Item icon="⚙" bg="var(--chip)" title="Slimme regels" onClick={() => go("huis")} sub="Huis: regels aan of uit" />
      </div>

      <span className="set-sec">App</span>
      <div className="card set-group">
        <Item icon={theme?.dark ? "☀" : "☾"} bg="var(--chip)" title={theme?.dark ? "Licht thema" : "Donker thema"} onClick={theme?.toggle} sub="Wissel tussen licht en donker" />
        <Item icon="◐" bg="var(--chip)" title={ontwerp() === "horizon" ? "Terug naar het vorige ontwerp" : "Naar het nieuwe ontwerp"} onClick={() => kiesOntwerp(ontwerp() === "horizon" ? "vorig" : "horizon")} sub="Alleen op dit toestel, je instellingen blijven gelijk" />
        <Item icon="▦" bg="var(--sunf)" title="Widgets" onClick={() => { location.href = "/thuis/w.html"; }} sub="Losse widgets voor beginscherm en pc, plus iPhone-widgets" />
      </div>

      {auth?.required && <button onClick={logout} className="pill" style={{ alignSelf: "center", color: "var(--bad)" }}>Uitloggen</button>}
    </>
  );
}

export default function Instellingen({ d, go, sub, auth, theme }) {
  if (sub === "tarieven") return <Tarieven d={d} go={go} />;
  if (sub === "adres") return <Adres d={d} go={go} />;
  if (sub === "werk") return <Werk d={d} go={go} />;
  if (sub === "laden") return <Laad d={d} go={go} />;
  if (sub === "koppelen") return <Koppelen d={d} go={go} />;
  if (sub === "bronnen") return <><Back go={go} /><Bronnen d={d} /></>;
  return <Menu d={d} go={go} auth={auth} theme={theme} />;
}
