// Nu, compact (richting Remco's voorbeeld "Mijn Energie Dashboard"):
// 1) zes kerncijfer-tegels met icoon en, waar echte data is, een sparkline
// 2) energiestroom als kaartjes: zon boven, net – woning – auto, zelfverbruik-pil
// 3) "Energie vandaag": ring opgewekt vs verwacht + korte regels
// Herkomst (gemeten/berekend/geschat/voorbeeld) staat als gekleurde stip; uitleg onderaan.
import { power, nf, euro, time, nlDate } from "../format.js";
import { Q_NL } from "../viz.jsx";

const ICON = {
  huis: "M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5",
  zon: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8",
  terug: "M6 18 18 6M9 6h9v9",
  af: "M12 4v15M6 13l6 6 6-6",
  net: "M12 3 7 21M12 3l5 18M8.5 15h7M9.6 10h4.8M5 7h14",
  auto: "M4 16v-4l2-5h12l2 5v4M3 16h18v3H3zM7.5 19v1.5M16.5 19v1.5M6 12h12",
  euro: "M17 6.5A6.5 6.5 0 1 0 17 17.5M4 10.5h9M4 13.5h9",
  blad: "M5 19C5 10 10 5 20 4c-1 10-6 15-15 15ZM5 19l8-8",
};
const Ico = ({ n, c, s = 15 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[n]} /></svg>
);
const QDot = ({ q }) => { const k = q?.q || q; return k ? <span className={`qd q-${k}`} title={`${Q_NL[k] || k}${q?.src ? ` · ${q.src}` : ""}`} /> : null; };

function Spark({ vals, color, mark }) {
  if (!vals || vals.length < 2) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
  const x = (i) => (i / (vals.length - 1)) * 100, y = (v) => 17 - ((v - lo) / r) * 14;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const id = `sg${color.replace(/\W/g, "")}`;
  return (
    <svg className="nk-spark" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L100 20 L0 20Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      {mark != null && <circle cx={x(mark)} cy={y(vals[mark])} r="2.4" fill={color} />}
    </svg>
  );
}

function Kpi({ label, icon, color, v, u, q, sub, spark, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className="nk-kpi" onClick={onClick} style={{ "--c": color }}>
      <span className="nk-l"><Ico n={icon} c={color} s={14} />{label}<QDot q={q} /></span>
      <span className="nk-v num">{v}<small>{u}</small></span>
      {spark || <span className="nk-s">{sub || " "}</span>}
    </Tag>
  );
}

// Stroom als kaartjes, zoals in het voorbeeld.
function Stroom({ e, selfPct }) {
  const imp = (e.net || 0) > 20, exp = (e.net || 0) < -20, zonOn = (e.zon || 0) > 20, carOn = (e.auto || 0) > 50;
  const p = (v) => { const x = power(v); return `${x.v} ${x.u}`; };
  const netC = exp ? "var(--sunf)" : "var(--grid)";
  const box = (x, y, w, icon, label, val, color, on, big) => (
    <g transform={`translate(${x} ${y})`} opacity={on ? 1 : 0.55}>
      <rect width={w} height={big ? 54 : 44} rx="12" className="nk-node" style={{ stroke: on ? color : undefined }} />
      <g transform={`translate(9 ${big ? 9 : 7})`}><path d={ICON[icon]} transform="scale(.75)" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>
      <text x="31" y={big ? 21 : 18} fontSize="9.5" fill="var(--mute)" fontWeight="600">{label}</text>
      <text x={big ? w / 2 : 9} y={big ? 45 : 37} textAnchor={big ? "middle" : "start"} fontSize={big ? 13 : 11.5} fontWeight="650" fill="var(--ink)" className="num">{val}</text>
    </g>
  );
  return (
    <svg className="nk-flow" viewBox="0 0 340 152" aria-hidden="true">
      <path d="M170 46 V62" className={zonOn ? "nk-beam on" : "nk-beam"} style={{ stroke: "var(--sunf)" }} />
      <path d={exp ? "M134 90 H96" : "M96 90 H134"} className={imp || exp ? "nk-beam on" : "nk-beam"} style={{ stroke: netC }} markerEnd="url(#nkArr)" />
      <path d="M206 90 H244" className={carOn ? "nk-beam on" : "nk-beam"} style={{ stroke: "var(--car)" }} />
      {box(118, 2, 104, "zon", "Zonnepanelen", p(e.zon), "var(--sunf)", zonOn)}
      {box(4, 68, 92, "net", exp ? "Naar net" : "Net", p(Math.abs(e.net ?? 0)), netC, imp || exp)}
      {box(134, 63, 72, "huis", "Woning", p(e.huis), "var(--grid)", true, true)}
      {box(244, 68, 92, "auto", "Auto laden", p(e.auto), "var(--car)", carOn)}
      {selfPct != null && (
        <g transform="translate(170 136)">
          <rect x="-62" y="-11" width="124" height="22" rx="11" className="nk-pill" />
          <text y="4" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--good)">Zelfverbruik {selfPct}%</text>
        </g>
      )}
    </svg>
  );
}

