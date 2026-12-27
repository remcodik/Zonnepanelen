import { useEffect, useState } from "react";
import { useThuis } from "./useThuis.js";
import { applyTheme } from "./main.jsx";
import Horizon from "./horizon/Horizon.jsx";

const SCHERMEN = ["nu", "lampen", "inzicht", "laden", "huis", "recepten", "acties", "instellingen", "wand"];

sessionStorage.removeItem("thuis:intern"); // na openen of herladen: terug gaat naar Dag

function parseHash() {
  const [screen, sub] = location.hash.replace("#", "").split("/");
  // oude adressen huis/instellingen en huis/koppelen wijzen naar het nieuwe Instellingen
  if (screen === "huis" && sub === "instellingen") return { screen: "instellingen", sub: "menu" };
  if (screen === "huis" && sub === "koppelen") return { screen: "instellingen", sub: "koppelen" };
  if (screen === "huis" && sub === "regels") return { screen: "instellingen", sub: "regels" };
  if (screen === "huis" && sub === "taken") return { screen: "nu", sub: "agenda" }; // taken staan bij de agenda
  // Sinds 27 dec staan alle knoppen op Huis; #acties is alleen nog Knoppen indelen.
  if (screen === "acties" && !sub?.startsWith("indelen")) return { screen: "huis", sub: sub || "zon" };
  if (screen && !SCHERMEN.includes(screen)) return { screen: "nu", sub: "zon" };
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

// iPad = breed én hoog genoeg. Een iPhone dwars is breed maar laag: die krijgt het menu als kolom rechts.
const ipadMq = window.matchMedia("(min-width: 820px) and (min-height: 600px)");
const phoneLandMq = window.matchMedia("(orientation: landscape) and (max-height: 520px)");

export default function App({ auth }) {
  const d = useThuis();
  const now = useClock();
  const [route, setRoute] = useState(parseHash);
  const [ipad, setIpad] = useState(ipadMq.matches);
  const [phoneLand, setPhoneLand] = useState(phoneLandMq.matches);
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

  const go = (screen, sub) => {
    sessionStorage.setItem("thuis:intern", "1"); // er is een vorig scherm in de app om naar terug te gaan
    location.hash = sub ? `${screen}/${sub}` : screen;
  };
  const toggleTheme = () => {
    localStorage.setItem("thuis:theme", dark ? "light" : "dark");
    applyTheme();
    setDark(!dark);
  };

  return <Horizon d={d} now={now} route={route} go={go} auth={auth} theme={{ dark, toggle: toggleTheme }} ipad={ipad} dwars={phoneLand && !ipad} />;
}
