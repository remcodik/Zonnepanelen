import { useEffect, useState } from "react";
import { useThuis } from "./useThuis.js";
import { Icon, P, Sun, Moon } from "./icons.jsx";
import { longDate, time } from "./format.js";
import { applyTheme } from "./main.jsx";
import Nu from "./screens/Nu.jsx";
import Lampen from "./screens/Lampen.jsx";
import Inzicht from "./screens/Inzicht.jsx";
import Laden from "./screens/Laden.jsx";
import Huis from "./screens/Huis.jsx";
import Wand from "./screens/Wand.jsx";
import Sessies from "./screens/Sessies.jsx";
import Instellingen from "./screens/Instellingen.jsx";
import Acties from "./screens/Acties.jsx";
import Agenda from "./screens/Agenda.jsx";
import Horizon from "./horizon/Horizon.jsx";
import { ontwerp, kiesOntwerp } from "./ontwerp.js";

const TABS = [
  ["nu", "Nu"],
  ["lampen", "Lampen"],
  ["inzicht", "Inzicht"],
  ["laden", "Laden"],
  ["huis", "Huis"],
];

const Gear = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);

function parseHash() {
  const [screen, sub] = location.hash.replace("#", "").split("/");
  // oude adressen huis/instellingen en huis/koppelen wijzen naar het nieuwe Instellingen
  if (screen === "huis" && sub === "instellingen") return { screen: "instellingen", sub: "menu" };
  if (screen === "huis" && sub === "koppelen") return { screen: "instellingen", sub: "koppelen" };
  if (screen && !["nu", "lampen", "inzicht", "laden", "huis", "acties", "instellingen", "wand"].includes(screen)) return { screen: "nu", sub: "zon" };
  return { screen: screen || "nu", sub: sub || (screen === "inzicht" ? "zuinig" : screen === "instellingen" ? "menu" : "zon") };
}

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// iPad = breed én hoog genoeg. Een iPhone dwars is breed maar laag: die krijgt het wandscherm.
const ipadMq = window.matchMedia("(min-width: 820px) and (min-height: 600px)");
const phoneLandMq = window.matchMedia("(orientation: landscape) and (max-height: 520px)");

