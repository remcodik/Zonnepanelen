// Dit jaar naast een eerder jaar: per maand als dubbele staven met het verschil in procenten,
// of per dag als twee jaarringen. Tik of veeg voor de precieze getallen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { nf, addDays } from "../format.js";
import { mooi } from "../viz.jsx";
import { FONT, ZON, mix, rgb, scherp, hx } from "./kleur.js";

const MND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const LANG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const OUD = "#6f7cc0";
const dagen = (y) => { const out = []; for (let x = `${y}-01-01`; x.startsWith(y); x = addDays(x, 1)) if (!x.endsWith("02-29")) out.push(x); return out; };

function maanden(s, vs) {
  const md = s.today.slice(5), first = s.first || "";
  return MND.map((_, m) => {
    const mm = String(m + 1).padStart(2, "0"), lopend = mm === md.slice(0, 2);
    const som = (y) => s.all.filter((x) => x.date.startsWith(`${y}-${mm}`) && (!lopend || x.date.slice(5) <= md)).reduce((a, x) => a + x.wh, 0) / 1000;
    // Alleen vergelijken als het oude jaar die hele maand gemeten is.
    return { nu: `${s.year}-${mm}` > s.today ? null : som(s.year), oud: first > `${vs}-${mm}-01` ? null : som(vs), lopend };
  });
}

function staven(g, W, H, M, sel, k) {
  const mx = Math.max(1, ...M.flatMap((m) => [m.nu || 0, m.oud || 0])) * 1.04, b = H - 42, w = W / 12, Y = (v) => b - (v / mx) * (b - 6);
  // Maatlijnen op ronde getallen, zodat je de hoogte van de staven kunt aflezen.
  const stap = mooi(mx / 1.5);
  g.font = `500 12px ${FONT}`; g.textAlign = "left"; g.strokeStyle = k.zacht; g.lineWidth = 1;
  for (let v = stap; v <= mx; v += stap) { g.globalAlpha = 0.28; g.beginPath(); g.moveTo(0, Math.round(Y(v)) + 0.5); g.lineTo(W, Math.round(Y(v)) + 0.5); g.stroke(); g.globalAlpha = 1; g.fillStyle = k.zacht; if (Y(v) > 12) g.fillText(`${nf(v)}${v + stap > mx ? " kWh" : ""}`, 0, Y(v) - 4); }
  g.textAlign = "center";
  M.forEach((m, i) => {
    const x = i * w, bw = (w - 6) / 2;
    if (i === sel) { g.fillStyle = k.vlak; g.beginPath(); g.roundRect(x, 2, w, H - 2, 8); g.fill(); }
    if (m.oud != null) { g.fillStyle = OUD; g.fillRect(x + 3, Y(m.oud), bw - 0.5, b - Y(m.oud)); }
    if (m.nu != null) { g.fillStyle = ZON; g.fillRect(x + 3 + bw + 0.5, Y(m.nu), bw - 0.5, b - Y(m.nu)); }
    g.fillStyle = i === sel ? k.ink : k.zacht; g.fillText(MND[i], x + w / 2, b + 17);
    if (m.oud > 0 && m.nu != null) { const p = Math.round(((m.nu - m.oud) / m.oud) * 100); g.fillStyle = p < 0 ? k.min : k.plus; g.fillText(`${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}${w > 40 ? "%" : ""}`, x + w / 2, b + 34); }
  });
  g.fillStyle = k.zacht; g.globalAlpha = 0.5; g.fillRect(0, b, W, 1); g.globalAlpha = 1;
}

