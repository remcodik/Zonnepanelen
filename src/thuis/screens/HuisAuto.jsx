// Inzicht > Stroom, bovenaan: wat het huis gebruikt, los van de auto, en waar dat in zit.
// Op de auto valt niet te besparen (wordt vergoed), dus staaf, conclusie en kosten gaan over het huis.
// Elke staaf is gesplitst in wat altijd aan staat en de rest: het eerste is waar blijvend besparen zit.
import { useMemo, useState } from "react";
import { nf, euro, hh, nlDate, nlHour, dayLabel, addDays } from "../format.js";
import { tariffFor } from "../../calc.js";
import { periodes, kostenVan, som, sluipNu, perVak, gemPerVak, laatste, trapje, NA_DAGEN } from "../verbruik.js";
import { stroomOpDag } from "../../../api/_lib/gemiddelde.js";
import { DeltaChip, Maatlijn, Q } from "../viz.jsx";
import { useDoelen } from "../doelen.js";
import { hoortBij } from "../../../api/_lib/notities.js";
import Notities, { Notitie } from "./Notities.jsx";
import Uitklap from "./Uitklap.jsx";

const k1 = (v) => nf(v, 1);
const SOORT = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"]];
const TOEN = { week: "dan de week ervoor", maand: "dan de maand ervoor" };

// Staven huis, met de auto er bovenop als dat aan staat. Een stip onder de staaf = toen laadde de auto.
// vast = deel dat altijd aan staat (onderin, donker); norm = streepje op wat normaal is.
// merk = hier is iets veranderd: een streepje aan de linkerkant van het vak, met een bolletje bovenaan.
// doel en gem = lijn over de staven heen (je doel, en het gemiddelde van een huishouden van één persoon). voor en na = wat je zelf gebruikte voor en na een wijziging.
export function Staven({ vakken, metAuto, sel, onKies, hoogte = 150, dicht = false, groep, fmt, eenheid = "kWh", maat = true }) {
  const max = Math.max(0.1, ...vakken.map((x) => Math.max(x.norm || 0, (x.doel || 0) * 1.04, (x.gem || 0) * 1.04, (x.voor || 0) * 1.04, (x.na || 0) * 1.04, x.huis + (metAuto ? x.auto : 0)))) * (vakken.some((x) => x.merk) ? 1.12 : 1); // ruimte voor het bolletje
  const h = (v) => `${(v / max) * 100}%`;
  return (
    <div className={`va-staven${dicht ? " dicht" : ""}`} role="group" aria-label={groep} style={{ height: hoogte }}>
      {maat && <Maatlijn max={max} eenheid={eenheid} onder={32} />}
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
              {x.voor > 0 && <s className="voor" style={{ bottom: h(x.voor) }} />}
              {x.na > 0 && <s className="na" style={{ bottom: h(x.na) }} />}
              {x.gem > 0 && <s className="gem" style={{ bottom: h(x.gem) }} />}
              {x.doel > 0 && <s className="doel" style={{ bottom: h(x.doel) }} />}
            </span>
            <u className={x.auto > 0 ? "aan" : ""} />
            <em>{x.label}</em>
          </button>
        );
      })}
    </div>
  );
}

// Wat de twee lijnen betekenen, met hun getal erbij.
// bij = waarvoor het gemiddelde geldt, als dat per periode verschilt.
export function Lijnen({ doel, gem, fmt, bij, voor, na, sinds }) {
  if (doel == null && gem == null && voor == null) return null;
  return (
    <div className="va-lijnen">
      {doel != null && <span><s className="doel" />doel <b className="num">{fmt(doel)}</b></span>}
      {voor != null && <span><s className="voor" />jij vóór {sinds} <b className="num">{fmt(voor)}</b></span>}
      {na != null && <span><s className="na" />jij na {sinds} <b className="num">{fmt(na)}</b></span>}
      {gem != null && <span><s className="gem" />gemiddeld 1 persoon{bij && ` ${bij}`} <b className="num">{fmt(gem)}</b></span>}
    </div>
  );
}

// Eén gekozen staaf tegen doel en gemiddelde: hoeveel erboven of eronder.
export function Tegen({ v, doel, gem, fmt, voor, sinds }) {
  const deel = (naam, x) => { const d = v - x, t = fmt(Math.abs(d)); return t === fmt(0) ? <span>gelijk aan {naam}</span> : <span><b className="num">{t}</b> {d > 0 ? "boven" : "onder"} {naam}</span>; };
  if (!(doel > 0) && !(gem > 0) && !(voor > 0)) return null;
  return <div className="va-tegen">{doel > 0 && deel("je doel", doel)}{gem > 0 && deel("gem. 1 persoon", gem)}{voor > 0 && deel(`jouw gemiddelde vóór ${sinds}`, voor)}</div>;
}

