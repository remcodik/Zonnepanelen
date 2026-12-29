// iPad: widgets schermvullend, die om de zoveel minuten wisselen (w.html#wissel). Vegen = vorige of volgende,
// tik = Dag in de Thuis-app om te bedienen. Na 90 s zonder tik gaat de app vanzelf hierheen terug (Horizon.jsx).
// De keuze staat op het toestel zelf: elke iPad kan iets anders tonen.
import { useEffect, useRef, useState } from "react";
import ThemaKeuze from "../ThemaKeuze.jsx";
import { WIDGETS, ALLES_GROOT, Tegels, Widget, VAN_WIDGET } from "./Widgets.jsx";

const KEY = "thuis:wissel", MIN = 60000;
export const MINUTEN = [1, 2, 5, 10, 15, 30];
const KEUZE = [{ id: "alle", title: "Alles op één scherm" }, ...WIDGETS];
const NAAM = Object.fromEntries(KEUZE.map((w) => [w.id, w.title]));
const BEGIN = { min: 5, ids: ["alle", "agenda", "stroom", "zonweek", "maand"] };

function lees() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY)) || {};
    const ids = KEUZE.map((w) => w.id).filter((id) => c.ids?.includes(id));
    return { min: MINUTEN.includes(c.min) ? c.min : BEGIN.min, ids: ids.length ? ids : BEGIN.ids };
  } catch { return BEGIN; }
}
export function useWissel() {
  const [conf, zet] = useState(lees);
  return [conf, (deel) => { const c = { ...conf, ...deel }; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* vol of geblokkeerd: geldt dan tot je de pagina sluit */ } zet(c); }];
}
// Welke tegels gegevens nodig hebben (huisdata.js).
export const wisselTegels = (conf) => [...new Set(conf.ids.flatMap((id) => (id === "alle" ? ALLES_GROOT.flat() : [id])))];

// Houdt het scherm aan waar de browser dat kan; anders geldt Automatisch slot van de iPad.
function useSchermAan() {
  useEffect(() => {
    let slot = null, weg = false;
    const vraag = () => {
      if (document.visibilityState !== "visible" || (slot && !slot.released)) return;
      navigator.wakeLock?.request("screen").then((s) => { if (weg) s.release(); else slot = s; }).catch(() => {});
    };
    vraag();
    document.addEventListener("visibilitychange", vraag);
    window.addEventListener("pointerdown", vraag); // sommige versies willen eerst een tik
    return () => { weg = true; slot?.release().catch(() => {}); document.removeEventListener("visibilitychange", vraag); window.removeEventListener("pointerdown", vraag); };
  }, []);
}

const SCHUIVEN = "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4";

