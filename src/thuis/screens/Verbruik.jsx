// Waar gaat je huisstroom heen: verbruik per (soort) apparaat, nu en per jaar in euro's.
// De auto staat er apart onder: daar valt niet op te besparen.
// De slimme meter meet alleen het hele huis. Daarom:
//   auto       laadpaal (of 0)
//   lampen     schatting uit helderheid × vermogen per lamp (zoals PowerCalc)
//   apparaten  meetstekker als die er is, anders een gemiddelde schatting
//   altijd aan opgezochte schatting van wat altijd aan staat (altijdaan.js), nooit meer dan de meter overlaat
//   overig     (woning + auto) − de rest (oven, kookplaat, pc, wasmachine, ketel die brandt…)
import { useEffect, useMemo, useState } from "react";
import { getJson } from "../api.js";
import { APPLIANCES, LAMP_W } from "../../../api/_lib/thuis-config.js";
import { tariffFor, zonWaarde, SALDERING_END } from "../../calc.js";
import { nf, euro, nlDate } from "../format.js";
import { useStekker } from "../stekker.js";
import { kleuren } from "../apparaatkleur.js";
import { altijdAan, LAMP_UIT } from "../altijdaan.js";
import { wisselt } from "../../../api/_lib/stekker.js";
import { sluipNu } from "../verbruik.js";
import { Q } from "../viz.jsx";
import Uitklap from "./Uitklap.jsx";

function lampW(l) {
  if (l.off || !l.onCount) return 0;
  const per = LAMP_W[l.id] ?? (l.id.startsWith("spots") ? LAMP_W.spot : LAMP_W[l.type] ?? 9);
  const bri = l.type === "plug" ? 100 : l.bri ?? 100;
  return l.onCount * per * Math.max(0.1, bri / 100);
}

// Welke er branden en hoe fel, want daar hangt de schatting van af.
function lampStand(l) {
  if (l.off || !l.onCount) return null;
  return [l.members?.length > 1 ? `${l.onCount} van ${l.members.length}` : null, l.type !== "plug" && l.bri != null ? `${l.bri}%` : null].filter(Boolean).join(", ") || null;
}

// Geleerd verbruik per apparaat (sprong in woningverbruik bij aan/uit), uit /api/thuis/leren.
function useLeren(live) {
  const [l, setL] = useState(null);
  useEffect(() => { if (live) getJson("/api/thuis/leren").then((r) => setL(r?.devices || null)).catch(() => {}); }, [live]);
  return l;
}

