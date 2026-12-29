// Losse widgets van de Thuis-app: /thuis/w.html#agenda, #auto, #huis, #zonweek, #doelen, #maand, #aan, #zon, #vertrek, #euro, #morgen, #licht, #week, #werkweek, #afval, #alle, #wissel (iPad).
// Eén pagina per widget, zodat je hem los op je iPhone-beginscherm zet of als klein venster op de pc opent.
// Zon, vertrek en afval komen uit /api/thuis/widget (dezelfde bron als de Scriptable-widgets), het huis uit huisdata.js.
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../thuis.css";
import "./widget.css";
import Login, { useAuth } from "../Login.jsx";
import { WIDGETS, ALLES, ALLES_GROOT, Tegels, Widget, VAN_WIDGET } from "./Widgets.jsx";
import { OP_BEGINSCHERM, NaarSafari, Kopieer } from "./Safari.jsx";
import Wissel, { useWissel, wisselTegels } from "./Wissel.jsx";
import { useHuisData } from "./huisdata.js";
import { BEWAARD } from "../werkweek.js";
import { pasToe } from "../thema.js";
import { volgNieuweVersie } from "../nieuweVersie.js";
import ThemaKeuze from "../ThemaKeuze.jsx";

pasToe();
volgNieuweVersie();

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

// iPad (of een groot venster op de pc): alle tegels samen vullen het scherm, met meer inhoud per tegel.
const grootMq = window.matchMedia("(min-width: 760px) and (min-height: 700px)");
function useGroot() {
  const [groot, setGroot] = useState(grootMq.matches);
  useEffect(() => {
    const f = () => setGroot(grootMq.matches);
    grootMq.addEventListener("change", f);
    return () => grootMq.removeEventListener("change", f);
  }, []);
  return groot;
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

// Licht of donker kiezen. Zelf een knop, want een widget los op het beginscherm deelt zijn opslag niet met de app.
function Weergave() {
  const [open, setOpen] = useState(false), ref = useRef();
  useEffect(() => { if (open) ref.current.showModal(); }, [open]);
  return (
    <>
      <button className="wg-terug wg-thema" onClick={() => setOpen(true)} aria-label="Licht of donker">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></svg>
      </button>
      {open && (
        <dialog ref={ref} className="wg-venster" aria-label="Licht of donker" onClose={() => setOpen(false)} onClick={(e) => e.target === ref.current && ref.current.close()}>
          <div className="wg-vin">
            <header><b>Licht of donker</b><button className="pill on" onClick={() => ref.current.close()}>Klaar</button></header>
            <ThemaKeuze />
          </div>
        </dialog>
      )}
    </>
  );
}

const ALLES_LINK = { id: "alle", title: "Alles op één scherm", sub: "Alle tegels samen, ook handig naast je werk op de pc", emoji: "▦" };

const WISSEL_LINK = { id: "wissel", title: "Widgets laten wisselen", sub: "Eén widget tegelijk, om de paar minuten een andere", emoji: "⇄" };

// Overzicht (#) en uitleg: welke widgets er zijn, hoe je ze los zet, en de Scriptable-link.
function Index({ data, groot }) {
  const [copied, setCopied] = useState(false);
  const copy = () => data?.scriptUrl && navigator.clipboard?.writeText(data.scriptUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); });
  return (
    <main className="wg-index">
      <Terug naar="#instellingen" />
      <h1>Widgets</h1>
      <p className="mute">Tik er een aan om hem te bekijken. Op de pc open je hem in een klein venster (Chrome/Edge: ⋮ › Opslaan en delen › Pagina als app installeren).</p>
      <h2>Los op je beginscherm</h2>
      <ol className="mute wg-stappen">
        {OP_BEGINSCHERM ? <li>Tik hieronder op Safari naast de widget die je wilt.</li> : <li>Open deze pagina in Safari en tik op de widget die je wilt.</li>}
        <li>Log in als Safari daarom vraagt.</li>
        <li>Tik op Delen (soms onder ···) › Zet op beginscherm › Voeg toe.</li>
      </ol>
      {OP_BEGINSCHERM && <p className="mute">Opent Safari niet? Tik op de widget zelf en kies onderaan Kopieer link.</p>}
      <div className="wg-list">
        {[ALLES_LINK, ...(groot ? [WISSEL_LINK] : []), ...WIDGETS.filter((w) => !w.ipad)].map((w) => (
          <div key={w.id} className="wg-link">
            <a href={`#${w.id}`}>
              <span className="wg-link-ico" style={{ color: w.color }}>{w.emoji}</span>
              <span><b>{w.title}</b><br /><span className="mute">{w.sub}</span></span>
            </a>
            {OP_BEGINSCHERM && <NaarSafari id={w.id} titel={w.title} />}
          </div>
        ))}
      </div>
      <h2>Licht of donker</h2>
      <ThemaKeuze />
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
  const hash = useHash(), groot = useGroot();
  const id = hash === "wissel" && !groot ? "alle" : hash; // wisselen is voor de iPad
  const [wissel, zetWissel] = useWissel();
  const ok = auth && (!auth.required || auth.ok);
  const { data, err } = useWidgetData(Boolean(ok));
  const w = WIDGETS.find((x) => x.id === id);
  const h = useHuisData(Boolean(ok), id === "wissel" ? wisselTegels(wissel) : id === "alle" ? (groot ? ALLES_GROOT : ALLES).flat() : w ? [w.id] : []);
  const lijst = useRef(false); // deze keer via de lijst binnengekomen
  if (!w && !["alle", "wissel"].includes(id)) lijst.current = true;
  useEffect(() => { setTitle(w ? w.title : ["alle", "wissel"].includes(id) ? "Thuis" : "Widgets"); }, [w, id]);
  if (!auth) return <div className="login" />;
  if (auth.required && !auth.ok) return <Login onOk={check} />;
  // Alleen via de lijst: een widget die al los op het beginscherm staat, heeft deze knoppen niet nodig.
  const los = OP_BEGINSCHERM && lijst.current && <div className="wg-los"><NaarSafari id={id} titel={w?.title || ALLES_LINK.title}>Open in Safari</NaarSafari><Kopieer key={id} id={id} /></div>;
  if (id === "wissel") return <Wissel conf={wissel} zet={zetWissel} data={data} h={h} err={err} />;
  if (id === "alle") {
    return (
      <main className={`wg-grid${groot ? " groot" : ""}`}>
        <Terug lijst={lijst.current} />
        <Weergave />
        {groot && <a className="wg-terug ws-start" href="#wissel">Wisselen</a>}
        <Tegels lijst={groot ? ALLES_GROOT : ALLES} data={data} h={h} err={err} groot={groot} />
        {los}
      </main>
    );
  }
  if (w) return <main className="wg-solo"><Terug lijst={lijst.current} /><Weergave /><Widget id={w.id} data={data} h={h} err={err} solo />{los}</main>;
  return <Index data={data} groot={groot} />;
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Gate />
  </StrictMode>,
);
