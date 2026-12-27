// Inzicht > Verbanden: zon tegen verbruik, gas tegen buitentemperatuur, sluipverbruik, laden op zon en
// kosten per maand. Elke kaart rekent met eigen metingen zodra er genoeg zijn; tot dan een voorbeeld,
// en dat staat erbij.
import { useMemo } from "react";
import { BeforeAfter, Q, mooi } from "../viz.jsx";
import Uitklap from "./Uitklap.jsx";
import { nf, euro, nlDate } from "../format.js";
import { tariffFor, zonWaarde } from "../../calc.js";
import { profiel } from "../../../api/_lib/verbruik.js";
import { som, sluipNu, voorbeeld, huisKosten } from "../verbruik.js";

const MND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const maandNaam = (ym) => `${MND[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;

// Ingeklapt staat de conclusie al onder de titel; open volgt de grafiek.
function Blok({ titel, kop, wat, echt, nodig, open, children }) {
  return (
    <Uitklap titel={titel} sub={<>{kop}{echt ? "" : " · voorbeeld"}</>} open={open} stil>
      <p className="note">{wat}{echt ? "" : ` ${nodig}`}</p>
      {children}
    </Uitklap>
  );
}

// Kiest de eigen metingen als `genoeg` waar is, anders het voorbeeld.
const kies = (v, vb, genoeg) => (v && genoeg(v) ? [v, true] : [vb(), false]);
const vol = (v) => v.dagen.filter((d) => d.vol);

function ZonVerbruik({ v, vb }) {
  const [x, echt] = kies(v, vb, (y) => vol(y).length >= 3 && y.profiel);
  const dagen = vol(x).slice(-28), zon = som(dagen, (d) => d.zon), huis = som(dagen, (d) => d.huis), auto = som(dagen, (d) => d.auto);
  const eigen = som(dagen, (d) => d.huisZon + d.autoZon), huisZon = som(dagen, (d) => d.huisZon);
  const pct = (a, b) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
  const p = x.profiel || profiel([]);
  const top = Math.max(0.5, ...p.map((h) => Math.max(h.zon, h.huis + h.auto))) * 1.05;
  const X = (h) => ((h / 23) * 318).toFixed(1), Y = (k) => (130 - (k / top) * 122).toFixed(1);
  const lijnK = mooi(top);
  const lijn = (f) => "M" + p.map((h) => `${X(h.hour)} ${Y(f(h))}`).join(" L");
  const vlak = (f) => `${lijn(f)} L318 130 L0 130 Z`;
  return (
    <Blok titel="Zon tegen verbruik" kop={`Je gebruikt ${pct(eigen, zon)}% van je zon zelf`} wat={`Gemiddelde dag over de laatste ${dagen.length} dagen.`} echt={echt} nodig="Eigen cijfers na 3 hele gemeten dagen." open>
      <svg width="100%" viewBox="0 0 318 134" role="img" aria-label="Gemiddelde dag: zon, huis en auto per uur">
        <path d="M0 130 H318" style={{ stroke: "var(--line)" }} />
        <path d={vlak((h) => h.huis + h.auto)} style={{ fill: "var(--car)" }} opacity=".45" />
        <path d={vlak((h) => h.huis)} style={{ fill: "var(--grid)" }} />
        <path d={lijn((h) => h.zon)} fill="none" style={{ stroke: "var(--sunf)" }} strokeWidth="2.5" strokeLinejoin="round" />
        {p.map((h) => <rect key={h.hour} x={X(h.hour) - 6} y="0" width="13" height="130" fill="transparent"><title>{`${h.hour} uur: zon ${nf(h.zon, 2)}, huis ${nf(h.huis, 2)}, auto ${nf(h.auto, 2)} kWh`}</title></rect>)}
        <path d={`M0 ${Y(lijnK)} H318`} style={{ stroke: "var(--ink)" }} opacity=".4" strokeDasharray="2 4" />
        <text x="2" y={Y(lijnK) - 4} fontSize="12" style={{ fill: "var(--ink)" }}>{nf(lijnK, lijnK < 1 ? 1 : 0)} kW</text>
      </svg>
      <div className="mute vb-as"><span>0 uur</span><span>6</span><span>12</span><span>18</span><span>23</span></div>
      <div className="legend"><span><i style={{ background: "var(--sunf)" }} />zon</span><span><i style={{ background: "var(--grid)" }} />huis</span><span><i style={{ background: "var(--car)", opacity: 0.6 }} />auto</span></div>
      <BeforeAfter a={pct(huisZon, zon)} b={pct(eigen, zon)} la="alleen huis" lb="met auto" />
      <p className="note">{pct(huisZon, huis)}% van je huisverbruik komt van je eigen dak{auto > 0 ? `, bij de auto is dat ${pct(eigen - huisZon, auto)}%` : ""}.</p>
    </Blok>
  );
}

// Rechte lijn door de stookdagen (onder 15 °C): m³ per graad.
export function stooklijn(pts) {
  const k = pts.filter((p) => p.t < 15), n = k.length;
  if (n < 8) return null;
  const mt = som(k, (p) => p.t) / n, mg = som(k, (p) => p.g) / n, noem = som(k, (p) => (p.t - mt) ** 2);
  if (noem < 10) return null; // te weinig verschil in temperatuur
  const a = som(k, (p) => (p.t - mt) * (p.g - mg)) / noem;
  return a < 0 ? { a, b: mg - a * mt } : null;
}

function Gas({ v, vb }) {
  const punten = (y) => vol(y).filter((d) => d.gas != null && d.temp != null).slice(-180).map((d) => ({ t: d.temp, g: d.gas, date: d.date }));
  const [x, echt] = kies(v, vb, (y) => stooklijn(punten(y)));
  const pts = punten(x), l = stooklijn(pts);
  const t0 = Math.min(0, ...pts.map((p) => p.t)) - 1, t1 = Math.max(15, ...pts.map((p) => p.t)) + 1, gm = Math.max(1, ...pts.map((p) => p.g)) * 1.08;
  const X = (t) => (28 + ((t - t0) / (t1 - t0)) * 286).toFixed(1), Y = (g) => (150 - (Math.max(0, g) / gm) * 140).toFixed(1);
  const tNul = l ? Math.min(t1, -l.b / l.a) : t1;
  return (
    <Blok titel="Gas en buitentemperatuur" kop={l ? `Elke graad kouder kost ${nf(-l.a, 2)} m³ gas per dag` : "Nog geen verband te zien"} wat="Elke stip is een dag: omhoog is meer gas (m³), naar rechts is warmer." echt={echt} nodig="Eigen cijfers na ongeveer 8 stookdagen met verschil in temperatuur.">
      <svg width="100%" viewBox="0 0 318 172" role="img" aria-label="Gas per dag tegen buitentemperatuur">
        <path d="M28 150 H316 M28 8 V150" fill="none" style={{ stroke: "var(--line)" }} />
        {pts.map((p) => <circle key={p.date} cx={X(p.t)} cy={Y(p.g)} r="4" style={{ fill: "var(--gas)" }} opacity=".7"><title>{`${p.date}: ${nf(p.t, 1)} °C, ${nf(p.g, 1)} m³`}</title></circle>)}
        {l && <path d={`M${X(t0)} ${Y(l.a * t0 + l.b)} L${X(tNul)} ${Y(l.a * tNul + l.b)}`} fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="2" strokeDasharray="5 4" />}
        <g fontSize="11" style={{ fill: "var(--mute)" }}>
          <text x="24" y="16" textAnchor="end">{nf(gm)}</text><text x="24" y="153" textAnchor="end">0</text>
          <text x="28" y="167">{nf(t0)} °C</text><text x="316" y="167" textAnchor="end">{nf(t1)} °C</text>
        </g>
      </svg>
      <p className="note">Gas komt uit je slimme meter, de temperatuur van Open-Meteo. Daalt de lijn over de maanden, dan stook je zuiniger, los van het weer.</p>
    </Blok>
  );
}

function Tegels({ v, vb, tariffs }) {
  const nachten = (y) => y.dagen.filter((d) => d.sluip != null).slice(-14);
  const [a, aEcht] = kies(v, vb, (y) => nachten(y).length >= 3);
  const laad = (y) => { const m = {}; for (const d of y.dagen) if (d.auto > 0) { const r = (m[d.date.slice(0, 7)] ||= { ym: d.date.slice(0, 7), auto: 0, zon: 0 }); r.auto += d.auto; r.zon += d.autoZon; } return Object.values(m).slice(-12); };
  const [b, bEcht] = kies(v, vb, (y) => laad(y).length > 0);
  const nl = nachten(a), w = sluipNu(a.dagen), wm = Math.max(1, ...nl.map((d) => d.sluip)), st = tariffFor(tariffs, nlDate())?.stroom;
  const lm = laad(b), tot = som(lm, (m) => m.auto), pz = Math.round((som(lm, (m) => m.zon) / Math.max(0.01, tot)) * 100), nu = lm.at(-1);
  return (
    <Uitklap titel="Sluipverbruik en laden op zon" sub={`${nf(w)} W altijd aan, auto ${pz}% op zon${aEcht && bEcht ? "" : " · voorbeeld"}`}>
    <div className="grid2">
      <div className="tile vb-tegel">
        <span className="k">Sluipverbruik {!aEcht && <Q q="demo" />}</span>
        <b className="num">{nf(w)} W</b>
        <div className="vb-mini" role="img" aria-label="Laagste nachtuur per nacht">{nl.map((d) => <i key={d.date} title={`${d.date}: ${d.sluip} W`} style={{ height: `${(d.sluip / wm) * 100}%`, background: "var(--grid)" }} />)}</div>
        <span className="s">{nf((w * 8760) / 1000)} kWh{st != null ? `, ${euro((w * 8.76) * st, 0)}` : ""} per jaar</span>
      </div>
      <div className="tile vb-tegel">
        <span className="k">Laden op zon {!bEcht && <Q q="demo" />}</span>
        <b className="num">{pz}%</b>
        <div className="vb-mini" role="img" aria-label="Deel zon in de auto per maand">{lm.map((m) => <i key={m.ym} title={`${maandNaam(m.ym)}: ${Math.round((m.zon / m.auto) * 100)}%`} style={{ height: `${Math.max(3, (m.zon / m.auto) * 100)}%`, background: "var(--sunf)" }} />)}</div>
        <span className="s">{nu ? `${maandNaam(nu.ym)}: ${Math.round((nu.zon / nu.auto) * 100)}%` : ""}</span>
      </div>
    </div>
    </Uitklap>
  );
}

// Per maand: gas + netstroom van het huis − teruglevering. De auto telt niet mee (vergoed).
export function maandKosten(dagen, tariffs) {
  const m = {};
  for (const d of dagen) {
    const t = tariffFor(tariffs, d.date), zw = zonWaarde(t, d.date);
    const r = (m[d.date.slice(0, 7)] ||= { ym: d.date.slice(0, 7), n: 0, gas: 0, stroom: 0, huis: 0, ok: true, gasOk: true });
    r.n += 1;
    if (t?.stroom == null || zw == null) r.ok = false;
    else { r.stroom += (d.huis - d.huisZon) * t.stroom - d.exp * zw; r.huis += huisKosten(d, tariffs); }
    if (t?.gas == null || d.gas == null) r.gasOk = false; else r.gas += d.gas * t.gas;
  }
  return Object.values(m).filter((r) => r.ok).slice(-12);
}

function Kosten({ v, vb, tariffs }) {
  const [x, echt] = kies(v, vb, (y) => vol(y).length >= 7 && maandKosten(vol(y), tariffs).length > 0);
  const m = maandKosten(vol(x), tariffs);
  if (!m.length) return null;
  const som1 = (r) => r.gas + r.stroom, totaal = som(m, som1), last = m.at(-1);
  const hoog = Math.max(1, ...m.map((r) => r.gas + Math.max(0, r.stroom))), laag = Math.max(0, ...m.map((r) => -r.stroom));
  const geenGas = m.some((r) => !r.gasOk);
  return (
    <Blok titel="Energiekosten per maand" kop={m.length > 1 ? `${m.length} maanden samen ${euro(totaal, 0)}` : `${maandNaam(last.ym)}: ${euro(totaal, 0)}`} wat="Gas en stroom van het huis in euro, zonder de auto." echt={echt} nodig="Eigen cijfers na 7 hele gemeten dagen.">
      <div className="vb-kost" style={{ gridTemplateColumns: `repeat(${m.length},minmax(0,1fr))` }}>
        {m.map((r) => (
          <div key={r.ym} title={`${maandNaam(r.ym)}: gas ${euro(r.gas, 0)}, stroom ${euro(r.stroom, 0)} (${r.n} dagen)`}>
            <span style={{ flexGrow: hoog }}>
              <i style={{ height: `${(r.gas / hoog) * 100}%`, background: "var(--gas)" }} />
              <i style={{ height: `${(Math.max(0, r.stroom) / hoog) * 100}%`, background: "var(--grid)" }} />
            </span>
            {laag > 0 && <span className="onder" style={{ flexGrow: laag }}><i style={{ height: `${(Math.max(0, -r.stroom) / laag) * 100}%`, background: "var(--good)" }} /></span>}
          </div>
        ))}
      </div>
      <div className="vb-kost-as" style={{ gridTemplateColumns: `repeat(${m.length},minmax(0,1fr))` }}>{m.map((r) => <span key={r.ym} className="mute">{MND[+r.ym.slice(5) - 1][0]}<b className="num">{nf(som1(r))}</b></span>)}</div>
      <div className="legend"><span><i style={{ background: "var(--gas)" }} />gas</span><span><i style={{ background: "var(--grid)" }} />stroom</span>{laag > 0 && <span><i style={{ background: "var(--good)" }} />stroom levert geld op</span>}</div>
      <p className="note">Alleen de kosten per kWh en m³, dus zonder vaste kosten. Laden wordt vergoed en telt niet mee.{geenGas ? " Gas ontbreekt in een deel van de maanden (geen meting of geen gastarief)." : ""}</p>
    </Blok>
  );
}

export default function Verbanden({ d, vb }) {
  const maak = useMemo(() => () => voorbeeld(d.history?.days), [d.history]);
  const v = vb.demo ? null : vb.v, tariffs = d.settings?.tariffs;
  if (vb.laden) return <div className="banner">Verbruik laden…</div>;
  return (
    <>
      {vb.fout && <div className="banner err">Je metingen komen nu niet binnen: {vb.fout}. Je ziet een voorbeeld.</div>}
      <ZonVerbruik v={v} vb={maak} />
      <Tegels v={v} vb={maak} tariffs={tariffs} />
      <Gas v={v} vb={maak} />
      <Kosten v={v} vb={maak} tariffs={tariffs} />
    </>
  );
}
