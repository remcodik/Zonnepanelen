// Losse widgets van de Thuis-app: /thuis/w.html#agenda, #auto, #huis, #zonweek, #doelen, #aan, #zon, #vertrek, #euro, #morgen, #licht, #week, #werkweek, #afval, #alle.
// Eén pagina per widget, zodat je hem los op je iPhone-beginscherm zet of als klein venster op de pc opent.
// Zon, vertrek en afval komen uit /api/thuis/widget (dezelfde bron als de Scriptable-widgets), het huis uit huisdata.js.
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../thuis.css";
import "./widget.css";
import Login, { useAuth } from "../Login.jsx";
import { WIDGETS, ALLES, Widget, VAN_WIDGET } from "./Widgets.jsx";
import { useHuisData } from "./huisdata.js";
import { BEWAARD } from "../werkweek.js";

const pref = localStorage.getItem("thuis:theme");
document.documentElement.classList.toggle("dark", pref ? pref === "dark" : true);

const KEY = "thuis:widget:data";
function useWidgetData(on) {
  const [data, setData] = useState(() => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } });
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const load = () =>
      fetch("/api/thuis/widget", { cache: "no-store" })
        .then(async (r) => {
          const b = await r.json().catch(() => ({}));
          if (r.status === 401) window.dispatchEvent(new Event("thuis:unauth"));
          if (!r.ok) throw new Error(b.error || `Fout ${r.status}`);
          return b;
        })
        .then((b) => { if (!alive) return; setData(b); setErr(null); localStorage.setItem(KEY, JSON.stringify(b)); })
        .catch((e) => alive && setErr(e.message));
    load();
    const t = setInterval(load, 5 * 60000);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener(BEWAARD, load); // werkweek aangepast: Wekker en vertrek veranderen mee
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener(BEWAARD, load); };
  }, [on]);
  return { data, err };
}

function useHash() {
  const [h, setH] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const f = () => setH(location.hash.slice(1));
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}

function setTitle(t) {
  document.title = t;
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", t);
}

// Terug met een vast doel, zodat hij ook werkt als de widget los vanaf het beginscherm is geopend
// en er geen vorige pagina is. Kwam je via de lijst, dan terug naar de lijst; anders naar de Thuis-app.
function Terug({ lijst, naar = "" }) {
  const l = lijst ? "Widgets" : "Thuis-app";
  return (
    <a className="wg-terug" href={lijst ? "#" : `/thuis/${naar}`} aria-label={`Terug naar ${lijst ? "alle widgets" : "de Thuis-app"}`} onClick={() => !lijst && sessionStorage.removeItem(VAN_WIDGET)}>
      <i aria-hidden="true">‹</i><span>{l}</span>
    </a>
  );
}

// Overzicht (#) en uitleg: welke widgets er zijn, hoe je ze los zet, en de Scriptable-link.
function Index({ data }) {
  const [copied, setCopied] = useState(false);
  const copy = () => data?.scriptUrl && navigator.clipboard?.writeText(data.scriptUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); });
  return (
    <main className="wg-index">
      <Terug naar="#instellingen" />
      <h1>Widgets</h1>
      <p className="mute">Tik er een aan. Tik daarna op een tegel om het bijbehorende scherm in de Thuis-app te openen. Los op je iPhone: zet hem met Delen › Zet op beginscherm. Op de pc: open de link in een klein venster (Chrome/Edge: ⋮ › Opslaan en delen › Pagina als app installeren).</p>
      <div className="wg-list">
        {WIDGETS.map((w) => (
          <a key={w.id} href={`#${w.id}`} className="wg-link">
            <span className="wg-link-ico" style={{ color: w.color }}>{w.emoji}</span>
            <span><b>{w.title}</b><br /><span className="mute">{w.sub}</span></span>
          </a>
        ))}
        <a href="#alle" className="wg-link"><span className="wg-link-ico">▦</span><span><b>Alles op één scherm</b><br /><span className="mute">Handig als venster naast je werk op de pc</span></span></a>
      </div>
      <h2>Echte iPhone-widgets</h2>
      <p className="mute">Met de gratis app Scriptable staan de cijfers als echte widget op je beginscherm of vergrendelscherm. Stap 1: kopieer je eigen link. Die bevat een geheime sleutel, dus niet delen of in een chat plakken.</p>
      <button className="pill" onClick={copy} disabled={!data?.scriptUrl}>{copied ? "Gekopieerd" : data?.scriptUrl ? "Kopieer widget-link" : "Link volgt na inloggen"}</button>
      <ol className="mute" style={{ fontSize: 13, lineHeight: 1.5, margin: 0, paddingLeft: 20 }}>
        <li>Zet het script "Thuis-widget" in Scriptable en voer het één keer uit: het vraagt om de link en bewaart hem in je sleutelhanger.</li>
        <li>Beginscherm: houd ingedrukt › + › Scriptable › kies klein of middel › Voeg toe.</li>
        <li>Tik op de widget › Wijzig widget › Script: Thuis-widget, Parameter: zon, vertrek, euro, morgen, licht, week, werkweek of afval.</li>
      </ol>
    </main>
  );
}

function Gate() {
  const { auth, check } = useAuth();
  const id = useHash();
  const ok = auth && (!auth.required || auth.ok);
  const { data, err } = useWidgetData(Boolean(ok));
  const w = WIDGETS.find((x) => x.id === id);
  const h = useHuisData(Boolean(ok), id === "alle" ? ALLES.flat() : w ? [w.id] : []);
  const lijst = useRef(false); // deze keer via de lijst binnengekomen
  if (!w && id !== "alle") lijst.current = true;
  useEffect(() => { setTitle(w ? w.title : id === "alle" ? "Thuis" : "Widgets"); }, [w, id]);
  if (!auth) return <div className="login" />;
  if (auth.required && !auth.ok) return <Login onOk={check} />;
  if (id === "alle") {
    return (
      <main className="wg-grid">
        <Terug lijst={lijst.current} />
        {ALLES.map((x) => Array.isArray(x) ? <div key={x[0]} className="wg-paar">{x.map((y) => <Widget key={y} id={y} data={data} h={h} err={err} half />)}</div> : <Widget key={x} id={x} data={data} h={h} err={err} />)}
      </main>
    );
  }
  if (w) return <main className="wg-solo"><Terug lijst={lijst.current} /><Widget id={w.id} data={data} h={h} err={err} solo /></main>;
  return <Index data={data} />;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Gate />
  </StrictMode>,
);