const GEEN = [];
const bijStroom = (lijst) => (lijst || GEEN).filter((n) => hoortBij(n, "stroom"));

function PerUur({ v, dag, metAuto, vast, notities }) {
  const [uur, setUur] = useState(null);
  const vakken = useMemo(() => {
    const by = new Map(v.uren.filter(([t]) => nlDate(t) === dag).map(([t, huis, auto]) => [nlHour(t), { huis, auto }]));
    return by.size ? Array.from({ length: 24 }, (_, i) => ({ k: i, label: i % 6 ? "" : hh(i), huis: 0, auto: 0, vast, norm: v.profiel?.[i]?.huis, leeg: !by.has(i), merk: notities.some((n) => n.tijd && Number(n.tijd.slice(0, 2)) === i), ...by.get(i) })) : null;
  }, [v.uren, v.profiel, dag, vast, notities]);
  if (!vakken) return null;
  const top = vakken.reduce((a, b) => (b.huis > a.huis ? b : a)), s = vakken[uur] || top;
  const wat = (x) => (x.leeg ? "niet gemeten" : `${nf(x.huis, 2)} kWh`);
  const fmt = (x) => `${hh(x.k)} tot ${hh(x.k + 1)} uur: ${wat(x)}${x.norm ? `, normaal ${nf(x.norm, 2)}` : ""}${x.auto > 0 ? `, auto ${k1(x.auto)} kWh` : ""}`;
  return (
    <div className="va-uur">
      <div className="va-regel"><span>{hh(s.k)} tot {hh(s.k + 1)} uur{uur == null ? ", het meest" : ""}</span><b className="num">{wat(s)}</b>{s.norm > 0 && <small>normaal {nf(s.norm, 2)}</small>}</div>
      <Staven vakken={vakken} metAuto={metAuto} sel={s.k} onKies={setUur} hoogte={128} dicht groep="Per uur" fmt={fmt} />
    </div>
  );
}

const dagenTekst = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
const maandNaam = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", month: "long" });
const Cijfer = ({ naam, v, eenheid, sub }) => <div><span>{naam}</span><b className="num">{v}<small> {eenheid}</small></b><small>{sub}</small></div>;