export default function App({ auth }) {
  const d = useThuis();
  const now = useClock();
  const [route, setRoute] = useState(parseHash);
  const [ipad, setIpad] = useState(ipadMq.matches);
  const [phoneLand, setPhoneLand] = useState(phoneLandMq.matches);
  const [vorm, setVorm] = useState(ontwerp);
  const [dark, setDark] = useState(document.documentElement.classList.contains("dark"));

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    const onWide = () => { setIpad(ipadMq.matches); setPhoneLand(phoneLandMq.matches); };
    window.addEventListener("hashchange", onHash);
    ipadMq.addEventListener("change", onWide);
    phoneLandMq.addEventListener("change", onWide);
    return () => {
      phoneLandMq.removeEventListener("change", onWide);
      window.removeEventListener("hashchange", onHash);
      ipadMq.removeEventListener("change", onWide);
    };
  }, []);

  useEffect(() => {
    const f = () => setVorm(ontwerp());
    window.addEventListener("thuis:ontwerp", f);
    return () => window.removeEventListener("thuis:ontwerp", f);
  }, []);

  const go = (screen, sub) => {
    location.hash = sub ? `${screen}/${sub}` : screen;
  };
  const SET_T = { menu: "Instellingen", tarieven: "Tarieven", adres: "Woonplaats en adres", werk: "Werkweek en wekker", koppelen: "Aansluiten", laden: "Slim laden", bronnen: "Bronnen en status" };
  const title = route.screen === "instellingen" ? SET_T[route.sub] || "Instellingen" : route.screen === "laden" && route.sub === "sessies" ? "Laadsessies" : route.screen === "acties" ? "Acties" : route.screen === "nu" && route.sub === "agenda" ? "Agenda" : TABS.find(([k]) => k === route.screen)?.[1] || "Nu";
  const toggleTheme = () => {
    localStorage.setItem("thuis:theme", dark ? "light" : "dark");
    applyTheme();
    setDark(!dark);
  };

  if (vorm === "horizon") return <Horizon d={d} now={now} route={route} go={go} auth={auth} theme={{ dark, toggle: toggleTheme }} ipad={ipad} dwars={phoneLand && !ipad} title={title} />;

  // Wandmodus: schermvullend, zonder menu (iPad aan de muur). Tik op de klok om terug te gaan.
  // iPhone dwars houden = wandscherm; weer rechtop = terug naar waar je was.
  if (phoneLand && !ipad) return <Wand d={d} now={now} full onExit={() => {}} />;
  if (route.screen === "wand") return <Wand d={d} now={now} full onExit={() => go("nu")} />;

  const screen = (
    <>
      {d.errors.map((e) => (
        <div key={e} className="banner err">
          {e}
        </div>
      ))}
      {d.ha.mode === "fout" && <div className="banner err">Home Assistant: {d.ha.error}. Ik laat voorbeelddata zien.</div>}
      {route.screen === "nu" && (route.sub === "agenda" ? <Agenda d={d} now={now} /> : ipad ? <Wand d={d} now={now} /> : <Nu d={d} go={go} />)}
      {route.screen === "lampen" && <Lampen d={d} ipad={ipad} />}
      {route.screen === "inzicht" && <Inzicht d={d} sub={route.sub} go={go} />}
      {route.screen === "laden" && (route.sub === "sessies" ? <Sessies d={d} go={go} /> : <Laden d={d} ipad={ipad} go={go} />)}
      {route.screen === "huis" && <Huis d={d} auth={auth} go={go} />}
      {route.screen === "acties" && <Acties d={d} go={go} />}
      {route.screen === "instellingen" && <Instellingen d={d} go={go} sub={route.sub} auth={auth} theme={{ dark, toggle: toggleTheme }} />}
    </>
  );

  // iPad: menu links, inhoud in kolommen. Geen opgerekte iPhone-weergave.
  if (ipad) {
    const cols = route.screen === "inzicht" || route.screen === "huis";
    return (
      <div className="ipad">
        <aside className="side">
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 10px" }}>
            <img src="/thuis/icon-192.png?v=2" alt="" width="36" height="36" style={{ borderRadius: 9 }} />
            <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em" }}>Thuis</span>
          </div>
          <div style={{ padding: "18px 10px 8px", display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="num" style={{ fontSize: 44, fontWeight: 300, letterSpacing: "-.05em", lineHeight: 1 }}>{time(now)}</span>
            <span className="mute" style={{ fontSize: 13 }}>{longDate(now)}</span>
          </div>
          <nav aria-label="Hoofdmenu" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {TABS.map(([k, label]) => (
              <button key={k} className="side-btn" onClick={() => go(k)} aria-current={k === route.screen ? "page" : "false"}>
                <Icon d={P[k]} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            <button className="side-btn" onClick={() => go("acties")} aria-current={route.screen === "acties" ? "page" : "false"}>
              <Icon d={P.acties} />
              <span>Acties</span>
            </button>
            <button className="side-btn" onClick={() => go("instellingen")} aria-current={route.screen === "instellingen" ? "page" : "false"}>
              <Gear />
              <span>Instellingen</span>
            </button>
            <button className="side-btn" onClick={() => kiesOntwerp("horizon")}>
              <Icon d={P.grid} />
              <span>Nieuw ontwerp</span>
            </button>
            <button className="side-btn" onClick={() => go("wand")}>
              <Icon d={P.nu} />
              <span>Wandmodus</span>
            </button>
            <div style={{ display: "flex", gap: 8, padding: "0 6px" }}>
              <button className="round" onClick={d.reload} aria-label="Ververs">
                <Icon d={P.refresh} size={18} style={d.loading ? { animation: "spin 1s linear infinite" } : null} />
              </button>
              <button className="round" onClick={toggleTheme} aria-label="Wissel licht of donker">
                {dark ? <Sun /> : <Moon />}
              </button>
            </div>
          </div>
        </aside>
        <main className="ipad-main">
          {(route.screen !== "nu" || route.sub === "agenda") && <h1 className="ipad-title">{title}</h1>}
          <div className={cols ? "stack cols" : "stack"}>{screen}</div>
        </main>
        {d.toast && <div className="toast">{d.toast}</div>}
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top">
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div className="mute" style={{ fontSize: 13, whiteSpace: "nowrap" }}>
            {new Date(now).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "long" })} · {time(now)}
          </div>
          <h1>{title}</h1>
        </div>
        <div className="top-btns">
          <button className="round" onClick={() => kiesOntwerp("horizon")} aria-label="Naar het nieuwe ontwerp">
            <Icon d={P.star} size={18} />
          </button>
          <button className="round" onClick={() => go("acties")} aria-label="Alle acties" aria-pressed={route.screen === "acties"}>
            <Icon d={P.acties} size={18} />
          </button>
          <button className="round" onClick={() => go("wand")} aria-label="Wandscherm">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="3" width="8" height="10" rx="2" /><rect x="13" y="3" width="8" height="6" rx="2" /><rect x="13" y="11" width="8" height="10" rx="2" /><rect x="3" y="15" width="8" height="6" rx="2" /></svg>
          </button>
          <button className="round" onClick={d.reload} aria-label="Ververs">
            <Icon d={P.refresh} size={18} style={d.loading ? { animation: "spin 1s linear infinite" } : null} />
          </button>
          <button className="round" onClick={() => go("instellingen")} aria-label="Instellingen" aria-pressed={route.screen === "instellingen"}>
            <Gear />
          </button>
        </div>
      </header>

      <main className="main">
        <div className="stack">{screen}</div>
      </main>

      <nav className="tabs" aria-label="Hoofdmenu">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => go(k)} aria-current={k === route.screen ? "page" : "false"}>
            <Icon d={P[k]} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
      {d.toast && <div className="toast">{d.toast}</div>}
    </div>
  );
}