export default function Wissel({ conf, zet, data, h, err }) {
  const n = conf.ids.length;
  const [pos, setPos] = useState(0); // loopt door, ook onder nul; de widget is pos modulo n
  const [sleep, setSleep] = useState(null); // hoeveel px de vinger het beeld verschoof, null = los
  const [open, setOpen] = useState(false);
  const vinger = useRef(null), geveegd = useRef(false);
  const nr = (p) => ((p % n) + n) % n;
  useSchermAan();

  useEffect(() => {
    if (open || n < 2 || sleep != null) return;
    const t = setTimeout(() => setPos((p) => p + 1), conf.min * MIN);
    return () => clearTimeout(t);
  }, [pos, open, n, conf.min, sleep != null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const f = (e) => { if (!open && n > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) setPos((p) => p + (e.key === "ArrowRight" ? 1 : -1)); };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [open, n]);

  const neer = (e) => { if (!e.isPrimary) return; geveegd.current = false; vinger.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp }; };
  const beweeg = (e) => {
    const v = vinger.current;
    if (v?.id !== e.pointerId) return;
    const dx = e.clientX - v.x;
    if (!geveegd.current && Math.abs(dx) < 10) return;
    if (!geveegd.current) { geveegd.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
    setSleep(n > 1 ? dx : dx / 6);
  };
  const los = (e) => {
    const v = vinger.current;
    if (v?.id !== e.pointerId) return;
    vinger.current = null;
    const dx = e.clientX - v.x, snel = Math.abs(dx) / Math.max(1, e.timeStamp - v.t) > 0.4;
    setSleep(null);
    if (e.type === "pointerup" && geveegd.current && n > 1 && (snel ? Math.abs(dx) > 30 : Math.abs(dx) > window.innerWidth / 4)) setPos((p) => p - Math.sign(dx));
  };
  const naarDag = () => {
    if (geveegd.current) { geveegd.current = false; return; }
    sessionStorage.setItem(VAN_WIDGET, "wissel");
    location.href = "/thuis/#nu";
  };

  return (
    <main className="ws">
      <header className="ws-balk">
        <a className="wg-terug" href="#alle"><span>Stop</span></a>
        <div className="ws-stip" role="group" aria-label="Kies een widget">
          {n > 1 && conf.ids.map((id, i) => <button key={id} aria-label={NAAM[id]} aria-current={i === nr(pos)} onClick={() => setPos((p) => p + i - nr(p))} />)}
        </div>
        <button className="wg-terug ws-stel" onClick={() => setOpen(true)} aria-label="Wisselen instellen">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d={SCHUIVEN} /></svg>
        </button>
      </header>
      <div className="ws-beeld" onPointerDown={neer} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los} onClick={naarDag}>
        {(n > 1 ? [pos - 1, pos, pos + 1] : [pos]).map((p) => {
          const id = conf.ids[nr(p)];
          return (
            <div key={p} className={`ws-blad${sleep != null ? " vast" : ""}`} inert={p !== pos} style={{ transform: `translate3d(calc(${(p - pos) * 100}% + ${sleep || 0}px),0,0)` }}>
              {id === "alle" ? <div className="wg-grid groot ws-alles"><Tegels lijst={ALLES_GROOT} data={data} h={h} err={err} groot /></div>
                : <Widget id={id} data={data} h={h} err={err} solo />}
            </div>
          );
        })}
      </div>
      {open && <Instellen conf={conf} zet={(d) => { zet(d); if (d.ids) setPos(0); }} onClose={() => setOpen(false)} />}
    </main>
  );
}

function Instellen({ conf, zet, onClose }) {
  const ref = useRef();
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);
  const kies = (id) => zet({ ids: KEUZE.map((w) => w.id).filter((x) => (x === id ? !conf.ids.includes(x) : conf.ids.includes(x))) });
  return (
    <dialog ref={ref} className="wg-venster" aria-label="Wisselen instellen" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="wg-vin">
        <header><b>Wisselen</b><button className="pill on" onClick={() => ref.current.close()}>Klaar</button></header>
        <p className="note">Volgende widget na zoveel minuten</p>
        <div className="seg" role="group" aria-label="Minuten per widget" style={{ gridTemplateColumns: `repeat(${MINUTEN.length},minmax(0,1fr))` }}>
          {MINUTEN.map((m) => <button key={m} aria-pressed={m === conf.min} onClick={() => zet({ min: m })}>{m}</button>)}
        </div>
        <p className="note">Welke widgets doen mee</p>
        <div className="ws-keuze">
          {KEUZE.map((w) => { const aan = conf.ids.includes(w.id); return <label key={w.id}><input type="checkbox" checked={aan} disabled={aan && conf.ids.length === 1} onChange={() => kies(w.id)} />{w.title}</label>; })}
        </div>
        <p className="note">Licht of donker</p>
        <ThemaKeuze />
        <p className="note">Veeg voor de vorige of volgende. Tik op het beeld om je huis te bedienen; na 90 seconden zonder tik begint het wisselen weer. Gaat het scherm uit? Zet op de iPad Automatisch slot op Nooit.</p>
      </div>
    </dialog>
  );
}
