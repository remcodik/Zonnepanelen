// Inzicht > Verbruik, bovenaan: wat het huis gebruikt, los van de auto, en waar dat in zit.
// Op de auto valt niet te besparen (wordt vergoed), dus staaf, conclusie en kosten gaan over het huis.
import { useMemo, useState } from "react";
import { nf, euro, hh, nlDate, nlHour, dayLabel } from "../format.js";
import { tariffFor } from "../../calc.js";
import { periodes, kostenVan, som, sluipNu } from "../verbruik.js";
import { Maatlijn, Q } from "../viz.jsx";
import Uitklap from "./Uitklap.jsx";

const k1 = (v) => nf(v, 1);
const SOORT = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"]];

// Staven huis, met de auto er bovenop als dat aan staat. Een stip onder de staaf = toen laadde de auto.
export function Staven({ vakken, metAuto, sel, onKies, hoogte = 150, dicht = false, groep, fmt }) {
  const max = Math.max(0.1, ...vakken.map((x) => x.huis + (metAuto ? x.auto : 0)));
  const h = (v) => `${(v / max) * 100}%`;
  return (
    <div className={`va-staven${dicht ? " dicht" : ""}`} role="group" aria-label={groep} style={{ height: hoogte }}>
      <Maatlijn max={max} eenheid="kWh" onder={32} />
      {vakken.map((x) => (
        <button key={x.k} aria-pressed={x.k === sel} aria-label={fmt(x)} title={fmt(x)} onClick={() => onKies(x.k)}>
          <span>
            {metAuto && x.auto > 0 && <i className="auto" style={{ height: h(x.auto) }} />}
            {x.huis > 0 && <i className={`huis${x.loopt ? " loopt" : ""}`} style={{ height: h(x.huis) }} />}
          </span>
          <u className={x.auto > 0 ? "aan" : ""} />
          <em>{x.label}</em>
        </button>
      ))}
    </div>
  );
}

function PerUur({ v, dag, metAuto, naam }) {
  const [uur, setUur] = useState(null);
  const vakken = useMemo(() => {
    const by = new Map(v.uren.filter(([t]) => nlDate(t) === dag).map(([t, huis, auto]) => [nlHour(t), { huis, auto }]));
    return by.size ? Array.from({ length: 24 }, (_, i) => ({ k: i, label: i % 6 ? "" : hh(i), huis: 0, auto: 0, leeg: !by.has(i), ...by.get(i) })) : null;
  }, [v.uren, dag]);
  if (!vakken) return null;
  const top = vakken.reduce((a, b) => (b.huis > a.huis ? b : a)), s = vakken[uur] || top;
  const tekst = (x) => (x.leeg ? `${hh(x.k)} tot ${hh(x.k + 1)} uur: niet gemeten` : `${hh(x.k)} tot ${hh(x.k + 1)} uur: huis ${nf(x.huis, 2)} kWh${x.auto > 0 ? `, auto ${k1(x.auto)} kWh` : ""}`);
  return (
    <div className="va-uur">
      <span className="note">{uur == null ? `Meeste ${naam === "vandaag tot nu" ? "vandaag" : naam}: ${tekst(top)}` : tekst(s)}</span>
      <Staven vakken={vakken} metAuto={metAuto} sel={s.k} onKies={setUur} hoogte={104} dicht groep="Per uur" fmt={tekst} />
    </div>
  );
}

const Groot = ({ stip, naam, kwh, sub, q }) => (
  <div className="va-groot">
    <span><i style={{ background: stip }} />{naam}</span>
    <b className="num">{k1(kwh)} <small>kWh</small></b>
    <span className="mute">{sub}</span>
    {q && <Q q={q} />}
  </div>
);

