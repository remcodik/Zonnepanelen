// Dit jaar naast een eerder jaar: per maand als dubbele staven met het verschil in procenten,
// of per dag: een lijn die laat zien hoeveel kWh dit jaar voor- of achterloopt, met daaronder de
// dagen van de gekozen maand naast elkaar. Tik of veeg voor de precieze getallen.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { nf, addDays } from "../format.js";
import { mooi } from "../viz.jsx";
import { FONT, scherp } from "./kleur.js";

const MND = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const LANG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
// Capsule met kleurverloop; de gekozen staaf gloeit in donker.
function capsule(g, x, y, w, h, [boven, onder], gloed) {
  if (h <= 0) return;
  const v = g.createLinearGradient(0, y, 0, y + h);
  v.addColorStop(0, boven); v.addColorStop(1, onder);
  g.save(); g.fillStyle = v;
  if (gloed) { g.shadowColor = onder; g.shadowBlur = 16; }
  g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) / 2); g.fill(); g.restore();
}
const dagen = (y) => { const out = []; for (let x = `${y}-01-01`; x.startsWith(y); x = addDays(x, 1)) if (!x.endsWith("02-29")) out.push(x); return out; };
const DAG = dagen("2001"); // de 365 dagen van een gewoon jaar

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
    const x = i * w, bw = Math.min(11, (w - 5) / 2), mid = x + w / 2;
    if (i === sel) { g.fillStyle = k.vlak; g.beginPath(); g.roundRect(x, 2, w, H - 2, 8); g.fill(); }
    if (m.oud != null) capsule(g, mid - bw - 1, Y(m.oud), bw, b - Y(m.oud), k.oud);
    if (m.nu != null) capsule(g, mid + 1, Y(m.nu), bw, b - Y(m.nu), k.zon, k.gloed && i === sel);
    g.fillStyle = i === sel ? k.ink : k.zacht; g.fillText(MND[i], x + w / 2, b + 17);
    if (m.oud > 0 && m.nu != null) { const p = Math.round(((m.nu - m.oud) / m.oud) * 100); g.fillStyle = p < 0 ? k.min : k.plus; g.fillText(`${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}${w > 40 ? "%" : ""}`, x + w / 2, b + 34); }
  });
}

// Opgeteld verschil per dag vanaf de eerste maand die in beide jaren gemeten is, zodat de lijn
// eindigt op hetzelfde verschil als de kop. Een dag zonder meting telt als 0, net als per maand.
function verschillen(s, vs, van) {
  const by = Object.fromEntries(s.all.map((x) => [x.date, x.wh / 1000])), start = `${String(van + 1).padStart(2, "0")}-01`;
  const oud = dagen(vs), nieuw = dagen(s.year);
  let som = 0;
  return nieuw.map((x, i) => {
    if (van < 0 || x.slice(5) < start || x > s.today) return null;
    som += (by[x] || 0) - (by[oud[i]] || 0);
    if (x.endsWith("02-28") && s.today.slice(5) > "02-28") som += (by[`${s.year}-02-29`] || 0) - (by[`${vs}-02-29`] || 0);
    return som;
  });
}