export function useBreakdown(d) {
  const leer = useLeren(d.energy.live);
  const st = useStekker(d), stekkerW = st.w, inStekker = stekkerW != null ? st.nu?.naam || "Meetstekker" : null;
  // Per jaar: het gemiddelde van de meting, nooit het vermogen van dit moment (een vriezer of pomp slaat aan en af).
  const inStekkerJaar = inStekker && !wisselt(inStekker) && st.app?.perJaar != null ? Math.round(st.app.perJaar) : null;
  // Staat altijd aan en is eerder gemeten (vriezer garage, of een eigen naam): blijft staan met zijn gemiddelde, ook als de stekker nu ergens anders zit.
  const eerder = JSON.stringify(st.demo && d.energy.live ? [] : [stekkerW == null && st.app, ...st.klaar].filter((a) => a && a.genoeg && a.perDag > 0 && a.altijd).map((a) => ({ naam: a.naam, w: Math.round((a.perDag * 1000) / 24), dagen: a.dagen })));
  const metingen = JSON.stringify(st.demo && d.energy.live ? [] : [stekkerW == null && st.app, ...st.klaar].filter(Boolean).map((a) => ({ naam: a.naam, genoeg: a.genoeg, perDag: a.perDag })));
  return useMemo(() => {
    const e = d.energy;
    const huis = (e.huis ?? 0) + (e.auto ?? 0); // hier tellen we alles achter de meter: woning + auto
    const parts = [];
    if (e.auto > 50) parts.push({ id: "auto", name: "Auto laden", w: e.auto, c: "var(--car)", how: e.q?.auto?.q || "gemeten" });
    // Lampen: één groep, uit te klappen per lamp. Heeft HA een vermogenssensor per lamp
    // (PowerCalc of echte meting), dan die; anders schatting uit helderheid.
    const devs = d.verbruikers || [];
    const lampDevs = devs.filter((x) => x.lamp);
    const lampKids = lampDevs.length
      ? lampDevs.map((x) => ({ id: x.id, name: x.name, w: x.w, how: x.how }))
      : d.lamps.map((l) => ({ id: l.id, name: l.name, w: Math.round(lampW(l)), how: "geschat", weg: l.off, extra: lampStand(l) }));
    // Wat uit staat luistert nog en telt dus ook mee; PowerCalc rekent dat zelf al.
    const uit = lampDevs.length ? 0 : d.lamps.reduce((n, l) => n + Math.max(0, (l.members || []).filter((m) => !m.off).length - (l.onCount || 0)), 0);
    const rust = Math.round(uit * LAMP_UIT);
    if (rust > 0) lampKids.push({ id: "stand-by", name: `Stand-by, ${uit} ${uit === 1 ? "lamp" : "lampen"} uit`, w: rust, how: "geschat" });
    const lw = lampKids.reduce((a, k) => a + k.w, 0);
    const brandt = lampDevs.length ? lampDevs.filter((k) => k.w > 0).length : d.lamps.reduce((n, l) => n + (l.onCount || 0), 0);
    const stil = lampKids.filter((k) => k.weg).length;
    parts.push({ id: "lampen", name: brandt ? `Lampen (${brandt} aan)` : rust > 0 ? "Lampen (alles uit)" : "Lampen", w: lw, ongeveer: !lampDevs.length, weg: stil > 0 && stil === d.lamps.length, sub: stil > 0 && stil < d.lamps.length ? `${stil} ${stil === 1 ? "lamp geeft" : "lampen geven"} nu geen stand door` : undefined, how: lampKids.some((k) => k.how === "gemeten") ? "gemeten" : "geschat", kids: lampKids.sort((a, b) => b.w - a.w) });
    // De meetstekker meet dit apparaat echt: de schatting ervan telt dan niet nog eens mee.
    if (inStekker) parts.push({ id: "stekker", name: inStekker, w: Math.round(stekkerW), how: "gemeten", gemJaar: inStekkerJaar, sub: wisselt(inStekker) ? "draait niet steeds, dus geen bedrag per jaar" : null });
    const vaste = JSON.parse(eerder);
    vaste.forEach((a) => parts.push({ id: `eerder-${a.naam}`, name: a.naam, w: a.w, how: "geschat", gemJaar: wisselt(a.naam) ? null : undefined, sub: `gemiddeld, uit ${nf(a.dagen, 1)} dagen meten${wisselt(a.naam) ? "; draait niet steeds, dus geen bedrag per jaar" : ""}` }));
    const gemeten = (inStekker || "").toLowerCase(), namen = [gemeten, ...vaste.map((a) => a.naam.toLowerCase())].filter((n) => !n.includes("garage"));
    for (const a of APPLIANCES) {
      if (a.name.toLowerCase().split(" en ").some((n) => namen.some((g) => g.startsWith(n)))) continue;
      const m = d.meters?.[a.id];
      if (m != null) parts.push({ id: a.id, name: a.name, w: m, how: "gemeten" });
      else if (a.est) parts.push({ id: a.id, name: a.name, w: a.est, how: "geschat" });
    }
    devs.filter((x) => !x.lamp && !(x.kind && gemeten.startsWith(x.kind))).forEach((x) => {
      const g = leer?.[x.id];
      const learned = g?.ok && x.w > 0; // aan, en we hebben een betrouwbare sprong geleerd
      parts.push({ id: x.id, name: x.name.replace(/\s*\([A-Z0-9-]{8,}\)$/, ""), w: learned ? g.w : x.w, how: learned ? "afgeleid" : x.how, auto: !!x.kind, weg: x.weg, kwh: g?.ok ? g.kwhPerRun : x.demoKwh,
        sub: g?.ok ? `geleerd uit ${g.runs}× aan · ~${nf(g.w)} W, ${nf(g.kwhPerRun, 1)} kWh per keer` : g?.runs ? `${g.runs}× aan gezien, te klein om uit de meter te halen` : x.demoSub || null });
    });
    const known = parts.reduce((a, p) => a + p.w, 0);
    // Wat altijd aan staat en niet gemeten is: een opgezochte schatting, uit te klappen per apparaat.
    const vast = e.huis == null ? null : altijdAan({ over: huis - known, staatEr: parts.map((p) => p.name), gemeten: JSON.parse(metingen), laadt: e.auto > 50, brandt: d.ketel === true });
    const ketel = vast?.delen.find((x) => x.brandt), rest = vast ? vast.delen.filter((x) => x !== ketel) : [];
    const kw = ketel?.nu ?? 0, vw = rest.reduce((a, x) => a + x.nu, 0);
    if (kw >= 1) parts.push({ id: "ketel", name: "Cv-ketel (brandt)", w: kw, how: "geschat", gemJaar: null, sub: "gasmeter liep net; draait niet steeds, dus geen bedrag per jaar" });
    if (vw >= 1) parts.push({ id: "vast", name: "Altijd aan, geschat", w: vw, how: "geschat", gemJaar: rest.reduce((a, x) => a + x.w, 0) * 8.76, sub: vast.minder ? "de meter laat nu minder over, dus verlaagd" : null,
      kids: rest.map((x) => ({ id: x.id, name: x.naam, w: x.nu, how: "geschat", jaar: x.w * 8.76, meting: x.meting })) });
    const overig = Math.max(0, huis - known - vw - kw);
    parts.push({ id: "overig", name: "Overig", w: overig, c: "var(--bar)", how: "berekend", sub: vw >= 1 && overig >= 1 ? d.ketel == null ? "nog onbekend, bijv. de ketel als hij brandt" : "nog onbekend" : null });
    // Zonder Home Assistant is alles een voorbeeld: zeg dat dan ook.
    const eigen = parts.filter((p) => !p.c), tint = kleuren(eigen.map((p) => p.name));
    eigen.forEach((p, i) => { p.c = tint[i]; p.ongeveer = p.how === "geschat"; });
    const out = e.live ? parts : parts.map((p) => ({ ...p, how: "demo" }));
    return { huis: Math.max(huis, known + vw + kw), parts: out, live: e.live };
  }, [d.energy, d.lamps, d.meters, d.verbruikers, d.ketel, leer, stekkerW, inStekker, inStekkerJaar, eerder, metingen]);
}