export default function HuisAuto({ v, demo, tariffs, nuW, pomp, nt }) {
  const lijst = useMemo(() => bijStroom(nt.lijst), [nt.lijst]);
  const [soort, setSoort] = useState("dag");
  const [metAuto, setMetAuto] = useState(false);
  const [kies, setKies] = useState(null);
  const { doel, gem: cbs } = useDoelen();
  const sluip = useMemo(() => sluipNu(v.dagen, v.vanaf), [v.dagen, v.vanaf]);
  const vakken = useMemo(() => trapje(periodes(v.dagen, soort), pomp?.huis, pomp?.op, (x, dag) => perVak(x, soort, dag)).map((x) => ({ ...x, notities: lijst.filter((n) => n.date >= x.van && n.date <= x.tot) })).map((x) => ({ ...x, merk: x.notities.length > 0, vast: som(x.list, (d) => ((d.sluip ?? sluip ?? 0) / 1000) * d.uren), doel: perVak(x, soort, doel?.huis), gem: gemPerVak(x, soort, cbs?.kwh) })), [v.dagen, soort, sluip, doel, cbs, pomp, lijst]);
  const met = vakken.filter((x) => x.dagen);
  const sel = met.find((x) => x.k === kies) || (soort === "dag" ? met.findLast((x) => !x.loopt && x.list[0].vol) : null) || met.at(-1);
  if (!sel) return null;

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
  const gemNu = cbs ? som(sel.list, (d) => opDag(d.date)) / sel.list.length : null;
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
      <div className="va-cijfers">
        {n ? <Cijfer naam={alleenNa ? `Huis na ${pomp.kort}` : "Huis per dag"} v={k1(gem)} eenheid="kWh" sub={kost == null ? "tarief ontbreekt" : euro(kost / n)} />
          : <Cijfer naam={laatst.date === nlDate() ? "Huis vandaag" : "Huis gisteren"} v={k1(laatst.huis)} eenheid="kWh" sub={`vanaf ${hh(nlHour(v.sinds))}:00`} />}
        {sluip != null && <Cijfer naam="Altijd aan" v={nf(sluip)} eenheid="W" sub={stroom == null ? "dag en nacht" : `${euro(sluip * 8.76 * stroom, 0)} per jaar`} />}
        {nuW != null && <Cijfer naam="Nu" v={nf(nuW)} eenheid="W" sub="zonder auto" />}
      </div>
      <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {SOORT.map(([k, l]) => <button key={k} aria-pressed={k === soort} onClick={() => { setSoort(k); setKies(null); }}>{l}</button>)}
      </div>
      <Staven vakken={vakken} metAuto={metAuto} sel={sel.k} onKies={setKies} hoogte={190} groep={`Verbruik per ${soort}`} fmt={fmt} maat={soort !== "dag" || !cbs} />
      <Lijnen doel={doel?.huis} gem={gemNu} fmt={(x) => `${k1(x)} per dag`} voor={pomp?.huis?.voor.v} na={v.vanaf && pomp?.huis?.na?.v} sinds={pomp?.kort} bij={soort === "week" ? "die week" : `in ${maandNaam(sel.van)}`} />
      {cbs && <p className="va-seizoen">Het gemiddelde gaat mee met het seizoen: {k1(Math.min(...jaar))} per dag in augustus, {k1(Math.max(...jaar))} in december.</p>}
      <div className="va-legenda">
        <span><i className="vast" />altijd aan</span>
        <span><i style={{ background: "var(--grid)" }} />de rest</span>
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
        <p className="note">{n ? <>{alleenNa ? `Huis na ${pomp.kort}` : "Huis per dag"} is het gemiddelde over de laatste {n === 1 ? "hele dag" : `${n} hele dagen`}. {autoWeek > 0 ? `De auto laadde toen ${nf(autoWeek)} kWh en telt niet mee.` : "De auto laadde toen niet."}</> : <>Gemeten sinds {dayLabel(nlDate(v.sinds))}, {hh(nlHour(v.sinds))}:00. Een gemiddelde per dag komt zodra er een hele dag gemeten is.</>}</p>
        {cbs && <p className="note">Gemiddeld is een huishouden van één persoon, {cbs.naam}: {nf(cbs.kwh)} kWh per jaar (CBS, 2025). Het is over het jaar verdeeld met het standaardprofiel van de netbeheerders voor huishoudens zonder zonnepanelen (2025): in december gaat er 10% van het jaar doorheen, in juni 7,5%. Je doel blijft elke dag gelijk. Per week en maand tellen de lijnen alleen de gemeten dagen. Je woning kies je bij Doel wijzigen.</p>}
        {pomp?.huis && <p className="note">De streepjeslijn is wat je huis zelf gebruikte vóór de wijziging aan de pomp op {pomp.kort}: gemiddeld over {dagenTekst(pomp.huis.voor.n, "hele dag", "hele dagen")}. {v.vanaf ? `De dichte lijn in dezelfde kleur is je gemiddelde erna, tot nu over ${dagenTekst(pomp.huis.na.n, "hele dag", "hele dagen")}. De cijfers bovenaan en Waar het in zit tellen ook alleen dagen van erna, anders zou oud en nieuw door elkaar lopen. ` : ""}De dag zelf telt niet mee.</p>}
        {lijst.length > 0 && <p className="note">Een staande lijn met een bolletje is een notitie: vanaf daar is er iets veranderd. Bij twee wijzigingen kort na elkaar zie je alleen wat ze samen doen.</p>}
        <p className="note">Altijd aan is het laagste uur van de nacht. Een rode stip onder een staaf betekent dat de auto toen laadde. Het streepje per uur is wat je op dat uur gemiddeld gebruikt.</p>
        {!demo && autoQ === "geschat" && sel.auto > 0 && <p className="note">Je laadpaal wordt nog niet apart gemeten. De app gebruikt het laadvermogen dat de auto meldt en controleert dat met de slimme meter. Meldt de auto niets, dan telt het extra verbruik in uren waarin de accu opliep. Lees je je laadsessies in onder Auto, dan tellen de gemeten kWh.</p>}
      </details>
    </section>
    <Notities nt={nt} toon={toon} soort="stroom" />
    </>
  );
}