function ringen(g, W, H, R2, sel, k) {
  const cx = W / 2, cy = H / 2, B = Math.min(50, (H / 2 - 20 - 46) / 2), r0 = H / 2 - 20 - 2 * B - 6, an = (n) => (n / 365) * Math.PI * 2 - Math.PI / 2;
  const mx = Math.max(1, ...R2.flat().map((v) => v || 0));
  R2.forEach((jr, j) => {
    const r = r0 + j * (B + 6), c = hx(j ? ZON : OUD);
    g.strokeStyle = k.vlak; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    jr.forEach((v, n) => {
      if (!(v > 0)) return;
      const f = v / mx, q = an(n + 0.5), l = 1 + f * (B - 1);
      g.strokeStyle = rgb(mix(c.map((x) => x * 0.62), c, f)); g.lineWidth = Math.max(1.1, (((r + l / 2) * 2 * Math.PI) / 365) * 0.85);
      g.beginPath(); g.moveTo(cx + Math.cos(q) * r, cy + Math.sin(q) * r); g.lineTo(cx + Math.cos(q) * (r + l), cy + Math.sin(q) * (r + l)); g.stroke();
    });
  });
  const R = r0 + 2 * (B + 6), q = an(sel + 0.5);
  g.strokeStyle = k.ink; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + Math.cos(q) * (r0 - 6), cy + Math.sin(q) * (r0 - 6)); g.lineTo(cx + Math.cos(q) * R, cy + Math.sin(q) * R); g.stroke();
  g.font = `500 12px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = k.zacht;
  MND.forEach((m, i) => { const p = an((i + 0.5) * 30.4); g.fillText(m, cx + Math.cos(p) * (R + 7), cy + Math.sin(p) * (R + 7)); });
  g.textBaseline = "alphabetic";
}

export default function Vergelijk({ s, dark }) {
  const jaren = useMemo(() => { const f = Number(s.first?.slice(0, 4) || s.year); return Array.from({ length: Math.max(0, Number(s.year) - f) }, (_, i) => String(Number(s.year) - 1 - i)); }, [s.first, s.year]);
  const [kiesJaar, setJaar] = useState(null);
  const vs = kiesJaar || jaren[0];
  const [vorm, setVorm] = useState("maand");
  const [mnd, setMnd] = useState(Number(s.today.slice(5, 7)) - 1);
  const [dag, setDag] = useState(null);
  const [W, setW] = useState(0);
  const vak = useRef(), cv = useRef(), aan = useRef(false);
  const M = useMemo(() => (vs ? maanden(s, vs) : []), [s, vs]);
  const R2 = useMemo(() => {
    if (!vs) return [[], []];
    const by = Object.fromEntries(s.all.map((x) => [x.date, x.wh / 1000]));
    return [vs, s.year].map((y) => dagen(y).map((x) => by[x] ?? null));
  }, [s, vs]);
  const vandaagN = useMemo(() => Math.max(0, dagen(s.year).indexOf(s.today)), [s.year, s.today]);
  const n = dag ?? vandaagN, H = vorm === "maand" ? 300 : Math.min(372, W);

  useLayoutEffect(() => {
    if (!vak.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(vak.current);
    return () => ro.disconnect();
  }, [vs]);
  useEffect(() => {
    if (!W || !cv.current) return;
    const k = dark ? { ink: "#fff", zacht: "#cfd6ee", vlak: "rgba(255,255,255,.12)", min: "#ff9f8c", plus: "#7be3b4" } : { ink: "#0f1430", zacht: "#4b5270", vlak: "rgba(15,20,48,.09)", min: "#b3341c", plus: "#0f7147" };
    const doe = () => { const g = scherp(cv.current, W, H); if (vorm === "maand") staven(g, W, H, M, mnd, k); else ringen(g, W, H, R2, n, k); };
    doe();
    document.fonts?.ready.then(() => cv.current && doe());
  }, [W, H, M, R2, vorm, mnd, n, dark]);
  if (!vs || !s.all.length) return null;

  const pak = (e) => {
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (vorm === "maand") return setMnd(Math.max(0, Math.min(11, Math.floor((x / r.width) * 12))));
    let a = (Math.atan2(y - r.height / 2, x - r.width / 2) + Math.PI / 2) / (2 * Math.PI);
    if (a < 0) a += 1;
    setDag(Math.min(364, Math.floor(a * 365)));
  };
  const eerlijk = M.filter((m) => m.oud != null && m.nu != null);
  const a = eerlijk.reduce((t, m) => t + m.nu, 0), b = eerlijk.reduce((t, m) => t + m.oud, 0), pct = b ? Math.round(((a - b) / b) * 100) : null;
  const van = M.findIndex((m) => m.oud != null);
  const datum = dagen(s.year)[n], [oud, nieuw] = vorm === "maand" ? [M[mnd].oud, M[mnd].nu] : [R2[0][n], R2[1][n]];
  const w = (v) => (v == null ? "geen data" : `${nf(v, vorm === "maand" ? 0 : 1)} kWh`);
  const verschil = oud > 0 && nieuw != null ? (vorm === "maand" ? Math.round(((nieuw - oud) / oud) * 100) === 0 ? "gelijk" : `${Math.abs(Math.round(((nieuw - oud) / oud) * 100))}% ${nieuw < oud ? "minder" : "meer"}` : `${nf(Math.abs(nieuw - oud), 1)} kWh ${nieuw < oud ? "minder" : "meer"}`) : "";

  return (
    <section className="hz-verg">
      <h2 className="hz-groot">{pct == null ? `${s.year} tot nu ${nf(a)} kWh` : `${s.year} ligt ${Math.abs(pct)}% ${pct < 0 ? "achter" : "voor"} op ${vs}`}</h2>
      <p className="note">{van > 0 ? `Vanaf ${LANG[van]}, tot` : "Tot"} vandaag: {nf(a)} tegen {nf(b)} kWh.{vorm === "maand" ? " Onder elke maand het verschil in %." : ""}</p>
      <div className="hz-rij">
        <div className="seg" role="group" aria-label="Weergave" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[["maand", "Per maand"], ["ring", "Per dag"]].map(([k, l]) => <button key={k} aria-pressed={vorm === k} onClick={() => setVorm(k)}>{l}</button>)}
        </div>
        <div className="hz-jaren" role="group" aria-label="Vergelijk met"><span>naast</span>{jaren.map((y) => <button key={y} aria-pressed={y === vs} onClick={() => setJaar(y)}>{y}</button>)}</div>
      </div>
      <div ref={vak}>
        <canvas ref={cv} style={{ width: W, height: H, display: "block", touchAction: vorm === "maand" ? "pan-y" : "none", cursor: "pointer" }} role="img" aria-label={`Opbrengst ${s.year} naast ${vs}`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); aan.current = true; pak(e); }} onPointerMove={(e) => aan.current && pak(e)} onPointerUp={() => { aan.current = false; }} onPointerCancel={() => { aan.current = false; }} />
      </div>
      <div className="hz-uitleg" aria-live="polite">
        <b>{vorm === "maand" ? `${LANG[mnd]}${M[mnd].lopend ? `, eerste ${Number(s.today.slice(8))} dagen` : ""}` : `${Number(datum.slice(8))} ${LANG[Number(datum.slice(5, 7)) - 1]}`}</b>
        <span><i style={{ background: OUD }} />{vs}: {w(oud)}</span>
        <span><i style={{ background: ZON }} />{s.year}: {w(nieuw)}</span>
        {verschil && <em>{verschil}</em>}
      </div>
    </section>
  );
}