export default function Verbruik({ d, sluip }) {
  const b = useBreakdown(d);
  const [open, setOpen] = useState({ vast: true }); // de lampen klappen pas uit na een tik
  const t = tariffFor(d.settings?.tariffs, nlDate());
  const perJaar = (w) => (t?.stroom != null ? (w / 1000) * 8760 * t.stroom : null);
  const auto = b.parts.find((p) => p.id === "auto");
  const thuis = b.parts.filter((p) => p.id !== "auto").sort((x, y) => (x.id === "overig") - (y.id === "overig") || y.w - x.w); // balk en lijst in dezelfde volgorde
  const total = Math.max(1, thuis.reduce((a, p) => a + p.w, 0));
  const meter = b.live ? d.energy.huis : total, teveel = Math.round(total - Math.max(1, meter ?? 0)); // de meter is het echte totaal; schattingen kunnen er samen boven uitkomen
  const meest = thuis.filter((p) => p.id !== "overig" && p.id !== "vast").reduce((m, p) => (!m || p.w > m.w ? p : m), null);
  const nacht = sluip ? sluipNu(sluip.dagen, sluip.vanaf) : null;
  const lampen = b.parts.find((p) => p.id === "lampen");
  const koel = b.parts.find((p) => p.id === "koel");

  // Tips met jouw tarieven; alleen wat echt iets oplevert.
  const tips = [];
  if (koel?.how === "geschat")
    tips.push({ t: "Meet je koelkast en vriezer", s: `Nu geschat op ~${koel.w} W gemiddeld (≈ ${euro(perJaar(koel.w) || 0, 0)} per jaar). Een oude vriezer kan het dubbele zijn: zet de meetstekker er een week tussen.` });
  const t27 = tariffFor(d.settings?.tariffs, nlDate() < SALDERING_END ? SALDERING_END : nlDate()), terug27 = zonWaarde(t27, SALDERING_END);
  if (t27?.stroom != null && terug27 != null)
    tips.push({ t: "Vanaf 2027: verbruik op zonuren", s: `Elke kWh die je zelf gebruikt is dan ${euro(t27.stroom - terug27)} waard. Wasmachine, droger en vaatwasser overdag: ~250 kWh per jaar ≈ ${euro(250 * (t27.stroom - terug27), 0)}.` });
  tips.push(nacht != null
    ? { t: `Altijd aan: ${nf(nacht)} W`, s: `Dat is het laagste uur van de nacht${perJaar(nacht) != null ? ` en kost ${euro(perJaar(nacht), 0)} per jaar` : ""}. Loop 's avonds langs wat nog aan staat: elke 10 W minder scheelt ${euro(perJaar(10) ?? 25, 0)} per jaar.` }
    : { t: "Sluipverbruik 's nachts", s: `Alles wat 's nachts aan blijft staan, kost per 10 W ${euro(perJaar(10) ?? 25, 0)} per jaar. Na 3 gemeten nachten zie je hier je echte nachtminimum.` });
  if (lampen && lampen.w > 60)
    tips.push({ t: "Lampen", s: `Er brandt nu ~${nf(lampen.w)} W aan lampen. Een scène op 60% in plaats van 100% scheelt ongeveer 40%.` });

  if (d.energy.huis == null) return <Uitklap titel="Nu in huis" sub="Geen meting"><p className="note">Zodra de stroommeter weer iets doorgeeft, staat hier wat er nu verbruikt wordt.</p></Uitklap>;
  return (
    <>
      <Uitklap titel="Nu in huis" sub={`${nf(meter)} W${meest?.w > 0 ? `, het meest: ${meest.name.replace(/ \(.*/, "").toLowerCase()}` : ""}${b.live ? "" : " · voorbeeld"}`}>
        <div className="vs" role="img" aria-label="Verbruik per soort apparaat">
          {thuis.filter((p) => p.w > 0).map((p) => (
            <span key={p.id} title={`${p.name}: ${nf(p.w)} W`} style={{ flex: `${p.w} 1 0`, "--k": p.c }} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {thuis.map((p) => (
            <div key={p.id}>
              <div className="row" style={{ padding: "9px 0", gap: 10, opacity: p.w > 0 || p.id === "overig" ? 1 : 0.55, cursor: p.kids ? "pointer" : undefined }} onClick={p.kids ? () => setOpen({ ...open, [p.id]: !open[p.id] }) : undefined}>
                <span style={{ width: 11, height: 11, borderRadius: 4, background: p.c, flex: "none" }} />
                <span style={{ flex: 1, fontSize: 16, fontWeight: 500, minWidth: 0, overflowWrap: "anywhere" }}>
                  <span className={`qd q-${p.how}`} title={p.how} style={{ marginRight: 6, verticalAlign: "middle" }} />{p.name}{p.kids && <span className="mute" style={{ fontSize: 12 }}> {open[p.id] ? "▴" : "▾"}</span>}
                </span>
                <span className="num" style={{ fontSize: 16, minWidth: 64, textAlign: "right" }}>{p.w > 0 || p.id === "overig" ? `${p.ongeveer ? "±" : ""}${nf(p.w)} W` : p.weg ? "onbekend" : "uit"}</span>
                <span className="num mute" style={{ fontSize: 14, width: 70, textAlign: "right" }}>{p.auto ? (p.kwh != null && t?.stroom != null ? `${euro(p.kwh * t.stroom)}/keer` : "") : p.gemJaar !== undefined ? (p.gemJaar != null && t?.stroom != null ? `${euro(p.gemJaar * t.stroom, 0)}/jr` : "") : p.w > 0 && perJaar(p.w) != null ? `${euro(perJaar(p.w), 0)}/jr` : ""}</span>
              </div>
              {p.weg && <div className="mute" style={{ fontSize: 11.5, margin: "-6px 0 6px 20px" }}>geen verbinding met Home Assistant, dus niet te zien of hij aan staat</div>}
              {p.sub && <div className="mute" style={{ fontSize: 11.5, margin: "-6px 0 6px 20px" }}>{p.sub}</div>}
              {p.kids && open[p.id] && (
                <div style={{ display: "flex", flexDirection: "column", padding: "0 0 8px 20px", gap: 2 }}>
                  {p.kids.map((k) => (
                    <div key={k.id} className="row" style={{ padding: "4px 0", gap: 10, fontSize: 14, opacity: k.w > 0 ? 1 : 0.5 }}>
                      <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><span className={`qd q-${b.live ? k.how : "demo"}`} style={{ marginRight: 6, verticalAlign: "middle" }} />{k.name}{k.meting && <span className="mute"> · gemeten gemiddelde</span>}{k.extra && <span className="mute"> · {k.extra}</span>}</span>
                      <span className="num" style={{ width: 64, textAlign: "right" }}>{k.w > 0 ? `${k.how === "geschat" ? "±" : ""}${nf(k.w)} W` : k.weg ? "onbekend" : "uit"}</span>
                      <span className="num mute" style={{ width: 70, textAlign: "right" }}>{k.jaar != null && t?.stroom != null ? `${euro(k.jaar * t.stroom, 0)}/jr` : ""}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {teveel >= 5 && <p className="note">De regels zijn samen {nf(teveel)} W meer dan je slimme meter meet. Wat geschat is, gebruikt nu dus minder.</p>}
        {auto && <div className="va-rij"><span><i style={{ background: "var(--car)" }} />Auto laadt<small>telt niet mee, wordt vergoed</small></span><b className="num">{nf(auto.w)} W</b><Q q={b.live ? auto.how : "demo"} /></div>}
        <div className="nk-legend" style={{ justifyContent: "flex-start" }}>{["gemeten", "afgeleid", "berekend", "geschat", ...(d.live ? [] : ["demo"])].map((k) => <span key={k}><span className={`qd q-${k}`} />{k === "demo" ? "voorbeeld" : k}</span>)}</div>
        <details className="va-uitleg">
          <summary>Hoe weet de app dit?</summary>
          <p className="note">Je slimme meter ziet alleen het totaal. Lampen schat de app uit de helderheid, plus 0,35 W voor elke slimme lamp die uit staat. Tv, Roomba, vaatwasser en kookplaat schat de app uit hun stand, tot hij van een groot apparaat heeft geleerd hoeveel je huisverbruik springt als het aan gaat ("afgeleid"). Alles met een eigen vermogensmeting in Home Assistant verschijnt hier vanzelf. Wat altijd aan staat en eerder aan de meetstekker hing, telt mee met zijn gemiddelde (±); een vriezer of pomp slaat aan en af, dus op dit moment kan het meer of minder zijn. "Altijd aan, geschat" is opgezocht per soort apparaat, niet bij jou gemeten. Meet je zo'n regel met de meetstekker, dan komt je eigen meting ervoor in de plaats. De schattingen zijn samen nooit meer dan wat de meter overlaat. De rest is Overig: wat de app niet kent, zoals de oven. Of de cv-ketel brandt, leidt de app af uit de gasmeter, een paar minuten later; hoeveel stroom hij dan gebruikt is geschat uit de handleiding. "/jr" is wat het kost als het een jaar zo zou blijven; bij de meetstekker is dat het gemiddelde van de meting, vanaf 1 dag.</p>
        </details>
      </Uitklap>

      <Uitklap titel="Hier kun je op besparen" sub={tips[0].t}>
        {tips.map((x) => (
          <div key={x.t} style={{ display: "flex", flexDirection: "column", gap: 3, padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <b style={{ fontSize: 16, fontWeight: 600 }}>{x.t}</b>
            <span className="mute" style={{ fontSize: 15, lineHeight: 1.4 }}>{x.s}</span>
          </div>
        ))}
      </Uitklap>
    </>
  );
}
