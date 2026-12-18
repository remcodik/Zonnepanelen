// Waar gaat je stroom heen: verbruik per (soort) apparaat, nu en per jaar in euro's.
// De slimme meter meet alleen het hele huis. Daarom:
//   auto       laadpaal (of 0)
//   lampen     schatting uit helderheid × vermogen per lamp (zoals PowerCalc)
//   apparaten  meetstekker als die er is, anders een gemiddelde schatting
//   overig     (woning + auto) − de rest (oven, kookplaat, pc, wasmachine, sluipverbruik…)
import { useMemo } from "react";
import { APPLIANCES, LAMP_W } from "../../../api/_lib/thuis-config.js";
import { tariffFor } from "../../calc.js";
import { nf, euro, nlDate } from "../format.js";
import { Q } from "../viz.jsx";

function lampW(l) {
  if (l.off || !l.onCount) return 0;
  const per = LAMP_W[l.id] ?? (l.id.startsWith("spots") ? LAMP_W.spot : LAMP_W[l.type] ?? 9);
  const bri = l.type === "plug" ? 100 : l.bri ?? 100;
  return l.onCount * per * Math.max(0.1, bri / 100);
}

export function useBreakdown(d) {
  return useMemo(() => {
    const e = d.energy;
    const huis = (e.huis ?? 0) + (e.auto ?? 0); // hier tellen we alles achter de meter: woning + auto
    const parts = [];
    if (e.auto > 50) parts.push({ id: "auto", name: "Auto laden", w: e.auto, c: "var(--car)", how: e.q?.auto?.q || "gemeten" });
    const lw = d.lamps.reduce((a, l) => a + lampW(l), 0);
    parts.push({ id: "lampen", name: "Lampen", w: lw, c: "#FFB866", how: "geschat" });
    for (const a of APPLIANCES) {
      const m = d.meters?.[a.id];
      if (m != null) parts.push({ id: a.id, name: a.name, w: m, c: a.c, how: "gemeten" });
      else if (a.est) parts.push({ id: a.id, name: a.name, w: a.est, c: a.c, how: "geschat" });
    }
    const known = parts.reduce((a, p) => a + p.w, 0);
    const overig = Math.max(0, huis - known);
    parts.push({ id: "overig", name: "Overig", w: overig, c: "var(--bar)", how: "berekend" });
    // Zonder Home Assistant is alles een voorbeeld: zeg dat dan ook.
    const out = e.live ? parts : parts.map((p) => ({ ...p, how: "demo" }));
    return { huis: Math.max(huis, known), parts: out, live: e.live };
  }, [d.energy, d.lamps, d.meters]);
}

export default function Verbruik({ d }) {
  const b = useBreakdown(d);
  const t = tariffFor(d.settings?.tariffs, nlDate());
  const perJaar = (w) => (t?.stroom != null ? (w / 1000) * 8760 * t.stroom : null);
  const total = Math.max(1, b.parts.reduce((a, p) => a + p.w, 0));
  const lampen = b.parts.find((p) => p.id === "lampen");
  const koel = b.parts.find((p) => p.id === "koel");

  // Tips met jouw tarieven; alleen wat echt iets oplevert.
  const tips = [];
  if (koel?.how === "geschat")
    tips.push({ t: "Meet je koelkast en vriezer", s: `Nu geschat op ~${koel.w} W gemiddeld (≈ ${euro(perJaar(koel.w) || 0, 0)} per jaar). Een oude vriezer kan het dubbele zijn: een meetstekker (~€35) laat het in een week zien.` });
  if (t?.stroom != null && t?.terug != null)
    tips.push({ t: "Vanaf 2027: verbruik op zonuren", s: `Elke kWh die je zelf gebruikt is dan ${euro(t.stroom - t.terug)} waard. Wasmachine, droger en vaatwasser overdag: ~250 kWh per jaar ≈ ${euro(250 * (t.stroom - t.terug), 0)}.` });
  tips.push({ t: "Sluipverbruik 's nachts", s: `Alles wat 's nachts aan blijft staan, kost per 10 W ${t?.stroom != null ? `${euro(perJaar(10), 0)}` : "≈ €25"} per jaar. Zodra HomeWizard via Home Assistant meet, zie je hier je echte nachtminimum.` });
  if (lampen && lampen.w > 60)
    tips.push({ t: "Lampen", s: `Er brandt nu ~${nf(lampen.w)} W aan lampen. Een scène op 60% in plaats van 100% scheelt ongeveer 40%.` });

  return (
    <>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span className="mute" style={{ fontSize: 12 }}>Waar gaat je stroom nu heen</span>
          <span className="num" style={{ fontSize: 13 }}>{nf(b.huis)} W woning + auto</span>
        </div>
        <div style={{ display: "flex", height: 22, borderRadius: 11, overflow: "hidden", background: "var(--chip)" }} role="img" aria-label="Verbruik per soort apparaat">
          {b.parts.filter((p) => p.w > 0).map((p) => (
            <span key={p.id} title={`${p.name}: ${nf(p.w)} W`} style={{ width: `${(p.w / total) * 100}%`, background: p.c, borderRight: "2px solid var(--card)" }} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {b.parts.map((p) => (
            <div key={p.id} className="row" style={{ padding: "9px 0", gap: 10 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: p.c, flex: "none" }} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 500, minWidth: 0 }}>{p.name} <Q q={p.how} /></span>
              <span className="num" style={{ fontSize: 14, width: 64, textAlign: "right" }}>{nf(p.w)} W</span>
              <span className="num mute" style={{ fontSize: 12, width: 70, textAlign: "right" }}>{p.id === "auto" ? "vergoed" : perJaar(p.w) != null ? `${euro(perJaar(p.w), 0)}/jr` : ""}</span>
            </div>
          ))}
        </div>
        <p className="note">
          {b.live ? "" : "Voorbeeld tot Home Assistant meet. "}Je slimme meter ziet alleen het totaal. Lampen schat de app uit helderheid, apparaten met een meetstekker worden echt gemeten, de rest is "Overig". €/jr = als het een jaar zo bleef.
        </p>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span className="mute" style={{ fontSize: 12, marginBottom: 6 }}>Besparen met jouw tarieven</span>
        {tips.map((x) => (
          <div key={x.t} style={{ display: "flex", flexDirection: "column", gap: 3, padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <b style={{ fontSize: 14, fontWeight: 600 }}>{x.t}</b>
            <span className="mute" style={{ fontSize: 13, lineHeight: 1.45 }}>{x.s}</span>
          </div>
        ))}
      </div>
    </>
  );
}