function Ring({ val, of }) {
  const R = 34, C = 2 * Math.PI * R, f = val != null && of ? Math.max(0, Math.min(1, val / of)) : 0;
  return (
    <svg className="nk-ring" viewBox="0 0 90 90" aria-hidden="true">
      <defs><linearGradient id="nkRing" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="var(--sunf)" /><stop offset="1" stopColor="var(--good)" /></linearGradient></defs>
      <circle cx="45" cy="45" r={R} fill="none" stroke="var(--chip)" strokeWidth="9" />
      <circle cx="45" cy="45" r={R} fill="none" stroke="url(#nkRing)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 45 45)" />
      <text x="45" y="47" textAnchor="middle" fontSize="16" fontWeight="650" fill="var(--ink)" className="num">{val != null ? nf(val, 1) : "–"}</text>
      <text x="45" y="61" textAnchor="middle" fontSize="9" fill="var(--mute)">kWh</text>
    </svg>
  );
}

export default function NuKort({ d, e, s, ex, pr, tariff, plan, ctx, rain, go, note }) {
  const imp = (e.net || 0) > 20, exp = (e.net || 0) < -20;
  const selfPct = e.zon > 20 ? Math.max(0, Math.min(100, Math.round(((e.zon + Math.min(0, e.net || 0)) / e.zon) * 100))) : null;
  const priceVals = pr ? pr.hours.filter((h) => !h.tomorrow).map((h) => h.price) : null;
  const today = nlDate();
  const zonVals = (d.forecast?.hours || []).filter((h) => String(h.t).slice(0, 10) === today).map((h) => h.w ?? 0).slice(6, 19);
  const kwhNu = s.todayWh != null ? s.todayWh / 1000 : null;
  const waard = kwhNu != null && tariff?.stroom != null ? kwhNu * tariff.stroom : null;
  const { afval } = d.daily;

  const kort = [
    { t: waard != null ? `${euro(waard)} aan zon bespaard` : "Waarde onbekend", q: "berekend" },
    { t: plan.need < 0.5 ? "Auto is vol" : plan.short > 0.5 ? `Auto haalt ${Math.round(plan.finalSoc)}%` : `Auto klaar ${time(plan.readyAt)}`, q: d.car?.live ? "berekend" : "demo", go: () => go("laden") },
    { t: ex?.tomorrow != null ? `Morgen ~${nf(ex.tomorrow, 0)} kWh zon` : "Geen verwachting", q: "geschat" },
    { t: rain ? rain.text : "Regen onbekend", q: rain ? "gemeten" : "ontbreekt" },
    { t: afval.days === 0 ? `Vandaag ${afval.what}` : afval.days === 1 ? `Morgen ${afval.what}` : `${afval.what} over ${afval.days ?? "?"} d`, q: afval.live ? "gemeten" : "demo" },
  ];

  return (
    <>
      <div className={`nk-banner ${selfPct != null && selfPct >= 50 ? "ok" : ""}`}>
        <span className="nk-bi"><Ico n={selfPct != null ? "blad" : "net"} c={selfPct != null ? "var(--good)" : "var(--grid)"} s={16} /></span>
        <span>{note}</span>
      </div>

      <NuTegels d={d} e={e} s={s} pr={pr} tariff={tariff} go={go} />
      <div className="nk-card nk-today">
        <div className="nk-ringbox">
          <span className="nk-h">Energie vandaag</span>
          <Ring val={kwhNu} of={ex?.today} />
          <span className="nk-rs">{ex?.today != null ? `van ~${nf(ex.today, 0)} verwacht` : "opgewekt"}</span>
        </div>
        <div className="nk-list">
          <span className="nk-h">Vandaag in het kort</span>
          {kort.map((k) => {
            const T = k.go ? "button" : "div";
            return (
              <T key={k.t} className="nk-li" onClick={k.go}>
                <span className="nk-ck">✓</span>
                <span className="nk-tx">{k.t}</span>
                <QDot q={k.q} />
              </T>
            );
          })}
        </div>
      </div>

      <button className="nk-legend" onClick={() => go("instellingen", "bronnen")}>
        {["gemeten", "berekend", "geschat", "demo"].map((k) => <span key={k}><span className={`qd q-${k}`} />{Q_NL[k]}</span>)}
      </button>
    </>
  );
}

