// Vaatwasser (Siemens via Home Connect): status, programma en starten
// nu · op de zon · in het goedkoopste uur. De machine moet "Remote Start" aan
// hebben (knop op de vaatwasser); dat moet elke keer opnieuw na het vullen.
// Starten gaat via script.vaatwasser_start in HA (packages/vaatwasser.yaml),
// met "start over x seconden" zodat de machine zelf wacht: ook als je app dicht is.
import { useMemo, useState } from "react";
import { Icon, P } from "../icons.jsx";
import { haService } from "../api.js";
import { DEVICES } from "../../../api/_lib/thuis-config.js";
import { priceHours } from "../derive.js";
import { euro, time } from "../format.js";

const DUUR_H = 3; // eco-programma duurt ~3-4 uur; we kijken naar de eerste 3 uur (verwarmen)
const VAAT = { ready: "Klaar voor gebruik", run: "Draait", pause: "Gepauzeerd", finished: "Klaar", inactive: "Uit", delayedstart: "Start later", actionrequired: "Actie nodig", error: "Storing" };
const key = (v) => String(v || "").split(".").pop().toLowerCase();
// "dishcare_dishwasher_program_eco_50" of "Dishcare.Dishwasher.Program.Eco50" → "Eco 50°"
const PROG = (p) => {
  const t = String(p || "").replace(/^.*program[._]/i, "").replace(/[._]/g, " ").replace(/([a-z])(\d)/gi, "$1 $2").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1).replace(/(\d+)$/, "$1°") : "";
};

// Beste starttijd in de komende 20 uur, per heel uur.
export function besteStart(d, mode, now = Date.now()) {
  const from = Math.ceil(now / 3600000) * 3600000, to = from + 20 * 3600000;
  if (mode === "zon") {
    const hrs = (d.forecast?.hours || []).map((h) => ({ t: Date.parse(h.t), v: h.w ?? 0 })).filter((h) => h.t >= from && h.t < to + DUUR_H * 3600000);
    let best = null;
    for (const h of hrs) {
      if (h.t >= to) break;
      const sum = hrs.filter((x) => x.t >= h.t && x.t < h.t + DUUR_H * 3600000).reduce((a, x) => a + x.v, 0);
      if (!best || sum > best.score) best = { t: h.t, score: sum };
    }
    const peak = Math.max(0, ...hrs.map((h) => h.v));
    return best && best.score > 0 ? { t: best.t, why: best.score / DUUR_H > peak * 0.5 ? "meeste zon in de 3 uur daarna" : "weinig zon verwacht, dit is het beste stuk" } : null;
  }
  if (mode === "goedkoop") {
    const hrs = priceHours(d).filter((h) => h.t >= from - 3600000 && h.t < to + DUUR_H * 3600000);
    let best = null;
    for (const h of hrs) {
      if (h.t < from || h.t >= to) continue;
      const w = hrs.filter((x) => x.t >= h.t && x.t < h.t + DUUR_H * 3600000);
      if (w.length < DUUR_H) continue;
      const avg = w.reduce((a, x) => a + x.price, 0) / w.length;
      if (!best || avg < best.avg) best = { t: h.t, avg };
    }
    return best ? { t: best.t, why: `gemiddeld ${euro(best.avg, 3)}/kWh EPEX over 3 uur` } : null;
  }
  return { t: now, why: "meteen" };
}

export default function Vaatwasser({ d }) {
  const live = d.live;
  const st = d.states || {};
  const state = live ? key(st[DEVICES.vaat.state]?.state) : "ready";
  const remote = live ? st[DEVICES.vaat.remote]?.state === "on" : true;
  const prog = live ? st[DEVICES.vaat.program]?.state : "dishcare_dishwasher_program_eco_50";
  const [mode, setMode] = useState("zon");
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const best = useMemo(() => besteStart(d, mode), [d.forecast, d.prices, mode]);
  const running = ["run", "delayedstart", "pause"].includes(state);

  const start = async () => {
    if (!best) return;
    setBusy(true); setErr(null);
    const wacht = Math.max(0, Math.round((best.t - Date.now()) / 1000));
    try {
      if (live) await haService("script", "turn_on", DEVICES.vaat.start, { wacht_s: wacht });
      setPlan(best.t);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 40, height: 40, borderRadius: 12, background: "color-mix(in srgb,var(--gas) 16%,transparent)", display: "grid", placeItems: "center", flex: "none" }}><Icon d={P.vaat} size={20} style={{ color: "var(--gas)" }} /></span>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <b style={{ fontSize: 16, fontWeight: 600 }}>Vaatwasser</b>
          <span className="mute" style={{ fontSize: 13 }}>{plan && !running ? `Start om ${time(plan)}` : VAAT[state] || state}{prog ? ` · ${PROG(prog)}` : ""}{live ? "" : " · voorbeeld"}</span>
        </div>
        <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 8px", borderRadius: 8, color: remote ? "var(--good)" : "var(--sun)", background: `color-mix(in srgb,${remote ? "var(--good)" : "var(--sun)"} 14%,transparent)` }}>{remote ? "Op afstand aan" : "Op afstand uit"}</span>
      </div>

      {!running && (
        <>
          <div className="seg" role="radiogroup" aria-label="Wanneer starten" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            {[["nu", "Nu"], ["zon", "Op zon"], ["goedkoop", "Goedkoopst"]].map(([k, l]) => (
              <button key={k} aria-pressed={mode === k} onClick={() => { setMode(k); setPlan(null); }}>{l}</button>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
            <span className="mute" style={{ fontSize: 13 }}>{best ? (mode === "nu" ? "Start meteen" : `Start ${new Date(best.t).toDateString() === new Date().toDateString() ? "vandaag" : "morgen"} · ${best.why}`) : "Geen verwachting of prijzen bekend"}</span>
            {best && mode !== "nu" && <span className="num" style={{ fontSize: 26, fontWeight: 500, letterSpacing: "-.03em" }}>{time(best.t)}</span>}
          </div>
          <button className="pill on" disabled={!remote || !best || busy} onClick={start} style={{ height: 44, opacity: !remote || !best ? 0.5 : 1 }}>
            {busy ? "Bezig…" : plan ? `Gepland: ${time(plan)} · opnieuw` : mode === "nu" ? "Nu starten" : `Start om ${best ? time(best.t) : "–"}`}
          </button>
          {!remote && <span style={{ fontSize: 12, color: "var(--sun)" }}>Druk eerst op de vaatwasser op Remote Start (het wifi-/afstandssymbool). Daarna kan de app hem starten.</span>}
        </>
      )}
      {err && <span style={{ fontSize: 12, color: "var(--bad)" }}>{err}</span>}
      <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>Het programma is wat je op de machine kiest. De vaatwasser wacht zelf tot de starttijd, ook als je app dicht is. Klaar? Dan krijg je een melding.</span>
    </div>
  );
}
