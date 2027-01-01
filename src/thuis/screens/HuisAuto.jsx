// Inzicht > Stroom, bovenaan: wat het huis gebruikt, los van de auto, en waar dat in zit.
// Op de auto valt niet te besparen (wordt vergoed), dus staaf, conclusie en kosten gaan over het huis.
// Elke staaf is gesplitst in wat altijd aan staat en de rest: het eerste is waar blijvend besparen zit.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { nf, euro, hh, nlDate, nlHour, dayLabel, addDays } from "../format.js";
import { tariffFor } from "../../calc.js";
import { periodes, kostenVan, som, sluipNu, perVak, gemPerVak, laatste, waarHetInZit, NA_DAGEN } from "../verbruik.js";
import { stroomOpDag } from "../../../api/_lib/gemiddelde.js";
import { DeltaChip, Maatlijn, Q, mooi } from "../viz.jsx";
import { useDoelen } from "../doelen.js";
import { useStekker } from "../stekker.js";
import { hoortBij } from "../../../api/_lib/notities.js";
import Notities, { Notitie } from "./Notities.jsx";
import Uitklap from "./Uitklap.jsx";

const k1 = (v) => nf(v, 1);
const SOORT = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"]];
const TOEN = { week: "dan de week ervoor", maand: "dan de maand ervoor" };

