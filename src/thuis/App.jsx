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

const TABS = [
  ["nu", "Nu"],
  ["lampen", "Lampen"],
  ["inzicht", "Inzicht"],
  ["laden", "Laden"],
  ["huis", "Huis"],
];

function parseHash() {
  const [screen, sub] = location.hash.replace("#", "").split("/");
  return { screen: screen || "nu", sub: sub || "zon" };
}

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const wideMq = window.matchMedia("(min-width: 1100px)");

export default function App({ auth }) {
  const d = useThuis();
  const now = useClock();
  const [route, setRoute] = useState(parseHash);
  const [wide, setWide] = useState(wideMq.matches);
  const [dark, setDark] = useState(document.documentElement.classList.contains("dark"));

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    const onWide = () => setWide(wideMq.matches);
    window.addEventListener("hashchange", onHash);
    wideMq.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("hashchange", onHash);
      wideMq.removeEventListener("change", onWide);
    };
  }, []);

  const go = (screen, sub) => {
    location.hash = sub ? `${screen}/${sub}` : screen;
  };
  const toggleTheme = () => {
    localStorage.setItem("thuis:theme", dark ? "light" : "dark");
    applyTheme();
    setDark(!dark);
  };

  if (route.screen === "wand" || (wide && route.screen === "nu")) return <Wand d={d} now={now} />;

  const title = TABS.find(([k]) => k === route.screen)?.[1] || "Nu";
  return (
    <div className="app">
      <header className="top">
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div className="mute" style={{ fontSize: 13 }}>
            {longDate(now)} · {time(now)}
          </div>
          <h1>{title}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="round" onClick={d.reload} aria-label="Ververs">
            <Icon d={P.refresh} size={18} style={d.loading ? { animation: "spin 1s linear infinite" } : null} />
          </button>
          <button className="round" onClick={toggleTheme} aria-label="Wissel licht of donker">
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>

      <main className="main">
        <div className="stack">
          {d.errors.map((e) => (
            <div key={e} className="banner err">
              {e}
            </div>
          ))}
          {d.ha.mode === "fout" && <div className="banner err">Home Assistant: {d.ha.error}. Ik laat voorbeelddata zien.</div>}
          {route.screen === "nu" && <Nu d={d} go={go} />}
          {route.screen === "lampen" && <Lampen d={d} />}
          {route.screen === "inzicht" && <Inzicht d={d} sub={route.sub} go={go} />}
          {route.screen === "laden" && <Laden d={d} />}
          {route.screen === "huis" && <Huis d={d} auth={auth} />}
        </div>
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