export default function HuisAuto({ v, demo, tariffs }) {
  const [soort, setSoort] = useState("dag");
  const [metAuto, setMetAuto] = useState(false);
  const [kies, setKies] = useState(null);
  const vakken = useMemo(() => periodes(v.dagen, soort), [v.dagen, soort]);
  const met = vakken.filter((x) => x.dagen);
  const sel = met.find((x) => x.k === kies) || (soort === "dag" ? met.findLast((x) => !x.loopt && x.list[0].vol) : null) || met.at(-1);
  if (!sel) return null;

  const vol = v.dagen.filter((d) => d.vol).slice(-7), n = vol.length;
  const kost = kostenVan(vol, tariffs), autoWeek = som(vol, (d) => d.auto);
  const laatste = v.dagen.at(-1);
  const laad = (list) => list.reduce((a, d) => a + d.auto * (tariffFor(tariffs, d.date)?.laad ?? 0), 0);
  const selKost = kostenVan(sel.list, tariffs), vergoed = laad(sel.list);
  const autoQ = sel.list.some((d) => d.autoQ === "geschat") ? "geschat" : "gemeten";
  const q = demo ? "demo" : sel.auto > 0 && autoQ === "geschat" ? "geschat" : "berekend";
  const fmt = (x) => (x.dagen ? `${x.naam}: huis ${k1(x.huis)} kWh, auto ${k1(x.auto)} kWh` : `${x.naam}: niet gemeten`);

  return (
    <section className="card va">
      <h2 className="hz-groot">{n ? <>Je huis gebruikt {k1(som(vol, (d) => d.huis) / n)} kWh per dag</> : <>{laatste.date === nlDate() ? "Vandaag" : "Gisteren"} {k1(laatste.huis)} kWh in huis</>}</h2>
      <p className="note">
        {n ? <>{n > 1 ? `Gemiddeld over de laatste ${n} hele dagen` : "Eén hele dag gemeten"}{kost != null ? <>, {euro(kost / n)} per dag</> : null}. {autoWeek > 0 ? <>De auto laadde {n > 1 ? "in die dagen" : "die dag"} {nf(autoWeek)} kWh en telt hier niet mee.</> : <>De auto laadde {n > 1 ? "in die dagen" : "die dag"} niet.</>}</>
          : <>Gemeten sinds {dayLabel(nlDate(v.sinds))}, {hh(nlHour(v.sinds))}:00. Een gemiddelde per dag komt zodra er een hele dag gemeten is.</>}
      </p>
      <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {SOORT.map(([k, l]) => <button key={k} aria-pressed={k === soort} onClick={() => { setSoort(k); setKies(null); }}>{l}</button>)}
      </div>
      <Staven vakken={vakken} metAuto={metAuto} sel={sel.k} onKies={setKies} groep={`Verbruik per ${soort}`} fmt={fmt} />
      <div className="va-legenda">
        <span><i style={{ background: "var(--grid)" }} />huis</span>
        <span><i style={{ background: "var(--car)", borderRadius: 5 }} />auto laadde</span>
        <label>Auto in de staaf<button className="switch sm" aria-pressed={metAuto} aria-label="Auto in de staaf" onClick={() => setMetAuto(!metAuto)}><span /></button></label>
      </div>
      <b className="va-naam">{sel.naam}{soort !== "dag" && sel.loopt ? ", tot nu" : soort === "dag" && !sel.loopt && !sel.list[0].vol ? `, ${sel.list[0].uren} uur gemeten` : ""}</b>
      <div className="grid2">
        <Groot stip="var(--grid)" naam="Huis" kwh={sel.huis} q={q} sub={selKost == null ? "tarief ontbreekt" : `${euro(selKost)}${sel.dagen > 1 ? ` · ${k1(sel.huis / sel.dagen)} per dag` : ""}`} />
        <Groot stip="var(--car)" naam="Auto" kwh={sel.auto} q={demo ? "demo" : sel.auto > 0 ? autoQ : null} sub={sel.auto > 0 ? (vergoed ? `${euro(vergoed)} vergoed` : "vergoed") : "niet geladen"} />
      </div>
      {soort === "dag" && <PerUur key={sel.k} v={v} dag={sel.k} metAuto={metAuto} naam={sel.naam} />}
      {!demo && autoQ === "geschat" && sel.auto > 0 && <details className="va-uitleg"><summary>Waarom is de auto geschat?</summary><p className="note">Je laadpaal wordt nog niet apart gemeten. De app gebruikt het laadvermogen dat de Škoda meldt en controleert dat met de slimme meter. Meldt de auto niets, dan telt het extra verbruik in uren waarin de accu opliep. Zo telt ook langzaam laden mee. Lees je laadsessies in onder Auto, dan tellen de gemeten kWh.</p></details>}
    </section>
  );
}

