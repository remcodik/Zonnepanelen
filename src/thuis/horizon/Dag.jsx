// Dag: de hele dag op één scherm, zonder scrollen. De witte lijn is nu en loopt vanzelf mee;
// even vasthouden en dan slepen (of de pijltjes) laat een ander moment zien, daarna springt hij terug naar nu.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getJson } from "../api.js";
import { leesDag, bewaarDag } from "../laatst.js";
import { solar, expectation } from "../derive.js";
import { tariffFor, opwekWaarde } from "../../calc.js";
import { nf, euro, nlDate } from "../format.js";
import { laadStatus } from "../laadstatus.js";
import { toMin } from "../werkweek.js";
import { rainSummary } from "../rain.js";
import { weerOp, metRadar, regenStraks } from "../weer.js";
import WeerIco from "../WeerIco.jsx";
import { VasteActies } from "../screens/Acties.jsx";
import Dagvak from "./Dagvak.jsx";
import NuAan from "./NuAan.jsx";
import { useKlok, WekkerStand } from "../klok.jsx";
import { bijTerugkomst } from "../terug.js";
import { buildDay, verdeling, dichtbij, hm, kw, clamp } from "./model.js";
import { tekenDag } from "./tekenDag.js";
import { lucht, inkt, rgb, scherp, PALET } from "./kleur.js";
import { useThema } from "../thema.js";
import { Icon, P } from "../icons.jsx";

const TERUG_MS = 25000; // zo lang blijft een versleept moment staan
const VAST_MS = 350; // zo lang vasthouden voordat slepen begint, zodat een losse tik niets verschuift
const SOORT = { live: "Live gemeten", gemeten: "Gemeten", geschat: "Verloop geschat", niets: "Niet gemeten", verwacht: "Verwachting", voorbeeld: "Zon echt, huis is voorbeeld" };

// Gemeten verloop van vandaag uit Home Assistant, elke 5 minuten bijgewerkt.
function useLog(live) {
  const [log, setLog] = useState(leesDag);
  useEffect(() => {
    if (!live) return setLog(null);
    const load = () => document.visibilityState === "visible" && getJson("/api/thuis/dag").then((r) => { setLog(r); bewaarDag(r); }).catch(() => {});
    load();
    const t = setInterval(load, 5 * 60000);
    const klaar = bijTerugkomst(load);
    return () => { clearInterval(t); klaar(); };
  }, [live]);
  return log;
}

// Eén punt van de stroom: symbool met het vermogen erachter. De naam is er voor VoiceOver.
function Punt({ naam, icoon, kleur, w, extra, zon, uit, leeg, onClick, rechts }) {
  return (
    <button className={`hz-punt${rechts ? " r" : ""}${uit ? " uit" : ""}${leeg ? " leeg" : ""}`} aria-label={[naam, w, extra, zon && `${zon} zon`].filter(Boolean).join(", ")} aria-hidden={leeg || undefined} tabIndex={leeg ? -1 : undefined} onClick={onClick}>
      <Icon d={P[icoon]} size={24} style={{ color: uit ? undefined : kleur }} />
      <b>{w}</b>{extra && <i>{extra}</i>}{zon && <i className="zon"><Icon d={P.zon} size={13} sw={2.4} />{zon}</i>}
    </button>
  );
}