// Waar zit het huisverbruik in: altijd aan, overdag, 's avonds en 's nachts.
export function WaarInHuis({ v, demo, tariffs }) {
  const sluip = sluipNu(v.dagen, v.vanaf), stroom = tariffFor(tariffs, nlDate())?.stroom;
  if (!v.profiel || sluip == null) return null;
  const basis = sluip / 1000;
  const boven = (f) => som(v.profiel.filter((p) => f(p.hour)), (p) => Math.max(0, p.huis - basis));
  const delen = [
    { k: "basis", naam: "Altijd aan", kwh: som(v.profiel, (p) => Math.min(basis, p.huis)), uur: "dag en nacht" },
    { k: "dag", naam: "Overdag", kwh: boven((h) => h >= 6 && h < 17), uur: "6 tot 17 uur" },
    { k: "avond", naam: "Avond", kwh: boven((h) => h >= 17 && h < 23), uur: "17 tot 23 uur" },
    { k: "nacht", naam: "Nacht", kwh: boven((h) => h >= 23 || h < 6), uur: "23 tot 6 uur" },
  ];
  const totaal = Math.max(0.01, som(delen, (x) => x.kwh)), pct = (x) => Math.round((x.kwh / totaal) * 100);
  const top = delen.reduce((a, b) => (b.kwh > a.kwh ? b : a)), hoogst = Math.max(0.01, top.kwh);
  const n = v.dagen.filter((d) => d.vol).length;
  return (
    <Uitklap titel="Waar het in zit" open stil sub={`${top.k === "basis" ? `${pct(top)}% staat altijd aan` : `Het meest ${top.naam === "Overdag" ? "overdag" : `in de ${top.naam.toLowerCase()}`}: ${pct(top)}%`}${demo ? " · voorbeeld" : ""}`}>
      <div className="va-delen">
        {delen.map((x) => (
          <div key={x.k}>
            <span>{x.naam}<small>{x.uur}</small></span>
            <span className="baan"><i className={x.k === "basis" ? "vast" : ""} style={{ width: `${(x.kwh / hoogst) * 100}%` }} /></span>
            <b className="num">{pct(x)}%{stroom != null && <small>{euro(x.kwh * 365 * stroom, 0)}/jr</small>}</b>
          </div>
        ))}
      </div>
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">Zonder de auto{demo ? "" : `, gemiddeld over ${Math.min(28, n)} gemeten ${n === 1 ? "dag" : "dagen"}`}. Overdag, avond en nacht zijn wat er bovenop "altijd aan" komt. De bedragen zijn per jaar als het zo blijft, tegen je stroomtarief.</p></details>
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
  const vakken = trapje(Array.from({ length: 14 }, (_, i) => {
    const k = addDays(vandaag, i - 13), dag = new Date(`${k}T12:00:00Z`);
    return { k, van: k, tot: k, huis: by.get(k) ?? 0, auto: 0, vast: by.get(k) ?? 0, doel: doel?.sluip, notities: lijst.filter((n) => n.nacht === k), merk: lijst.some((n) => n.nacht === k), label: dag.toLocaleDateString("nl-NL", { timeZone: "UTC", weekday: "short" }).slice(0, 2), naam: k === vandaag ? "Vannacht" : `Nacht naar ${dag.toLocaleDateString("nl-NL", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })}` };
  }), pomp?.sluip, pomp?.nacht, (x, w) => w);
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
      <Staven vakken={vakken} sel={sel.k} onKies={setKies} hoogte={130} groep="Altijd aan per nacht" fmt={fmt} eenheid="W" maat={doel?.sluip == null} />
      <Lijnen doel={doel?.sluip} voor={p?.voor.v} na={p?.na?.n >= NA_DAGEN ? p.na.v : null} sinds={pomp?.kort} fmt={(x) => `${nf(x)} W`} />
      {sel.notities.map((n) => <div className="nt-bij" key={n.id}><Notitie n={n} /></div>)}
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">Het laagste uur tussen 0 en 6 uur: koelkast, vriezer, wifi, pompen en alles op stand-by. {stroom != null && `Elke 10 W die je blijvend uitzet, scheelt ${euro(0.01 * 8760 * stroom, 0)} per jaar. `}Nachten waarin de auto lang laadde, ontbreken. Van altijd aan bestaat geen betrouwbaar gemiddelde per huishouden, dus hier staat alleen je doel.</p>{p && <p className="note">De streepjeslijn is het gemiddelde van de nachten vóór de wijziging aan de pomp, de dichte lijn in dezelfde kleur het gemiddelde erna. Alles wat je sindsdien nog meer uitzette of aanzette, zit ook in het verschil.</p>}{lijst.length > 0 && <p className="note">Een staande lijn met een bolletje staat bij de eerste nacht na iets dat je veranderde.</p>}</details>
    </Uitklap>
  );
}