// Waar zit het huisverbruik in: altijd aan, overdag, 's avonds en 's nachts.
export function WaarInHuis({ v, demo, tariffs }) {
  const sluip = sluipNu(v.dagen), stroom = tariffFor(tariffs, nlDate())?.stroom;
  if (!v.profiel || sluip == null) return null;
  const basis = sluip / 1000;
  const boven = (f) => som(v.profiel.filter((p) => f(p.hour)), (p) => Math.max(0, p.huis - basis));
  const delen = [
    { k: "basis", naam: "Altijd aan", kwh: som(v.profiel, (p) => Math.min(basis, p.huis)), c: "var(--ink)", uitleg: `${nf(sluip)} W, dag en nacht: koelkast, wifi, stand-by` },
    { k: "dag", naam: "Overdag", kwh: boven((h) => h >= 6 && h < 17), c: "color-mix(in srgb,var(--grid) 55%,var(--bg))", uitleg: "van 6 tot 17 uur, bovenop de basis" },
    { k: "avond", naam: "Avond", kwh: boven((h) => h >= 17 && h < 23), c: "var(--grid)", uitleg: "van 17 tot 23 uur, bovenop de basis" },
    { k: "nacht", naam: "Nacht", kwh: boven((h) => h >= 23 || h < 6), c: "var(--bar)", uitleg: "van 23 tot 6 uur, bovenop de basis" },
  ];
  const totaal = Math.max(0.01, som(delen, (x) => x.kwh)), pct = (x) => Math.round((x.kwh / totaal) * 100);
  const top = delen.reduce((a, b) => (b.kwh > a.kwh ? b : a));
  const jaar = (kwh) => (stroom == null ? null : kwh * 365 * stroom);
  return (
    <Uitklap titel="Waar het in zit" sub={`${top.k === "basis" ? `${pct(top)}% staat altijd aan` : `De meeste stroom gaat op in de ${top.naam === "Overdag" ? "dag" : top.naam.toLowerCase()}: ${pct(top)}%`}${demo ? " · voorbeeld" : ""}`}>
      <div className="va-balk" role="img" aria-label={delen.map((x) => `${x.naam} ${pct(x)}%`).join(", ")}>{delen.filter((x) => x.kwh > 0.01).map((x) => <i key={x.k} style={{ flexGrow: x.kwh, background: x.c }} />)}</div>
      <div>
        {delen.map((x) => (
          <div key={x.k} className="va-rij"><span><i style={{ background: x.c }} />{x.naam}<small>{x.uitleg}</small></span><b className="num">{k1(x.kwh)} kWh<small>per dag</small></b><b className="num">{jaar(x.kwh) == null ? "" : euro(jaar(x.kwh), 0)}<small>{jaar(x.kwh) == null ? "" : "per jaar"}</small></b></div>
        ))}
      </div>
      <p className="note">Zonder de auto{demo ? "" : `, gemiddeld over ${Math.min(28, v.dagen.filter((d) => d.vol).length)} gemeten ${v.dagen.filter((d) => d.vol).length === 1 ? "dag" : "dagen"}`}. {stroom != null && <>Elke 10 W die je blijvend uitzet, scheelt {euro(0.01 * 8760 * stroom, 0)} per jaar.</>}</p>
    </Uitklap>
  );
}
