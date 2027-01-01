// Lichtgevende grafieken: staven als capsules en een gloeiende lijn per uur, met een wit labeltje bij wat je koos.
// De kleur komt van de energiesoort (klassen g-stroom, g-gas, g-zon en g-auto in horizon/grafiek.css).
import { useEffect, useId, useRef, useState } from "react";
import { nf } from "./format.js";
import { Maatlijn, mooi } from "./viz.jsx";

const ONDER = 30, BOVEN = 36; // ruimte voor de namen onder en het labeltje boven de staven

// Wit labeltje op een plek (0 tot 1) in de breedte; blijft altijd binnen de grafiek. rechts = strook die vrij blijft.
export function Bel({ x, bottom, top, rechts = 0, children }) {
  const w = String(children).length * 7.4 + 22;
  return <span className="gf-bel num" aria-hidden="true" style={{ bottom, top, left: `clamp(${w / 2}px, calc((100% - ${rechts}px) * ${x.toFixed(4)}), calc(100% - ${w / 2}px))` }}>{children}</span>;
}

// Staven huis, met de auto er bovenop als dat aan staat. Een stip onder de staaf = toen laadde de auto.
// vast = deel dat altijd aan staat (los, onderaan); norm = streepje op wat normaal is; oud = van voor een wijziging, doffer.
// merk = hier is iets veranderd: een dun lijntje aan de linkerkant van het vak, met een bolletje bovenaan.
// doel = lijn. Is die voor elk vak gelijk en is er een doelNaam, dan één lijn met die naam rechts ernaast.
export function Staven({ vakken, metAuto, sel, onKies, hoogte = 190, groep, fmt, bel, eenheid = "kWh", maat = true, doelNaam }) {
  const max = Math.max(0.1, ...vakken.map((x) => Math.max(x.norm || 0, (x.doel || 0) * 1.04, x.huis + (metAuto ? x.auto : 0))));
  const h = (v) => `${(v / max) * 100}%`, doel = doelNaam && vakken[0]?.doel > 0 ? vakken[0].doel : null, rechts = doel ? 62 : 0;
  const op = (v, extra = 0) => `calc(${ONDER + extra}px + (100% - ${ONDER + BOVEN}px) * ${(v / max).toFixed(4)})`;
  const i = vakken.findIndex((x) => x.k === sel), s = vakken[i], krap = vakken.length > 20 ? " dicht" : vakken.length > 10 ? " krap" : "";
  return (
    <div className={`gf-staven${krap}`} role="group" aria-label={groep} style={{ height: hoogte, paddingTop: BOVEN, paddingRight: rechts }}>
      {maat && <Maatlijn max={max} eenheid={eenheid} onder={ONDER} boven={BOVEN} />}
      {doel && <span className="gf-doel" aria-hidden="true" style={{ bottom: op(doel), right: rechts - 4 }}><em>{doelNaam}</em></span>}
      {vakken.map((x) => {
        const vast = Math.min(x.vast || 0, x.huis);
        return (
          <button key={x.k} className={x.oud ? "oud" : undefined} aria-pressed={x.k === sel} aria-label={fmt(x)} title={fmt(x)} onClick={() => onKies(x.k)}>
            <span>
              {metAuto && x.auto > 0 && <i className="g-auto" style={{ height: h(x.auto) }} />}
              {x.huis - vast > 0 && <i className={x.loopt ? "loopt" : undefined} style={{ height: h(x.huis - vast) }} />}
              {vast > 0 && <i className="vast" style={{ height: h(vast) }} />}
              {x.merk && <b className="merk" />}
              {x.norm > 0 && <s style={{ bottom: h(x.norm) }} />}
              {!doel && x.doel > 0 && <s className="doel" style={{ bottom: h(x.doel) }} />}
            </span>
            <u className={x.auto > 0 ? "aan" : ""} />
            <em>{x.label}</em>
          </button>
        );
      })}
      {bel && s && <Bel x={(i + 0.5) / vakken.length} rechts={rechts} bottom={op(s.huis + (metAuto ? s.auto : 0), 9)}>{bel(s)}</Bel>}
    </div>
  );
}