function verloop(g, W, H, V, sel, gat, k) {
  const goed = V.filter((v) => v != null), b = H - 22, t = 20;
  const hoog = Math.max(10, ...goed), laag = Math.min(-10, ...goed), X = (n) => ((n + 0.5) / 365) * W, Y = (v) => t + ((hoog - v) / (hoog - laag)) * (b - t);
  const m = Number(DAG[sel].slice(5, 7)) - 1, eerste = (i) => DAG.findIndex((x) => Number(x.slice(5, 7)) === i + 1), vak = (i) => [(eerste(i) / 365) * W, i === 11 ? W : (eerste(i + 1) / 365) * W];
  const [x0, x1] = vak(m);
  g.fillStyle = k.vlak; g.beginPath(); g.roundRect(x0, 2, x1 - x0, H - 2, 8); g.fill();
  if (gat) { g.fillStyle = k.vlak; g.fillRect(X(gat.a) - 1, t, X(gat.b) - X(gat.a) + 2, b - t); }
  g.font = `500 12px ${FONT}`; g.lineWidth = 1; g.textAlign = "left";
  const stap = mooi(Math.max(hoog, -laag));
  for (let v = Math.ceil(laag / stap) * stap; v <= hoog; v += stap) {
    g.globalAlpha = v ? 0.28 : 0.9; g.strokeStyle = k.zacht; g.beginPath(); g.moveTo(0, Math.round(Y(v)) + 0.5); g.lineTo(W, Math.round(Y(v)) + 0.5); g.stroke(); g.globalAlpha = 1;
    g.fillStyle = k.zacht; g.fillText(v ? `${v > 0 ? "+" : "−"}${nf(Math.abs(v))} kWh` : "gelijk", 0, Y(v) - 4);
  }
  // Eén keer groen boven de nullijn en één keer rood eronder.
  const n0 = V.findIndex((v) => v != null), n1 = V.findLastIndex((v) => v != null);
  if (n0 >= 0) [[0, Y(0), k.plus], [Y(0), H, k.min]].forEach(([y0, y1, c]) => {
    g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip();
    g.beginPath(); for (let n = n0; n <= n1; n++) g.lineTo(X(n), Y(V[n]));
    g.strokeStyle = c; g.lineWidth = 3; g.lineJoin = "round"; if (k.gloed) { g.shadowColor = c; g.shadowBlur = 14; } g.stroke(); g.shadowBlur = 0;
    const v = g.createLinearGradient(0, Y(y0 ? laag : hoog), 0, Y(0)); v.addColorStop(0, c); v.addColorStop(1, `${c}00`);
    g.lineTo(X(n1), Y(0)); g.lineTo(X(n0), Y(0)); g.closePath(); g.globalAlpha = 0.3; g.fillStyle = v; g.fill();
    g.restore();
  });
  if (gat) {
    const bw = g.measureText(gat.tekst).width;
    g.fillStyle = k.ink; g.fillText(gat.tekst, Math.max(0, Math.min(W - bw, X(gat.b) + 6)), 13);
  }
  if (V[sel] != null) { g.fillStyle = k.grond; g.beginPath(); g.arc(X(sel), Y(V[sel]), 7, 0, 7); g.fill(); g.fillStyle = k.ink; g.beginPath(); g.arc(X(sel), Y(V[sel]), 5, 0, 7); g.fill(); }
  g.textAlign = "center";
  MND.forEach((l, i) => { const [p, q] = vak(i); g.fillStyle = i === m ? k.ink : k.zacht; g.fillText(l, (p + q) / 2, H - 6); });
}

function dagstaven(g, W, H, D, sel, mx, k) {
  const w = W / D.length, b = H - 20, Y = (v) => b - (v / mx) * (b - 6), bw = Math.min(8, (w - 3) / 2), y = Math.round(Y(mooi(mx))) + 0.5;
  g.font = `500 12px ${FONT}`; g.lineWidth = 1;
  D.forEach(([oud, nu], i) => {
    const x = i * w, mid = x + w / 2;
    if (i === sel) { g.fillStyle = k.vlak; g.beginPath(); g.roundRect(x, 2, w, H - 2, 5); g.fill(); }
    if (oud > 0) capsule(g, mid - bw - 0.5, Y(oud), bw, b - Y(oud), k.oud);
    if (nu > 0) capsule(g, mid + 0.5, Y(nu), bw, b - Y(nu), k.zon, k.gloed && i === sel);
    if (i === sel || ((i + 1) % 5 === 0 && Math.abs(i - sel) > 1) || (i === 0 && sel > 1)) { g.textAlign = "center"; g.fillStyle = i === sel ? k.ink : k.zacht; g.fillText(i + 1, mid, b + 15); }
  });
  g.strokeStyle = k.zacht; g.globalAlpha = 0.4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
}

// Tekenvlak dat zijn eigen breedte meet; tik, veeg of pijltjestoets geeft de plek door.
function Doek({ h, teken, label, pak, stap }) {
  const [W, setW] = useState(0);
  const vak = useRef(), cv = useRef(), aan = useRef(false);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(vak.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!W) return;
    const doe = () => cv.current && teken(scherp(cv.current, W, h), W, h);
    doe();
    document.fonts?.ready.then(doe);
  }, [W, h, teken]);
  const op = (e) => { const r = cv.current.getBoundingClientRect(); pak(Math.max(0, Math.min(0.9999, (e.clientX - r.left) / r.width))); };
  return (
    <div ref={vak}>
      <canvas ref={cv} style={{ width: W, height: h, display: "block", touchAction: "pan-y", cursor: "pointer" }} role="img" aria-label={label} tabIndex={0}
        onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); stap(d); } }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); aan.current = true; op(e); }} onPointerMove={(e) => aan.current && op(e)} onPointerUp={() => { aan.current = false; }} onPointerCancel={() => { aan.current = false; }} />
    </div>
  );
}

