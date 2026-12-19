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

// Stroom als lichtsporen tussen cirkels (zoals het eerdere Nu-plaatje), maar compact.
function Stroom({ e, selfPct }) {
  const zonOn = (e.zon || 0) > 20, carOn = (e.auto || 0) > 50, netOn = Math.abs(e.net || 0) > 20;
  const p = (v) => power(v);
  const fl = (on, w, dir) => (!on ? "flow off" : `flow ${dir}${Math.abs(w) > 3000 ? " fast" : ""}`);
  const arc = (w, max) => `${Math.min(100, (Math.abs(w || 0) / max) * 100).toFixed(1)} 100`;
  const sat = (cx, cy, col, w, max, icon) => (
    <g>
      <circle cx={cx} cy={cy} r="24" style={{ fill: "var(--bg)", stroke: "var(--line)" }} />
      <circle cx={cx} cy={cy} r="24" pathLength="100" fill="none" style={{ stroke: col }} strokeWidth="2.6" strokeLinecap="round" strokeDasharray={arc(w, max)} transform={`rotate(-90 ${cx} ${cy})`} />
      <g transform={`translate(${cx - 9} ${cy - 9}) scale(.75)`}><path d={ICON[icon]} fill="none" stroke={col} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>
    </g>
  );
  const val = (x, y, v, label, anchor = "middle") => (
    <text x={x} y={y} textAnchor={anchor} fill="var(--ink)">
      <tspan fontSize="13" fontWeight="600" className="num">{v.v}</tspan><tspan fontSize="9.5" fill="var(--mute)"> {v.u}</tspan>
      {label && <tspan x={x} dy="13" fontSize="9.5" fill="var(--mute)">{label}</tspan>}
    </text>
  );
  const h = p(e.huis);
  return (
    <svg className="nk-flow" viewBox="0 0 340 176" aria-hidden="true">
      <path d="M170 56 V70" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
      <path d="M78 128 L134 108" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
      <path d="M262 128 L206 108" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
      <path className={fl(zonOn, e.zon, "in")} d="M170 56 V70" style={{ stroke: "var(--sunf)" }} />
      <path className={fl(netOn, e.net, (e.net || 0) > 0 ? "in" : "out")} d="M78 128 L134 108" style={{ stroke: "var(--grid)" }} />
      <path className={fl(carOn, e.auto, "out")} d="M262 128 L206 108" style={{ stroke: "var(--car)" }} />
      {sat(170, 30, "var(--sunf)", e.zon, 6480, "zon")}
      {sat(56, 136, "var(--grid)", e.net, 17250, "net")}
      {sat(284, 136, "var(--car)", e.auto, 11040, "auto")}
      <circle cx="170" cy="106" r="36" style={{ fill: "var(--bg)", stroke: "var(--line)" }} />
      <circle cx="170" cy="106" r="42" fill="none" style={{ stroke: "var(--line)" }} strokeDasharray="1 5" />
      <g transform="translate(162 80) scale(.67)"><path d={ICON.huis} fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>
      <text x="170" y="114" textAnchor="middle" fontSize="19" fontWeight="600" fill="var(--ink)" className="num">{h.v}</text>
      <text x="170" y="127" textAnchor="middle" fontSize="8.5" fill="var(--mute)" letterSpacing=".05em">{h.u} · WONING</text>
      {val(202, 28, p(e.zon), "zon", "start")}
      {val(98, 160, p(Math.abs(e.net ?? 0)), (e.net || 0) > 0 ? "van net" : "naar net", "start")}
      {val(242, 160, p(e.auto), carOn ? "auto laadt" : "auto", "end")}
      {selfPct != null && (
        <g transform="translate(4 8)">
          <rect width="104" height="22" rx="11" className="nk-pill" />
          <text x="52" y="15" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--good)">Zelfverbruik {selfPct}%</text>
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

export default function NuKort({ d, e, s, ex, pr, tariff, plan, ctx, rain, go, note, strip }) {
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
    { t: afval.days === 0 ? `Vandaag ${afval.what}` : afval.days === 1 ? `Morgen ${afval.what} buiten` : `${afval.what} ${afval.when || `over ${afval.days ?? "?"} d`}`, q: afval.live ? "gemeten" : "demo", go: () => go("huis"), dot: afval.days != null && afval.days <= 1 ? afval.soorten?.[0]?.color : null },
  ];

  return (
    <>
      <div className={`nk-banner ${selfPct != null && selfPct >= 50 ? "ok" : ""}`}>
        <span className="nk-bi"><Ico n={selfPct != null ? "blad" : "net"} c={selfPct != null ? "var(--good)" : "var(--grid)"} s={16} /></span>
        <span>{note}</span>
      </div>
      {strip}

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
                <span className="nk-ck" style={k.dot ? { background: k.dot } : null}>{k.dot ? "!" : "✓"}</span>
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
        <Kpi label="Zon" icon="zon" color="var(--sunf)" {...power(e.zon)} q={e.q?.zon} sub="opwek nu" onClick={() => go("inzicht", "zon")} />
        <Kpi label={imp ? "Afname" : exp ? "Terug" : "Net"} icon={exp ? "terug" : "af"} color={exp ? "var(--good)" : "var(--grid)"} {...power(Math.abs(e.net ?? 0))} q={e.q?.net} sub={exp ? "naar het net" : imp ? "van het net" : "in balans"} />
        <Kpi label="Laden" icon="auto" color="var(--car)" {...power(e.auto)} q={e.q?.auto} sub={d.car?.soc != null ? `accu ${nf(d.car.soc)}%` : null} onClick={() => go("laden")} />
        <Kpi label="Stroom" icon="euro" color="var(--good)" v={pr?.now ? euro(pr.now.price) : "–"} u="" q={{ q: "gemeten", src: "EPEX-uurprijs" }} sub={pr?.now ? (pr.now.price <= pr.avg ? "onder gemiddeld" : "boven gemiddeld") : null} onClick={() => go("inzicht", "prijzen")} />
        <Kpi label="Bespaard" icon="blad" color="var(--good)" v={waard != null ? euro(waard) : "–"} u="" q={{ q: "berekend", src: "opbrengst × stroomtarief" }} sub="vandaag" />
      </div>

      {flow && <div className="nk-card">
        <Stroom e={e} selfPct={selfPct} />
        {e.balans?.msg && <div className="banner" style={{ fontSize: 11, marginTop: 4 }}>{e.balans.msg}</div>}
      </div>}

    </>
  );
}