export default function Dag({ d, ctx: plan, now, go, knoppen, melding, morgen }) {
  const klok = useKlok();
  const { dark } = useThema(), pal = PALET[dark ? "donker" : "licht"];
  const ctx = useMemo(() => ({ ...plan, klok }), [plan, klok]);
  const log = useLog(d.live);
  const [dag, setDag] = useState(morgen ? 1 : 0); // #nu/morgen (widget Zon morgen)
  const [kies, setKies] = useState(null); // versleept moment; null = meelopen met nu
  const [intro, setIntro] = useState(null);
  const minuut = Math.floor(now / 30000);
  const D = useMemo(() => buildDay(d, ctx, log, dag, now), [d.energy, d.forecast, d.history, d.summary, d.prices, d.rain, d.daily, d.agenda, ctx.plan, ctx.wk, ctx.week, klok, log, dag, minuut]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = kies ?? intro ?? D.nu ?? 12;
  // Zonder netmeting is niet te zeggen waar de zon heen gaat: dan geen stromen tekenen.
  const punt = D.at(t), isNu = kies == null && dag === 0;
  const f = { ...punt, leeg: dag === 0 && (punt.kind === "niets" || (isNu && d.energy.net == null)) }, v = verdeling(f);
  const ink = rgb(inkt(lucht(D.alt(t), D.cloud, dark)));
  // De pagina achter de app krijgt de kleur van de lucht (zonder de intro), zodat de statusbalk erbij past.
  const boven = lucht(D.alt(kies ?? D.nu ?? 12), D.cloud, dark), rand = rgb(boven[0]), schema = inkt(boven)[0] > 128 ? "dark" : "light";
  useLayoutEffect(() => {
    const st = document.documentElement.style;
    st.setProperty("--lucht", rand);
    st.setProperty("--schema", schema);
    return () => { st.removeProperty("--lucht"); st.removeProperty("--schema"); };
  }, [rand, schema]);
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const ex = useMemo(() => expectation(d), [d.history, d.forecast]); // eslint-disable-line react-hooks/exhaustive-deps

  const root = useRef(), cv = useRef(), mid = useRef(), flow = useRef(), maat = useRef(null), beeld = useRef();
  beeld.current = { D, t, f, dark };

  // Maten van de vakken op de pagina, zodat de tekening op elk scherm past.
  useLayoutEffect(() => {
    const meet = () => {
      const r = root.current.getBoundingClientRect(), m = mid.current.getBoundingClientRect(), q = flow.current;
      const y = (el) => { const b = el.getBoundingClientRect(); return b.top - r.top + b.height / 2; };
      const gap = q.querySelector(".hz-lint").getBoundingClientRect();
      const l = [...q.querySelectorAll(".hz-punt:not(.r)")].map(y), rr = [...q.querySelectorAll(".hz-punt.r")].map(y);
      maat.current = { W: r.width, H: r.height, pad: r.width > 700 ? 28 : 12, huis: r.width > 700 ? 36 : 25, mid: { y: m.top - r.top, h: m.height }, flow: { x0: gap.left - r.left + 5, x1: gap.right - r.left - 5, l, r: rr, max: clamp((rr[1] - rr[0]) * 0.9, 24, 56) } };
      teken(0);
    };
    const ro = new ResizeObserver(meet);
    [root.current, mid.current, flow.current, flow.current.querySelector(".hz-lint")].forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function teken(ts) {
    const L = maat.current, el = cv.current;
    if (!L || !el || !L.W) return;
    const b = beeld.current;
    tekenDag(scherp(el, L.W, L.H), L, b.D, b.t, b.f, ts, b.dark);
  }

  // Beweging: ~30 beelden per seconde, alleen als het scherm zichtbaar is.
  useEffect(() => {
    const rust = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf, last = 0;
    const loop = (ts) => {
      if (ts - last > 32) { last = ts; teken(ts); }
      raf = requestAnimationFrame(loop);
    };
    const start = () => { cancelAnimationFrame(raf); if (rust.matches) teken(0); else raf = requestAnimationFrame(loop); };
    start();
    rust.addEventListener("change", start);
    document.fonts?.ready.then(() => teken(0));
    return () => { cancelAnimationFrame(raf); rust.removeEventListener("change", start); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) teken(0); });

  // Eén keer per sessie: de dag rolt in tweeënhalve seconde van de ochtend naar nu.
  useEffect(() => {
    if (sessionStorage.getItem("hz:intro") || window.matchMedia("(prefers-reduced-motion: reduce)").matches || D.nu == null || D.nu < 6) return;
    let raf, t0;
    const stap = (ts) => {
      t0 ??= ts;
      const q = (ts - t0) / 2500;
      if (q >= 1) { sessionStorage.setItem("hz:intro", "1"); setIntro(null); return; }
      setIntro(5 + (beeld.current.D.nu - 5) * (1 - Math.pow(1 - q, 3)));
      raf = requestAnimationFrame(stap);
    };
    raf = requestAnimationFrame(stap);
    return () => { cancelAnimationFrame(raf); setIntro(null); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Vanzelf terug naar nu.
  useEffect(() => {
    if (kies == null && dag === 0) return;
    const x = setTimeout(() => { setKies(null); setDag(0); }, TERUG_MS);
    return () => clearTimeout(x);
  }, [kies, dag]);
  // App opnieuw geopend: altijd bij nu beginnen.
  useEffect(() => {
    const terug = () => { if (document.visibilityState === "visible") { setKies(null); setDag(0); } };
    document.addEventListener("visibilitychange", terug);
    return () => document.removeEventListener("visibilitychange", terug);
  }, []);

  const sleep = useRef(false), druk = useRef(null);
  const [pakt, setPakt] = useState(false); // tijdlijn is vastgepakt
  const [tip, setTip] = useState(false);
  useEffect(() => { if (!tip) return; const x = setTimeout(() => setTip(false), 2500); return () => clearTimeout(x); }, [tip]);
  useEffect(() => () => clearTimeout(druk.current?.x), []);
  const begin = (clientX) => { druk.current = null; sleep.current = true; setPakt(true); setTip(false); uitX({ clientX }); };
  const neer = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") return begin(e.clientX);
    clearTimeout(druk.current?.x);
    const p = { x0: e.clientX, y0: e.clientY };
    p.x = setTimeout(() => begin(p.x0), VAST_MS);
    druk.current = p;
  };
  const beweeg = (e) => {
    if (sleep.current) return uitX(e);
    const p = druk.current;
    if (p && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 12) { clearTimeout(p.x); druk.current = null; setTip(true); }
  };
  const los = (e) => {
    if (druk.current) { clearTimeout(druk.current.x); druk.current = null; if (e.type === "pointerup") setTip(true); }
    sleep.current = false;
    setPakt(false);
  };
  const zet = (q) => { setIntro(null); const e = dichtbij(D.events, q, 0.15); q = clamp(e ? e.t : q, 0, 23.99); setKies(D.nu != null && Math.abs(q - D.nu) < 0.12 ? null : q); };
  const uitX = (e) => { const r = root.current.getBoundingClientRect(); zet(((e.clientX - r.left) / r.width) * 24); };
  const naarDag = (n) => { setIntro(null); setDag(n); setKies(n === 0 ? null : ctx.wk?.dayOffset === n ? toMin(ctx.wk.depart) / 60 : 12); };

  const D1 = useMemo(() => (dag === 0 ? buildDay(d, ctx, null, 1, now) : null), [d.forecast, d.prices, d.daily, ctx.plan, ctx.wk, ctx.week, klok, dag, minuut]); // eslint-disable-line react-hooks/exhaustive-deps
  const zonPrijs = opwekWaarde(tariffFor(d.settings?.tariffs, nlDate(now)), nlDate(now));
  const dagKwh = s.todayWh != null ? s.todayWh / 1000 : null;
  const live = kies == null && dag === 0;
  const moment = live || intro != null ? null : dichtbij(D.events, t, 0.25)?.zin; // alleen bij een ander moment: wat er dan gebeurt
  // Op dit moment: wat niet gemeten is wordt een streepje, geen 0.
  const e = d.energy;
  const meet = (w, tekst) => (f.kind === "niets" || (isNu && w == null) ? "–" : tekst);
  const vanNet = v.nh + v.na;
  const deel = (a, b) => (a > 0.004 && b > 0.004 ? `${Math.round((a / b) * 100)}%` : null); // aandeel eigen zon
  // Auto: het vermogen als hij laadt, anders waar hij is of hoe vol hij is.
  const soc = d.car.soc == null ? "–" : `${nf(d.car.soc)}%`, stand = laadStatus(d.car, ctx.nuVol.start);
  const autoW = f.car > 0.05 ? kw(f.car) : isNu && stand.bezig ? stand.kort : dag === 0 && D.autoPlek === "weg" ? "weg" : soc;
  const autoLang = f.car > 0.05 ? "laadt" : isNu ? stand.lang : "laadt niet";

  // Het weer op het getoonde moment. Nu met Buienradar (2 uur vooruit), op een ander moment met de verwachting per uur.
  const datum = nlDate(now + dag * 864e5), radar = live ? rainSummary(d.rain) : null, weer = metRadar(weerOp(d.forecast, datum, live ? D.nu : t), radar);
  const nat = !weer ? null : live ? (radar ? radar.text.toLowerCase() : regenStraks(d.forecast, datum, D.nu)) : weer.mm == null ? null : weer.mm >= 0.1 ? `${nf(weer.mm, 1)} mm` : weer.pp >= 50 ? `${weer.pp}% kans op neerslag` : "droog";

  // Hierna: wat bovenaan al staat (wekker, regen) niet nog eens. Staand zijn er twee regels te zien,
  // dus zon op en onder komen er alleen bij als er minder dan twee andere dingen zijn.
  const staatAl = (e) => (live || intro != null) && (e.kort === "Wekker" || (e.kort === "Regen" && weer));
  const later = [...D.events.filter((e) => e.t > t + 0.25), ...(D1 ? D1.events.map((e) => ({ ...e, morgen: true })) : [])].filter((e, _, lijst) => !e.agenda && !staatAl(e) && !lijst.some((x) => x !== e && x.kort === `${e.kort} buiten`)); // afval één keer: eerst buiten zetten, daarna pas het ophalen
  const isZon = (e) => e.kort === "Zon op" || e.kort === "Zon onder";
  const nuttig = later.filter((e) => !isZon(e)).slice(0, 4), zon = later.filter(isZon).slice(0, Math.max(0, 2 - nuttig.length));
  const straks = later.filter((e) => nuttig.includes(e) || zon.includes(e));

  return (
    <div className="hz-dag" ref={root}>
      <canvas ref={cv} aria-hidden="true" />
      <header className="hz-top" style={{ color: ink }}>
        <div role="group" aria-label="Dag" className="hz-dagen">
          {["Vandaag", "Morgen"].map((l, i) => <button key={l} aria-pressed={dag === i} onClick={() => naarDag(i)}>{l}</button>)}
        </div>
        {knoppen}
      </header>
      {melding}
      <div className="hz-kop" style={{ color: ink }}>
        <button className="hz-tijd" onClick={() => naarDag(0)} aria-label={live ? `Het is ${hm(t)}` : `${hm(t)}, tik om terug te gaan naar nu`}>{hm(t)}</button>
        <div className="hz-meta">
          <span className="hz-datum">{kies != null && dag === 0 ? SOORT[f.kind] : new Date(now + dag * 864e5).toLocaleDateString("nl-NL", { timeZone: "Europe/Amsterdam", weekday: "long", day: "numeric", month: "long" })}</span>
          {weer && <button className="hz-weer" onClick={() => go("nu", "alles")}><WeerIco soort={weer.soort} /><b>{weer.temp}°</b>{nat && <span>, {nat}</span>}</button>}
          {live || intro != null ? <WekkerStand k={klok} go={go} /> : <button className="hz-nu" onClick={() => naarDag(0)}>Terug naar nu</button>}
        </div>
        <Dagvak d={d} now={now} go={go} />
      </div>
      <div className="hz-mid" ref={mid} role="slider" tabIndex={0} aria-label="Tijd van de dag" aria-valuemin={0} aria-valuemax={24} aria-valuenow={Math.round(t * 4) / 4} aria-valuetext={`${hm(t)}, zon ${kw(f.pv)}, huis ${kw(f.hu)}, auto ${kw(f.car)}`}
        onPointerDown={neer} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { const st = { ArrowRight: 0.25, ArrowLeft: -0.25 }[e.key]; if (st) { e.preventDefault(); setKies(clamp(t + st, 0, 23.99)); } if (e.key === "Escape") naarDag(0); }}>
        {(moment || pakt || tip) && <span className="hz-tip" role="status">{moment || (pakt ? "Sleep naar links of rechts" : "Houd even vast om te slepen")}</span>}
      </div>

      <div className="hz-onder">
        {(live || intro != null) && <NuAan d={d} log={log} now={now} go={go} />}
        <div className="hz-kort">
          <button onClick={() => go("nu", "alles")}>
            <span>Dak vandaag</span>
            <b>{dagKwh != null ? `${nf(dagKwh, 1)} kWh` : "geen meting"}{ex?.today != null && <i> van {nf(ex.today, ex.today < 10 ? 1 : 0)} verwacht</i>}</b>
            <em>{[dagKwh != null && zonPrijs != null && `≈ ${euro(dagKwh * zonPrijs)}`, ex?.tomorrow != null && `morgen ${nf(ex.tomorrow, ex.tomorrow < 10 ? 1 : 0)} kWh`].filter(Boolean).join(", ")}</em>
          </button>
          <button onClick={() => (straks[0]?.go ? go(...straks[0].go) : go("nu", "alles"))} className="hz-hierna">
            <span>Hierna</span>
            {straks.map((e, i) => <b key={`${e.t}${e.kort}${i}`}><i>{e.morgen && "morgen "}{hm(e.t)}</i> {e.kort}</b>)}
            {!straks.length && <b>Niets gepland</b>}
          </button>
        </div>
        <div className="hz-flow" ref={flow}>
          <div className="hz-kol">
            <Punt naam="Zon" icoon="zon" kleur={pal.zon} w={meet(e.zon, `${f.circa ? "± " : ""}${kw(f.pv)}`)} uit={f.pv < 0.005} onClick={() => go("inzicht", "zon")} />
            <Punt naam="Van het net" icoon="mast" kleur={pal.net} w={meet(e.net, kw(vanNet))} uit={vanNet < 0.005} leeg={v.zn >= 0.005} onClick={() => go("inzicht", "prijzen")} />
          </div>
          <div className="hz-lint" />
          <div className="hz-kol">
            <Punt rechts naam="Huis" icoon="huis" kleur="currentColor" w={meet(e.huis, `${f.circa ? "± " : ""}${kw(f.hu)}`)} zon={deel(v.zh, f.hu)} onClick={() => go("inzicht", "zuinig")} />
            <Punt rechts naam={`Auto, ${autoLang}`} icoon="laden" kleur={pal.auto} w={autoW} extra={d.car.soc != null && autoW !== soc ? soc : null} zon={deel(v.za, f.car)} uit={f.car < 0.05} onClick={() => go("laden")} />
            <Punt rechts naam="Terug naar het net" icoon="mast" kleur={pal.net} w={meet(e.net, kw(v.zn))} uit={v.zn < 0.005} leeg={v.zn < 0.005} onClick={() => go("inzicht", "prijzen")} />
          </div>
        </div>
        <div className="hz-pins"><VasteActies d={d} go={go} ctx={ctx} /></div>
      </div>
    </div>
  );
}