// Zes tegels + stroom, ook gebruikt op het wandscherm.
export function NuTegels({ d, e, s, pr, tariff, go, flow = true }) {
  const imp = (e.net || 0) > 20, exp = (e.net || 0) < -20;
  const selfPct = e.zon > 20 ? Math.max(0, Math.min(100, Math.round(((e.zon + Math.min(0, e.net || 0)) / e.zon) * 100))) : null;
  const priceVals = pr ? pr.hours.filter((h) => !h.tomorrow).map((h) => h.price) : null;
  const today = nlDate();
  const zonVals = (d.forecast?.hours || []).filter((h) => String(h.t).slice(0, 10) === today).map((h) => h.w ?? 0).slice(6, 19);
  const waard = s.todayWh != null && tariff?.stroom != null ? (s.todayWh / 1000) * tariff.stroom : null;
  return (
    <>
      <div className="nk-grid">
        <Kpi label="Woning" icon="huis" color="var(--grid)" {...power(e.huis)} q={e.q?.huis} sub="verbruik nu" />
        <Kpi label="Zon" icon="zon" color="var(--sunf)" {...power(e.zon)} q={e.q?.zon} spark={<Spark vals={zonVals.length > 3 ? zonVals : null} color="var(--sunf)" />} onClick={() => go("inzicht", "zon")} />
        <Kpi label={imp ? "Afname" : exp ? "Terug" : "Net"} icon={exp ? "terug" : "af"} color={exp ? "var(--good)" : "var(--grid)"} {...power(Math.abs(e.net ?? 0))} q={e.q?.net} sub={exp ? "naar het net" : imp ? "van het net" : "in balans"} />
        <Kpi label="Laden" icon="auto" color="var(--car)" {...power(e.auto)} q={e.q?.auto} sub={d.car?.soc != null ? `accu ${nf(d.car.soc)}%` : null} onClick={() => go("laden")} />
        <Kpi label="Stroom" icon="euro" color="var(--good)" v={pr?.now ? euro(pr.now.price) : "–"} u="" q={{ q: "gemeten", src: "EPEX-uurprijs" }} spark={<Spark vals={priceVals} color="var(--good)" mark={pr?.idx >= 0 ? pr.idx : null} />} onClick={() => go("inzicht", "prijzen")} />
        <Kpi label="Bespaard" icon="blad" color="var(--good)" v={waard != null ? euro(waard) : "–"} u="" q={{ q: "berekend", src: "opbrengst × stroomtarief" }} sub="vandaag" />
      </div>

      {flow && <div className="nk-card">
        <Stroom e={e} selfPct={selfPct} />
        {e.balans?.msg && <div className="banner" style={{ fontSize: 11, marginTop: 4 }}>{e.balans.msg}</div>}
      </div>}

    </>
  );
}