// Staven huis, met de auto er bovenop als dat aan staat. Een stip onder de staaf = toen laadde de auto.
// vast = deel dat altijd aan staat (de bodem, donker); norm = streepje op wat normaal is.
// merk = hier is iets veranderd: een streepje aan de linkerkant van het vak, met een bolletje bovenaan.
// doel = streepjeslijn. Is die voor elk vak gelijk en is er een doelNaam, dan één lijn met die naam rechts ernaast.
export function Staven({ vakken, metAuto, sel, onKies, hoogte = 150, dicht = false, groep, fmt, eenheid = "kWh", maat = true, doelNaam }) {
  const max = Math.max(0.1, ...vakken.map((x) => Math.max(x.norm || 0, (x.doel || 0) * 1.04, x.huis + (metAuto ? x.auto : 0)))) * (vakken.some((x) => x.merk) ? 1.12 : 1); // ruimte voor het bolletje
  const h = (v) => `${(v / max) * 100}%`, doel = doelNaam && vakken[0]?.doel > 0 ? vakken[0].doel : null;
  return (
    <div className={`va-staven${dicht ? " dicht" : ""}${!dicht && vakken.length > 10 ? " krap" : ""}${doel ? " naam" : ""}`} role="group" aria-label={groep} style={{ height: hoogte }}>
      {maat && <Maatlijn max={max} eenheid={eenheid} onder={32} />}
      {doel && <span className="va-doel" aria-hidden="true" style={{ bottom: `calc(32px + (100% - 32px) * ${(doel / max).toFixed(4)})` }}><em>{doelNaam}</em></span>}
      {vakken.map((x) => {
        const vast = Math.min(x.vast || 0, x.huis);
        return (
          <button key={x.k} aria-pressed={x.k === sel} aria-label={fmt(x)} title={fmt(x)} onClick={() => onKies(x.k)}>
            <span>
              {metAuto && x.auto > 0 && <i className="auto" style={{ height: h(x.auto) }} />}
              {x.huis - vast > 0 && <i className={`huis${x.loopt ? " loopt" : ""}`} style={{ height: h(x.huis - vast) }} />}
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
    </div>
  );
}

// Lege vakken van voor de eerste meting weglaten, maar nooit minder dan 7 vakken over.
export function zonderLeegBegin(vakken) {
  const i = vakken.findIndex((x) => x.dagen);
  return vakken.slice(Math.max(0, Math.min(i < 0 ? 0 : i, vakken.length - 7)));
}

// Kopje boven de staven: je gemiddelde per dag vóór en na de wijziging, boven de staven waar het bij hoort.
function VoorNaKop({ vakken, pomp, naam }) {
  const p = pomp?.huis, na = p?.na?.n >= NA_DAGEN ? p.na.v : null;
  if (!p) return null;
  const nv = vakken.filter((x) => x.tot < pomp.op).length, nn = vakken.filter((x) => x.van > pomp.op).length, naast = nv > 0 && vakken.some((x) => x.dagen && x.tot < pomp.op);
  return (
    <div className={`va-vn${naast ? "" : " los"}${naam ? " naam" : ""}`}>
      <span style={{ flexGrow: nv }}>vóór {pomp.kort} <b className="num">{k1(p.voor.v)}</b></span>
      <span style={{ flexGrow: nn }}>sindsdien <b className="num">{na == null ? "nog te kort" : k1(na)}</b></span>
    </div>
  );
}

// Wat de streepjeslijn betekent, met het getal erbij.
export function Lijnen({ doel, fmt }) {
  return doel == null ? null : <div className="va-lijnen"><span><s className="doel" />doel <b className="num">{fmt(doel)}</b></span></div>;
}

// Eén gekozen staaf tegen doel en gemiddelde: hoeveel erboven of eronder.
export function Tegen({ v, doel, gem, fmt, voor, sinds }) {
  const deel = (naam, x) => { const d = v - x, t = fmt(Math.abs(d)); return t === fmt(0) ? <span>gelijk aan {naam}</span> : <span><b className="num">{t}</b> {d > 0 ? "boven" : "onder"} {naam}</span>; };
  if (!(doel > 0) && !(gem > 0) && !(voor > 0)) return null;
  return <div className="va-tegen">{doel > 0 && deel("je doel", doel)}{gem > 0 && deel("gem. 1 persoon", gem)}{voor > 0 && deel(`jouw gemiddelde vóór ${sinds}`, voor)}</div>;
}

const GEEN = [];
const bijStroom = (lijst) => (lijst || GEEN).filter((n) => hoortBij(n, "stroom"));

// Een dag als landschap: de bodem is wat altijd aan staat, de bergen wat je zelf aanzet. De stippellijn is je normale dag.
// Tik, sleep of gebruik de pijltjes om een uur te kiezen. Een uur zonder meting is een gat.
const BH = 156, BT = 12, BO = 132;
function Berg({ vakken, metAuto, vast, sel, onKies, fmt }) {
  const verloop = useId(), vlak = useRef(null), [BR, setBR] = useState(350);
  useEffect(() => { const o = new ResizeObserver(([e]) => e.contentRect.width && setBR(Math.round(e.contentRect.width))); o.observe(vlak.current); return () => o.disconnect(); }, []);
  const tot = (x) => x.huis + (metAuto ? x.auto : 0);
  const max = Math.max(0.1, vast * 1.5, ...vakken.map((x) => Math.max(tot(x), x.norm || 0))) * 1.06;
  const X = (i) => ((i + 0.5) / 24) * BR, Y = (v) => BO - (v / max) * (BO - BT), p = (n) => n.toFixed(1);
  const stukken = vakken.reduce((l, x) => { if (x.leeg) l.push([]); else l.at(-1).push(x); return l; }, [[]]).filter((l) => l.length);
  // Vloeiend, met vlakke raaklijnen: de lijn komt nooit boven of onder wat er gemeten is.
  const boog = (l, f) => {
    const punten = [[X(l[0].k - 0.5), Y(f(l[0]))], ...l.map((x) => [X(x.k), Y(f(x))]), [X(l.at(-1).k + 0.5), Y(f(l.at(-1)))]];
    return punten.slice(1).reduce((d, [x, y], i) => { const [u, w] = punten[i], m = p((u + x) / 2); return `${d}C${m} ${p(w)} ${m} ${p(y)} ${p(x)} ${p(y)}`; }, `M${p(punten[0][0])} ${p(punten[0][1])}`);
  };
  const dicht = (l, f) => `${boog(l, f)}V${BO}H${p(X(l[0].k - 0.5))}Z`;
  const bodem = (x) => Math.min(vast, x.huis), norm = vakken.every((x) => x.norm > 0), maat = mooi(max);
  const raak = (e) => { const r = e.currentTarget.getBoundingClientRect(); onKies(Math.max(0, Math.min(23, Math.floor(((e.clientX - r.left) / r.width) * 24)))); };
  const toets = (e) => { const n = { ArrowLeft: sel.k - 1, ArrowRight: sel.k + 1, Home: 0, End: 23 }[e.key]; if (n == null) return; e.preventDefault(); onKies(Math.max(0, Math.min(23, n))); };
  return (
    <svg ref={vlak} className="bg" height={BH} viewBox={`0 0 ${BR} ${BH}`} role="slider" tabIndex={0} aria-label="Stroom per uur" aria-valuemin={0} aria-valuemax={23} aria-valuenow={sel.k} aria-valuetext={fmt(sel)} onKeyDown={toets}
      onPointerDown={raak} onPointerMove={(e) => (e.pointerType === "mouse" || e.buttons) && raak(e)}>
      <defs><linearGradient id={verloop} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="top" /><stop offset="1" className="voet" /></linearGradient></defs>
      <path className="maat" d={`M0 ${p(Y(maat))}H${BR}`} /><text className="nm" x="0" y={Y(maat) - 4}>{nf(maat, maat < 1 ? 1 : 0)} kWh</text>
      {stukken.map((l) => <g key={l[0].k}>
        {metAuto && l.some((x) => x.auto > 0) && <path className="auto" d={dicht(l, tot)} />}
        <path d={dicht(l, (x) => x.huis)} className="leeg" />
        <path d={dicht(l, (x) => x.huis)} fill={`url(#${verloop})`} />
        <path className="bodem" d={dicht(l, bodem)} />
        <path className="lijn" d={boog(l, (x) => x.huis)} />
      </g>)}
      {norm && <path className="norm" d={boog(vakken, (x) => x.norm)} />}
      {vakken.filter((x) => x.merk).map((x) => <path key={x.k} className="merk" d={`M${p(X(x.k - 0.5))} 4V${BO}`} />)}
      <path className="kies" d={`M${p(X(sel.k))} ${sel.leeg ? BT : p(Y(tot(sel)))}V${BO}`} />
      {!sel.leeg && <circle cx={X(sel.k)} cy={Y(tot(sel))} r="5" />}
      <path className="grond" d={`M0 ${BO}H${BR}`} />
      {[0, 6, 12, 18, 24].map((u) => <text key={u} x={(u / 24) * BR} y={BH - 6} textAnchor={u === 0 ? "start" : u === 24 ? "end" : "middle"}>{u}</text>)}
    </svg>
  );
}

function PerUur({ v, dag, metAuto, vast, notities }) {
  const [uur, setUur] = useState(null);
  const vakken = useMemo(() => {
    const by = new Map(v.uren.filter(([t]) => nlDate(t) === dag).map(([t, huis, auto]) => [nlHour(t), { huis, auto }]));
    return by.size ? Array.from({ length: 24 }, (_, i) => ({ k: i, huis: 0, auto: 0, norm: v.profiel?.[i]?.huis, leeg: !by.has(i), merk: notities.some((n) => n.tijd && Number(n.tijd.slice(0, 2)) === i), ...by.get(i) })) : null;
  }, [v.uren, v.profiel, dag, notities]);
  if (!vakken) return null;
  const top = vakken.reduce((a, b) => (b.huis > a.huis ? b : a)), s = vakken[uur] || top;
  const wat = (x) => (x.leeg ? "niet gemeten" : `${nf(x.huis, 2)} kWh`);
  const fmt = (x) => `${hh(x.k)} tot ${hh(x.k + 1)} uur: ${wat(x)}${x.norm ? `, normaal ${nf(x.norm, 2)}` : ""}${x.auto > 0 ? `, auto ${k1(x.auto)} kWh` : ""}`;
  return (
    <div className="va-uur">
      <div className="va-regel"><span>{uur == null ? "Piek, " : ""}{hh(s.k)} tot {hh(s.k + 1)} uur</span><b className="num">{wat(s)}</b>{s.norm > 0 && <small>normaal {nf(s.norm, 2)}</small>}</div>
      <Berg vakken={vakken} metAuto={metAuto} vast={vast} sel={s} onKies={setUur} fmt={fmt} />
      {s.norm > 0 && <div className="va-legenda"><span><s className="norm" />normaal op dat uur</span></div>}
    </div>
  );
}

const dagenTekst = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
export const Cijfer = ({ naam, v, eenheid, sub }) => <div><span>{naam}</span><b className="num">{v}<small> {eenheid}</small></b><small>{sub}</small></div>;

export default function HuisAuto({ v, demo, tariffs, nuW, pomp, nt }) {
  const lijst = useMemo(() => bijStroom(nt.lijst), [nt.lijst]);
  const [soort, setSoort] = useState("dag");
  const [metAuto, setMetAuto] = useState(false);
  const [kies, setKies] = useState(null);
  const { doel, gem: cbs } = useDoelen();
  const sluip = useMemo(() => sluipNu(v.dagen, v.vanaf), [v.dagen, v.vanaf]);
  const vakken = useMemo(() => zonderLeegBegin(periodes(v.dagen, soort)).map((x) => ({ ...x, notities: lijst.filter((n) => n.date >= x.van && n.date <= x.tot) })).map((x) => ({ ...x, merk: x.notities.length > 0, vast: som(x.list, (d) => ((d.sluip ?? sluip ?? 0) / 1000) * d.uren), doel: perVak(x, soort, doel?.huis), gem: gemPerVak(x, soort, cbs?.kwh) })), [v.dagen, soort, sluip, doel, cbs, lijst]);
  const met = vakken.filter((x) => x.dagen);
  const sel = met.find((x) => x.k === kies) || (soort === "dag" ? met.findLast((x) => !x.loopt && x.list[0].vol) : null) || met.at(-1);
  if (!sel) return null;

  const doelNaam = soort === "dag" && doel?.huis ? `doel ${k1(doel.huis)}` : null;
  const vol = laatste(v.dagen.filter((d) => d.vol), 7, v.vanaf), n = vol.length;
  const alleenNa = n < 7 && v.vanaf && vol[0]?.date > v.vanaf; // nog geen week geleden veranderd: de kop telt alleen de dagen erna
  const kost = kostenVan(vol, tariffs), autoWeek = som(vol, (d) => d.auto), gem = n ? som(vol, (d) => d.huis) / n : null;
  const laatst = v.dagen.at(-1), stroom = tariffFor(tariffs, nlDate())?.stroom;
  const selKost = kostenVan(sel.list, tariffs), vergoed = sel.list.reduce((a, d) => a + d.auto * (tariffFor(tariffs, d.date)?.laad ?? 0), 0);
  const autoQ = sel.list.some((d) => d.autoQ === "geschat") ? "geschat" : "gemeten";
  const q = demo ? "demo" : sel.auto > 0 && autoQ === "geschat" ? "geschat" : null;
  const fmt = (x) => (x.dagen ? `${x.naam}: huis ${k1(x.huis)} kWh, auto ${k1(x.auto)} kWh` : `${x.naam}: niet gemeten`);

  // Het gemiddelde per dag dat bij de gekozen staaf hoort, en over een heel jaar (15e van elke maand).
  const opDag = (date) => stroomOpDag(cbs.kwh, date);
  const jaar = cbs ? Array.from({ length: 12 }, (_, i) => opDag(`2025-${String(i + 1).padStart(2, "0")}-15`)) : [];

  // Meer of minder dan normaal, per dag en alleen met hele dagen. Een dag tegen het gemiddelde, een week of maand tegen de vorige.
  const perDag = (list) => { const l = list.filter((d) => d.vol); return l.length ? som(l, (d) => d.huis) / l.length : null; };
  const nu = perDag(sel.list), toen = soort === "dag" ? (n >= 3 ? gem : null) : perDag(vakken[vakken.indexOf(sel) - 1]?.list || []);
  const pct = nu != null && toen ? Math.round(((nu - toen) / toen) * 100) : null;
  const stand = soort !== "dag" && sel.loopt ? ", tot nu" : soort === "dag" && !sel.loopt && !sel.list[0].vol ? `, ${sel.list[0].uren} uur gemeten` : "";

  // Tik op een notitie: de kleinste periode waarin die dag gemeten is.
  const toon = (x) => {
    for (const [s] of SOORT) {
      const p = periodes(v.dagen, s).find((q) => x.date >= q.van && x.date <= q.tot && q.dagen);
      if (p) { setSoort(s); setKies(p.k); return; }
    }
  };

  return (
    <>
    <section className="card va">
      <div className="va-kop">
        {n ? <Cijfer naam="Huis per dag" v={k1(gem)} eenheid="kWh" sub={kost == null ? "tarief ontbreekt" : euro(kost / n)} />
          : <Cijfer naam={laatst.date === nlDate() ? "Huis vandaag" : "Huis gisteren"} v={k1(laatst.huis)} eenheid="kWh" sub={`vanaf ${hh(nlHour(v.sinds))}:00`} />}
        <div className="va-naast">
          {sluip != null && <p><span>Altijd aan</span><b className="num">{nf(sluip)} W</b><small>{stroom == null ? "" : `${euro(sluip * 8.76 * stroom, 0)}/jr`}</small></p>}
          {nuW != null && <p><span>Nu</span><b className="num">{nf(nuW)} W</b><small>zonder auto</small></p>}
        </div>
      </div>
      <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {SOORT.map(([k, l]) => <button key={k} aria-pressed={k === soort} onClick={() => { setSoort(k); setKies(null); }}>{l}</button>)}
      </div>
      <div className="va-blok">
        <VoorNaKop vakken={vakken} pomp={pomp} naam={doelNaam} />
        <Staven vakken={vakken} metAuto={metAuto} sel={sel.k} onKies={setKies} hoogte={190} groep={`Verbruik per ${soort}`} fmt={fmt} maat={soort !== "dag" || !doel?.huis} doelNaam={doelNaam} />
      </div>
      {!doelNaam && <Lijnen doel={doel?.huis} fmt={(x) => `${k1(x)} per dag`} />}
      <div className="va-legenda">
        <span><i className="vast" />altijd aan</span>
        <span><i style={{ background: "var(--grid)" }} />wat je aanzet</span>
        <button className="va-auto" aria-pressed={metAuto} aria-label="Auto in de staaf" onClick={() => setMetAuto(!metAuto)}><i style={{ background: "var(--car)" }} />auto {metAuto ? "verbergen" : "tonen"}</button>
      </div>
      <div className="va-keus">
        <div className="va-regel"><span className="va-naam">{sel.naam}{stand}</span><b className="num groot">{k1(sel.huis)} kWh</b><small>{selKost == null ? "" : euro(selKost)}</small></div>
        {(pct != null || q) && <div className="va-verschil">{pct != null && (pct === 0 ? <span>Evenveel {TOEN[soort]?.replace("dan", "als") || "als je eigen gemiddelde"}</span> : <><DeltaChip pct={pct} /><span>{soort === "dag" ? `dan je eigen gemiddelde${alleenNa ? ` na ${pomp.kort}` : ""}` : `per dag ${TOEN[soort]}`}</span></>)}{q && <Q q={q} />}</div>}
        {(soort !== "dag" || (!sel.loopt && sel.list[0].vol)) && <Tegen v={sel.huis} doel={sel.doel} gem={sel.gem} voor={sel.van > pomp?.op ? perVak(sel, soort, pomp.huis?.voor.v) : null} sinds={pomp?.kort} fmt={(x) => `${k1(x)} kWh`} />}
        {sel.auto > 0 && <div className="va-regel auto"><span>Auto</span><b className="num">{k1(sel.auto)} kWh</b><small>{vergoed ? `${euro(vergoed)} vergoed` : "vergoed"}</small></div>}
        {sel.notities.map((x) => <div className="nt-bij" key={x.id}><Notitie n={x} /></div>)}
      </div>
      {soort === "dag" && <PerUur key={sel.k} v={v} dag={sel.k} metAuto={metAuto} vast={(sel.list[0].sluip ?? sluip ?? 0) / 1000} notities={sel.notities} />}
      <details className="va-uitleg">
        <summary>Uitleg</summary>
        <p className="note">{n ? <>Huis per dag is het gemiddelde over de laatste {n === 1 ? "hele dag" : `${n} hele dagen`}. {autoWeek > 0 ? `De auto laadde toen ${nf(autoWeek)} kWh en telt niet mee.` : "De auto laadde toen niet."}</> : <>Gemeten sinds {dayLabel(nlDate(v.sinds))}, {hh(nlHour(v.sinds))}:00. Een gemiddelde per dag komt zodra er een hele dag gemeten is.</>}</p>
        {cbs && <p className="note">Gemiddeld is een huishouden van één persoon, {cbs.naam}: {nf(cbs.kwh)} kWh per jaar (CBS, 2025). Het is over het jaar verdeeld met het standaardprofiel van de netbeheerders voor huishoudens zonder zonnepanelen (2025): {k1(Math.min(...jaar))} per dag in augustus, {k1(Math.max(...jaar))} in december. Tik op een staaf om te vergelijken. Je doel blijft elke dag gelijk. Per week en maand telt het doel alleen de gemeten dagen. Je woning kies je bij Doel wijzigen.</p>}
        {pomp?.huis && <p className="note">Boven de staven staat wat je huis gemiddeld per dag gebruikte vóór de wijziging aan de pomp op {pomp.kort}, over {dagenTekst(pomp.huis.voor.n, "hele dag", "hele dagen")}. {v.vanaf ? `Sindsdien is het gemiddelde erna, tot nu over ${dagenTekst(pomp.huis.na.n, "hele dag", "hele dagen")}. De cijfers bovenaan en Waar het in zit tellen ook alleen dagen van erna, anders zou oud en nieuw door elkaar lopen. ` : ""}De dag zelf telt niet mee.</p>}
        {lijst.length > 0 && <p className="note">Een staande lijn met een bolletje is een notitie: vanaf daar is er iets veranderd. Bij twee wijzigingen kort na elkaar zie je alleen wat ze samen doen.</p>}
        <p className="note">Altijd aan is het laagste uur van de nacht. Een rode stip onder een staaf betekent dat de auto toen laadde. De stippellijn per uur is wat je op dat uur gemiddeld gebruikt.</p>
        {!demo && autoQ === "geschat" && sel.auto > 0 && <p className="note">Je laadpaal wordt nog niet apart gemeten. De app gebruikt het laadvermogen dat de auto meldt en controleert dat met de slimme meter. Meldt de auto niets, dan telt het extra verbruik in uren waarin de accu opliep. Lees je je laadsessies in onder Auto, dan tellen de gemeten kWh.</p>}
      </details>
    </section>
    <Notities nt={nt} toon={toon} soort="stroom" />
    </>
  );
}

// Waar zit het huisverbruik in: de gemeten apparaten, wat altijd aan staat maar nog onbekend is, en wat je zelf aanzet.
// De dagdelen staan ingeklapt eronder.
export function WaarInHuis({ v, d, demo, tariffs }) {
  const st = useStekker(d), sluip = sluipNu(v.dagen, v.vanaf), stroom = tariffFor(tariffs, nlDate())?.stroom;
  if (!v.profiel || sluip == null) return null;
  const basis = sluip / 1000, klopt = st.metingen && st.demo === demo;
  const w = waarHetInZit(som(v.profiel, (p) => p.huis), som(v.profiel, (p) => Math.min(basis, p.huis)), klopt ? [st.app, ...st.klaar].filter(Boolean) : []);
  const delen = w.delen.map((x) => ({ ...x, pct: Math.round((x.kwh / w.totaal) * 100) })), onbekend = delen.find((x) => x.soort === "onbekend");
  const boven = (f) => som(v.profiel.filter((p) => f(p.hour)), (p) => Math.max(0, p.huis - basis));
  const dagdelen = [
    { k: "basis", naam: "Altijd aan", kwh: w.basis, uur: "dag en nacht" },
    { k: "dag", naam: "Overdag", kwh: boven((h) => h >= 6 && h < 17), uur: "6 tot 17 uur" },
    { k: "avond", naam: "Avond", kwh: boven((h) => h >= 17 && h < 23), uur: "17 tot 23 uur" },
    { k: "nacht", naam: "Nacht", kwh: boven((h) => h >= 23 || h < 6), uur: "23 tot 6 uur" },
  ];
  const hoogst = Math.max(0.01, ...dagdelen.map((x) => x.kwh)), heel = Math.max(0.01, som(dagdelen, (x) => x.kwh));
  const n = v.dagen.filter((x) => x.vol && (!v.vanaf || x.date > v.vanaf)).length;
  const sub = !klopt && !demo ? (st.fout ? "Metingen van de stekker nu niet te laden" : "Metingen van de stekker laden…") : onbekend ? `${onbekend.pct}% staat altijd aan en is nog niet gemeten` : "Alles wat altijd aan staat is gemeten";
  return (
    <Uitklap titel="Waar het in zit" open stil sub={`${sub}${demo ? " · voorbeeld" : ""}`}>
      <div className="wz-balk" aria-hidden="true">{delen.map((x, i) => <i key={x.naam} className={`${x.soort} n${i % 3}`} style={{ flexGrow: x.kwh }} />)}</div>
      <div className="wz">
        {delen.map((x, i) => (
          <div key={x.naam}>
            <i className={`${x.soort} n${i % 3}`} />
            <span>{x.naam}<small>{x.soort === "onbekend" ? "nog te meten met de stekker" : x.soort === "rest" ? "koken, wassen, licht" : x.vast ? "gemeten" : `voorlopig, ${nf(x.dagen, 1)} dagen gemeten`}</small></span>
            <b className="num">{x.pct}%<small>{k1(x.kwh)} kWh{stroom != null && ` · ${euro(x.kwh * 365 * stroom, 0)}/jr`}</small></b>
          </div>
        ))}
      </div>
      <details className="va-uitleg"><summary>Per dagdeel</summary>
        <div className="va-delen">
          {dagdelen.map((x) => (
            <div key={x.k}>
              <span>{x.naam}<small>{x.uur}</small></span>
              <span className="baan"><i className={x.k === "basis" ? "vast" : ""} style={{ width: `${(x.kwh / hoogst) * 100}%` }} /></span>
              <b className="num">{Math.round((x.kwh / heel) * 100)}%{stroom != null && <small>{euro(x.kwh * 365 * stroom, 0)}/jr</small>}</b>
            </div>
          ))}
        </div>
      </details>
      <details className="va-uitleg"><summary>Uitleg</summary>
        <p className="note">kWh is per dag, zonder de auto{demo ? "" : `, gemiddeld over ${Math.min(28, n)} gemeten ${n === 1 ? "dag" : "dagen"}`}. Een apparaat staat hier zodra de meetstekker het minstens een dag heeft gemeten. Dat kan op andere dagen zijn geweest, dus het blijft een benadering.</p>
        <p className="note">Altijd aan is het laagste uur van de nacht. Een koelkast of vriezer telt daarin met zijn gemiddelde. De bedragen gelden als het zo blijft en zijn een bovengrens: stroom van je eigen zon is minder waard dan stroom van het net.</p>
      </details>
    </Uitklap>
  );
}

// Altijd aan, nacht voor nacht: zo zie je meteen of iets uitzetten echt helpt.
export function Nachten({ v, demo, tariffs, pomp, nt }) {
  const lijst = bijStroom(nt.lijst).map((n) => ({ ...n, nacht: (n.tijd || "") >= "06:00" ? addDays(n.date, 1) : n.date })); // de eerste nacht die het merkt
  const [kies, setKies] = useState(null);
  const { doel } = useDoelen();
  const vandaag = nlDate(), stroom = tariffFor(tariffs, vandaag)?.stroom;
  const met = v.dagen.filter((d) => d.sluip != null), laatst = met.at(-1);
  if (!laatst) return null;
  const by = new Map(met.map((d) => [d.date, d.sluip]));
  const vakken = zonderLeegBegin(Array.from({ length: 14 }, (_, i) => {
    const k = addDays(vandaag, i - 13), dag = new Date(`${k}T12:00:00Z`);
    return { k, van: k, tot: k, dagen: by.has(k) ? 1 : 0, huis: by.get(k) ?? 0, auto: 0, vast: by.get(k) ?? 0, doel: doel?.sluip, notities: lijst.filter((n) => n.nacht === k), merk: lijst.some((n) => n.nacht === k), label: dag.toLocaleDateString("nl-NL", { timeZone: "UTC", weekday: "short" }).slice(0, 2), naam: k === vandaag ? "Vannacht" : `Nacht naar ${dag.toLocaleDateString("nl-NL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })}` };
  }));
  const sel = vakken.find((x) => x.k === kies) || vakken.find((x) => x.k === laatst.date) || vakken.at(-1);
  const eerder = met.filter((d) => d.date < laatst.date), normaal = eerder.length >= 3 ? sluipNu(eerder, v.vanaf) : null;
  const scheelt = normaal == null ? null : Math.round(laatst.sluip - normaal);
  const fmt = (x) => `${x.naam}: ${x.huis ? `${nf(x.huis)} W` : "niet gemeten"}`;
  const p = pomp?.sluip, minder = p?.na ? Math.round(p.voor.v) - Math.round(p.na.v) : null;
  const nachten = (n) => dagenTekst(n, "nacht", "nachten");
  const kop = laatst.date === vandaag ? "Vannacht" : "Laatste nacht";
  return (
    <Uitklap titel="Altijd aan, per nacht" open stil sub={`${kop} ${nf(laatst.sluip)} W${scheelt == null ? "" : Math.abs(scheelt) < 10 ? ", zoals normaal" : `, ${nf(Math.abs(scheelt))} W ${scheelt < 0 ? "lager" : "hoger"} dan normaal`}${demo ? " · voorbeeld" : ""}`}>
      {p && <div className="va-cijfers">
        <Cijfer naam={`Vóór ${pomp.kort}`} v={nf(p.voor.v)} eenheid="W" sub={nachten(p.voor.n)} />
        <Cijfer naam="Erna" v={p.na ? nf(p.na.v) : "–"} eenheid={p.na ? "W" : ""} sub={p.na ? nachten(p.na.n) : "nog geen nacht"} />
        {minder != null && <Cijfer naam="Verschil" v={`${minder > 0 ? "−" : minder < 0 ? "+" : ""}${nf(Math.abs(minder))}`} eenheid="W" sub={stroom == null ? "" : `${euro(Math.abs(minder) * 8.76 * stroom, 0)} per jaar`} />}
      </div>}
      <div className="va-regel"><span>{sel.naam}</span><b className="num">{sel.huis ? `${nf(sel.huis)} W` : "niet gemeten"}</b>{stroom != null && sel.huis > 0 && <small>{euro(sel.huis * 8.76 * stroom, 0)}/jr</small>}</div>
      <Staven vakken={vakken} sel={sel.k} onKies={setKies} hoogte={130} groep="Altijd aan per nacht" fmt={fmt} eenheid="W" maat={doel?.sluip == null} doelNaam={doel?.sluip && `doel ${nf(doel.sluip)}`} />
      {sel.notities.map((n) => <div className="nt-bij" key={n.id}><Notitie n={n} /></div>)}
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">Het laagste uur tussen 0 en 6 uur: koelkast, vriezer, wifi, pompen en alles op stand-by. {stroom != null && `Elke 10 W die je blijvend uitzet, scheelt ${euro(0.01 * 8760 * stroom, 0)} per jaar. `}Nachten waarin de auto lang laadde, ontbreken. Van altijd aan bestaat geen betrouwbaar gemiddelde per huishouden, dus hier staat alleen je doel.</p>{p && <p className="note">Vóór en erna zijn de gemiddelden van de nachten rond de wijziging aan de pomp. Alles wat je sindsdien nog meer uitzette of aanzette, zit ook in het verschil.</p>}{lijst.length > 0 && <p className="note">Een staande lijn met een bolletje staat bij de eerste nacht na iets dat je veranderde.</p>}</details>
    </Uitklap>
  );
}