const klem = (v, max) => Math.max(0, Math.min(max, v));
const kortDag = (iso) => `${Number(iso.slice(8))} ${MND[Number(iso.slice(5, 7)) - 1]}`;

export default function Vergelijk({ s, dark }) {
  const jaren = useMemo(() => { const f = Number(s.first?.slice(0, 4) || s.year); return Array.from({ length: Math.max(0, Number(s.year) - f) }, (_, i) => String(Number(s.year) - 1 - i)); }, [s.first, s.year]);
  const [kiesJaar, setJaar] = useState(null);
  const vs = kiesJaar || jaren[0];
  const [vorm, setVorm] = useState("maand");
  const [mnd, setMnd] = useState(Number(s.today.slice(5, 7)) - 1);
  const [dag, setDag] = useState(null);
  const M = useMemo(() => (vs ? maanden(s, vs) : []), [s, vs]);
  const van = M.findIndex((m) => m.oud != null);
  const R2 = useMemo(() => {
    if (!vs) return [[], []];
    const by = Object.fromEntries(s.all.map((x) => [x.date, x.wh / 1000]));
    return [vs, s.year].map((y) => dagen(y).map((x) => by[x] ?? null));
  }, [s, vs]);
  const V = useMemo(() => (vs ? verschillen(s, vs, van) : []), [s, vs, van]);
  const vandaagN = Math.max(0, DAG.indexOf(`2001${s.today.slice(4)}`));
  const n = dag ?? vandaagN, dm = Number(DAG[n].slice(5, 7)) - 1, d0 = DAG.findIndex((x) => Number(x.slice(5, 7)) === dm + 1), dn = Number(DAG[n].slice(8)) - 1;
  const D = useMemo(() => DAG.flatMap((x, i) => (Number(x.slice(5, 7)) === dm + 1 ? [[R2[0][i], R2[1][i]]] : [])), [R2, dm]);
  const top = Math.max(1, ...D.flat().map((v) => v || 0)) * 1.04; // schaal per maand, anders zie je de winter niet
  // De langste periode zonder opbrengst: vaak de grootste knik in de lijn.
  const gat = useMemo(() => {
    const o = [...s.outages].sort((p, q) => q.n - p.n)[0];
    if (!o) return null;
    const a = DAG.indexOf(`2001${o.from.slice(4)}`), b = DAG.indexOf(`2001${o.to.slice(4)}`);
    if (a < 0 || b < 0 || V[a] == null) return null;
    const kwijt = Math.round((V[a - 1] ?? 0) - V[b]);
    return { a, b, tekst: `${kortDag(o.from)} t/m ${kortDag(o.to)} geen opbrengst${kwijt > 0 ? `: −${nf(kwijt)} kWh` : ""}` };
  }, [s, V]);
  const k = useMemo(() => (dark ? { ink: "#fff", zacht: "#cfd6ee", vlak: "rgba(255,255,255,.07)", min: "#ff9f8c", plus: "#7be3b4", grond: "#10162f", zon: ["#ffe789", "#ff9a2e"], oud: ["#5f6db0", "#3b467c"], gloed: true } : { ink: "#0f1430", zacht: "#4b5270", vlak: "rgba(15,20,48,.06)", min: "#b3341c", plus: "#0f7147", grond: "#ffffff", zon: ["#ffc543", "#e4760c"], oud: ["#c3c6d8", "#a4a8c2"] }), [dark]);
  const tMaand = useCallback((g, W, H) => staven(g, W, H, M, mnd, k), [M, mnd, k]);
  const tLijn = useCallback((g, W, H) => verloop(g, W, H, V, n, gat, k), [V, n, gat, k]);
  const tDag = useCallback((g, W, H) => dagstaven(g, W, H, D, dn, top, k), [D, dn, top, k]);
  if (!vs || !s.all.length) return null;

  const eerlijk = M.filter((m) => m.oud != null && m.nu != null);
  const a = eerlijk.reduce((t, m) => t + m.nu, 0), b = eerlijk.reduce((t, m) => t + m.oud, 0), pct = b ? Math.round(((a - b) / b) * 100) : null;
  const perMaand = vorm === "maand", [oud, nieuw] = perMaand ? [M[mnd].oud, M[mnd].nu] : [R2[0][n], R2[1][n]];
  const w = (v) => (v == null ? "geen data" : `${nf(v, perMaand ? 0 : 1)} kWh`);
  const p = oud > 0 && nieuw != null ? Math.round(((nieuw - oud) / oud) * 100) : null;
  const verschil = p == null ? "" : perMaand ? (p === 0 ? "gelijk" : `${Math.abs(p)}% ${p < 0 ? "minder" : "meer"}`) : `${nf(Math.abs(nieuw - oud), 1)} kWh ${nieuw < oud ? "minder" : "meer"}`;
  const stand = V[n] == null ? null : Math.round(V[n]);
  const kies = (i) => setDag(klem(i, 364));

  const cijfers = (
    <div className="hz-uitleg" aria-live="polite">
      <b>{perMaand ? `${LANG[mnd]}${M[mnd].lopend ? `, eerste ${Number(s.today.slice(8))} dagen` : ""}` : `${dn + 1} ${LANG[dm]}`}</b>
      <span><i style={{ background: k.oud[0] }} />{vs}: {w(oud)}</span>
      <span><i style={{ background: k.zon[1] }} />{s.year}: {w(nieuw)}</span>
      {verschil && <em>{verschil}</em>}
      {!perMaand && stand != null && <span className="hz-stand">Opgeteld tot en met die dag: {stand === 0 ? "gelijk" : `${nf(Math.abs(stand))} kWh ${stand < 0 ? "achter" : "voor"}`}</span>}
    </div>
  );

  return (
    <section className="hz-verg">
      <h2 className="hz-groot">{pct == null ? `${s.year} tot nu ${nf(a)} kWh` : pct === 0 ? `${s.year} ligt gelijk met ${vs}` : `${s.year} ligt ${Math.abs(pct)}% ${pct < 0 ? "achter" : "voor"} op ${vs}`}</h2>
      <p className="note">{van > 0 ? `Vanaf ${LANG[van]}, tot` : "Tot"} vandaag: {nf(a)} tegen {nf(b)} kWh.{perMaand ? " Onder elke maand het verschil in %." : ""}</p>
      <div className="hz-rij">
        <div className="seg" role="group" aria-label="Weergave" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {[["maand", "Per maand"], ["dag", "Per dag"]].map(([key, l]) => <button key={key} aria-pressed={vorm === key} onClick={() => setVorm(key)}>{l}</button>)}
        </div>
        <div className="hz-jaren" role="group" aria-label="Vergelijk met"><span>naast</span>{jaren.map((y) => <button key={y} aria-pressed={y === vs} onClick={() => setJaar(y)}>{y}</button>)}</div>
      </div>
      {perMaand ? (
        <>
          <Doek key="maand" h={300} teken={tMaand} label={`Opbrengst per maand, ${s.year} naast ${vs}`} pak={(f) => setMnd(Math.floor(f * 12))} stap={(d) => setMnd(klem(mnd + d, 11))} />
          {cijfers}
        </>
      ) : (
        <>
          <h3 className="hz-vk">Hoeveel {s.year} voor- of achterloopt</h3>
          <Doek key="lijn" h={170} teken={tLijn} label={`Opgeteld verschil tussen ${s.year} en ${vs} door het jaar heen`} pak={(f) => kies(Math.floor(f * 365))} stap={(d) => kies(n + d)} />
          {cijfers}
          <h3 className="hz-vk">Elke dag in {LANG[dm]} <small>lijn = {nf(mooi(top))} kWh</small></h3>
          <Doek key="dagen" h={130} teken={tDag} label={`Opbrengst per dag in ${LANG[dm]}, ${s.year} naast ${vs}`} pak={(f) => kies(d0 + Math.floor(f * D.length))} stap={(d) => kies(n + d)} />
        </>
      )}
    </section>
  );
}