// Vloeiende lijn door punten die nooit boven of onder de metingen uitschiet.
export function vloei(p) {
  const n = p.length, f = (x) => x.toFixed(1);
  if (n < 2) return n ? `M${f(p[0][0])} ${f(p[0][1])}` : "";
  const h = [], m = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (h[i] = x - p[i][0]));
  const t = p.map((_, i) => (!i ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i])));
  return p.slice(1).reduce((s, [x, y], i) => `${s}C${f(p[i][0] + h[i] / 3)} ${f(p[i][1] + (t[i] * h[i]) / 3)} ${f(x - h[i] / 3)} ${f(y - (t[i + 1] * h[i]) / 3)} ${f(x)} ${f(y)}`, `M${f(p[0][0])} ${f(p[0][1])}`);
}

// Kleurverloop en gloed voor één svg. Gebruik: fill url(#id-v) voor het uitdovende vlak, stroke url(#id) voor de lijn.
export function Verloop({ id, h, w, top = 0, kleur }) {
  return (
    <defs className={kleur}>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={top} y2={h}><stop offset="0" style={{ stopColor: "var(--b)" }} /><stop offset="1" style={{ stopColor: "var(--a)" }} /></linearGradient>
      <linearGradient id={`${id}-v`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={top} y2={h}><stop offset="0" style={{ stopColor: "var(--a)", stopOpacity: 0.5 }} /><stop offset="1" style={{ stopColor: "var(--a)", stopOpacity: 0 }} /></linearGradient>
      <filter id={`${id}-g`} filterUnits="userSpaceOnUse" x="-20" y="-20" width={w + 40} height={h + 40}><feGaussianBlur stdDeviation="7" /></filter>
    </defs>
  );
}
export const Gloei = ({ id, d, kleur, dun }) => <g className={kleur}><path className="gloed" d={d} filter={`url(#${id}-g)`} /><path className={dun ? "draad dun" : "draad"} d={d} stroke={`url(#${id})`} /></g>;

// Een dag per uur als gloeiende lijn. vakken: 24 x { k, v, extra?, norm?, leeg?, merk? }; extra komt er als tweede lijn bovenop (de auto).
// vast = dunne lijn op wat altijd aan staat. Het zachte vlak erachter is je normale dag.
// Tik, sleep of gebruik de pijltjes om een uur te kiezen. Een uur zonder meting is een gat.
const H = 182, T = 44, B = 156;
export function Uren({ vakken, vast, sel, onKies, fmt, bel, label, eenheid = "kWh", dec = 1 }) {
  const id = useId().replace(/[^\w-]/g, ""), doek = useRef(null), [W, setW] = useState(320);
  useEffect(() => { const o = new ResizeObserver(([e]) => e.contentRect.width && setW(Math.round(e.contentRect.width))); o.observe(doek.current); return () => o.disconnect(); }, []);
  const tot = (x) => x.v + (x.extra || 0), max = Math.max(0.05, (vast || 0) * 1.5, ...vakken.map((x) => Math.max(tot(x), x.norm || 0)));
  const X = (k) => ((k + 0.5) / 24) * W, Y = (v) => B - (v / max) * (B - T);
  const stukken = vakken.reduce((l, x) => { if (x.leeg) l.push([]); else l.at(-1).push(x); return l; }, [[]]).filter((l) => l.length);
  const punten = (l, f) => [[X(l[0].k - 0.45), Y(f(l[0]))], ...l.map((x) => [X(x.k), Y(f(x))]), [X(l.at(-1).k + 0.45), Y(f(l.at(-1)))]];
  const lijn = (l, f) => vloei(punten(l, f)), vlak = (l, f) => `${lijn(l, f)}V${B}H${X(l[0].k - 0.45).toFixed(1)}Z`;
  const norm = vakken.every((x) => x.norm > 0), maat = mooi(max), sx = X(sel.k), sy = Y(tot(sel));
  const raak = (e) => { const r = e.currentTarget.getBoundingClientRect(); onKies(Math.max(0, Math.min(23, Math.floor(((e.clientX - r.left) / r.width) * 24)))); };
  const toets = (e) => { const n = { ArrowLeft: sel.k - 1, ArrowRight: sel.k + 1, Home: 0, End: 23 }[e.key]; if (n == null) return; e.preventDefault(); onKies(Math.max(0, Math.min(23, n))); };
  return (
    <div className="gf-uren">
      <svg ref={doek} height={H} viewBox={`0 0 ${W} ${H}`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={23} aria-valuenow={sel.k} aria-valuetext={fmt(sel)} onKeyDown={toets}
        onPointerDown={raak} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && raak(e)}>
        <Verloop id={id} w={W} h={B} top={T} /><Verloop id={`${id}a`} w={W} h={B} top={T} kleur="g-auto" />
        {norm && <path className="normaal" d={vlak(vakken, (x) => x.norm)} />}
        <path className="maat" d={`M0 ${Y(maat).toFixed(1)}H${W}`} /><text x="0" y={Y(maat) - 5}>{nf(maat, maat < 1 ? dec : 0)} {eenheid}</text>
        {stukken.map((l) => (
          <g key={l[0].k}>
            {l.some((x) => x.extra > 0) && <><path d={vlak(l, tot)} fill={`url(#${id}a-v)`} /><Gloei id={`${id}a`} d={lijn(l, tot)} kleur="g-auto" /></>}
            <path d={vlak(l, (x) => x.v)} fill={`url(#${id}-v)`} />
            {vast > 0 && <path className="vast" d={lijn(l, (x) => Math.min(vast, x.v))} />}
            <Gloei id={id} d={lijn(l, (x) => x.v)} />
          </g>
        ))}
        {vakken.filter((x) => x.merk).map((x) => <g key={x.k} className="merk"><path d={`M${X(x.k - 0.5).toFixed(1)} ${T}V${B}`} /><circle cx={X(x.k - 0.5)} cy={T} r="4" /></g>)}
        {!sel.leeg && <><circle className="halo" cx={sx} cy={sy} r="13" /><circle className="punt" cx={sx} cy={sy} r="6.5" /></>}
        {[0, 6, 12, 18, 24].map((u) => <text key={u} x={(u / 24) * W} y={H - 5} textAnchor={u === 0 ? "start" : u === 24 ? "end" : "middle"}>{u}</text>)}
      </svg>
      <Bel x={(sel.k + 0.5) / 24} bottom={sel.leeg ? H - B + 8 : H - sy + 15}>{bel(sel)}</Bel>
    </div>
  );
}

// Waar iets in zit: een ring met het totaal in het midden. delen: [{ naam, pct, kleur }]. Een heel klein deel krijgt genoeg boog om te zien.
export function Ring({ delen, midden, onder }) {
  const r = 60, o = 2 * Math.PI * r, dik = 17, min = ((dik + 5) / o) * 100, v = delen.map((x) => Math.max(min, x.pct)), som = v.reduce((a, b) => a + b, 0);
  let a = 0;
  return (
    <svg className="gf-ring" viewBox="0 0 160 160" aria-hidden="true">
      {delen.map((x, i) => {
        const deel = (v[i] / som) * o, van = a;
        a += deel;
        return <circle key={x.naam} cx="80" cy="80" r={r} fill="none" strokeWidth={dik} strokeLinecap={delen.length > 1 ? "round" : "butt"} transform="rotate(-90 80 80)" style={{ stroke: x.kleur }}
          strokeDasharray={delen.length > 1 ? `${Math.max(0.1, deel - dik - 4).toFixed(1)} ${o}` : undefined} strokeDashoffset={delen.length > 1 ? -(van + (dik + 4) / 2).toFixed(1) : undefined} />;
      })}
      <text className="groot" x="80" y="86" textAnchor="middle">{midden}</text><text x="80" y="106" textAnchor="middle">{onder}</text>
    </svg>
  );
}
