// Extra zon-inzicht: per paneel (omvormer) en wat je zonnestroom per uur waard is.
// Per paneel komt uit de lokale Envoy in Home Assistant (sensor.inverter_<serie>);
// zonder HA toont hij een voorbeeld. De uurwaarde rekent met de echte
// zonverwachting (Open-Meteo, geijkt op jouw opbrengst) en EPEX-prijzen.
import { useMemo, useState } from "react";
import Uitklap from "./Uitklap.jsx";
import { Uren } from "../grafiek.jsx";
import { expectation, prices } from "../derive.js";
import { tariffFor, zonWaarde, SALDERING_END } from "../../calc.js";
import { nf, euro, hh, nlDate, addDays } from "../format.js";

// Voorbeeld: 16 IQ8+ omvormers, één doet het duidelijk minder.
const DEMO_INV = [212, 208, 215, 210, 206, 211, 214, 209, 171, 207, 213, 210, 205, 212, 209, 211].map((w, i) => ({ id: `12223610${String(i + 1).padStart(4, "0")}`, w }));

export function Panelen({ d }) {
  if (d.live && !d.inverters) return <Uitklap titel="Per paneel" sub="Geen gegevens"><p className="note">De omvormers geven nu niets door aan Home Assistant.</p></Uitklap>;
  return <PerPaneel d={d} />;
}

function PerPaneel({ d }) {
  const live = Boolean(d.inverters);
  const list = d.inverters || DEMO_INV;
  const night = live && list.every((x) => x.w < 5);
  const sorted = [...list].sort((a, b) => a.w - b.w);
  const median = sorted[Math.floor(sorted.length / 2)]?.w || 0;
  const max = Math.max(1, ...list.map((x) => x.w));
  const low = median > 20 ? list.filter((x) => x.w < median * 0.85) : [];
  const total = list.reduce((a, x) => a + x.w, 0);
  const headline = night
    ? "Donker, dus nu geen opbrengst"
    : low.length
      ? `${low.length === 1 ? `Paneel ${list.indexOf(low[0]) + 1} blijft` : `${low.length} panelen blijven`} ruim achter`
      : "Alle panelen leveren ongeveer even veel";
  return (
    <Uitklap titel="Per paneel" sub={<>{low.length ? <em className="let">{headline}</em> : headline}{live ? "" : " · voorbeeld"}</>}>
      <p className="note">{list.length} omvormers, samen {nf(total)} W.{low.length ? " Rood levert meer dan 15% minder dan de rest: kijk naar schaduw, vuil of een storing." : ""}</p>
      <div className="zp" style={{ gridTemplateColumns: `repeat(${Math.min(8, list.length)},minmax(0,1fr))` }} role="img" aria-label="Vermogen per paneel">
        {list.map((x, i) => (
          <div key={x.id} className={low.includes(x) ? "laag" : undefined} title={`Omvormer ${x.id}: ${nf(x.w)} W`}>
            <span><i style={{ height: `${(x.w / max) * 100}%` }} /></span>
            <b className="num">{i + 1}</b>
          </div>
        ))}
      </div>
      <p className="note">
        {live ? "Live uit je Envoy." : "Je eigen panelen zie je zodra de Envoy in Home Assistant gekoppeld is."} Het nummer is de volgorde in de Envoy, niet de plek op het dak.
      </p>
    </Uitklap>
  );
}

// Verwachte kWh per uur voor een dag: dagverwachting verdeeld naar de instraling per uur.
function hourly(d, date, dayKwh) {
  const hrs = (d.forecast?.hours || []).filter((h) => h.t.startsWith(date));
  const sum = hrs.reduce((a, h) => a + (h.w || 0), 0);
  if (!sum || dayKwh == null) return [];
  // Open-Meteo: waarde om HH:00 is het gemiddelde van het uur ervóór.
  return hrs.map((h) => ({ hour: (Number(h.t.slice(11, 13)) + 23) % 24, kwh: (dayKwh * (h.w || 0)) / sum })).filter((h) => h.kwh > 0.02);
}

export function ZonWaarde({ d }) {
  const ex = useMemo(() => expectation(d), [d.forecast, d.history]);
  const pr = useMemo(() => prices(d), [d.prices]);
  const [day, setDay] = useState(ex?.tomorrow != null ? 1 : 0);
  const date = addDays(nlDate(), day);
  const nu = nlDate(), afterSaldering = nu >= SALDERING_END;
  const t = tariffFor(d.settings?.tariffs, afterSaldering ? nu : SALDERING_END), t0 = tariffFor(d.settings?.tariffs, nu);
  const hrs = hourly(d, date, day ? ex?.tomorrow : ex?.today).map((h) => {
    const p = pr?.hours.find((x) => x.date === date && x.hour === h.hour);
    return { ...h, price: p?.price ?? null };
  });
  const total = hrs.reduce((a, h) => a + h.kwh, 0);
  const peak = hrs.reduce((m, h) => (!m || h.kwh > m.kwh ? h : m), null);
  const strong = hrs.filter((h) => peak && h.kwh >= peak.kwh * 0.6);
  const [uur, setUur] = useState(null);
  const vakken = Array.from({ length: 24 }, (_, i) => { const h = hrs.find((x) => x.hour === i); return { k: i, v: h?.kwh ?? 0, price: h?.price ?? null }; }), k = vakken[uur ?? peak?.hour ?? 12];
  const terug = zonWaarde(t, afterSaldering ? nu : SALDERING_END), nuTerug = zonWaarde(t0, nu);
  const zelf = t?.stroom != null && terug != null ? t.stroom - terug : null; // zelf gebruiken i.p.v. terugleveren

  return (
    <Uitklap titel="Verwachting per uur" sub={hrs.length ? `${day ? "Morgen" : "Vandaag"} ~${nf(total, 1)} kWh, meest van ${hh(strong[0].hour)} tot ${hh(strong[strong.length - 1].hour + 1)} uur` : "Nog geen zonverwachting"}>
      <div className="seg" role="group" aria-label="Dag" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={day === 0} onClick={() => setDay(0)}>Vandaag</button>
        <button aria-pressed={day === 1} onClick={() => setDay(1)}>Morgen</button>
      </div>
      {hrs.length > 0 && (
        <>
          <div className="va-regel"><span>{uur == null ? "Piek, " : ""}{hh(k.k)} tot {hh(k.k + 1)} uur</span>{k.price != null && <small>beursprijs {euro(k.price)}</small>}</div>
          <Uren label="Verwachte zon per uur" vakken={vakken} sel={k} onKies={setUur} dec={1} bel={(x) => `${nf(x.v, 1)} kWh`} fmt={(x) => `${hh(x.k)} tot ${hh(x.k + 1)} uur: ${nf(x.v, 2)} kWh${x.price != null ? `, beursprijs ${euro(x.price)}` : ""}`} />
          <p className="note">Plan wasmachine en vaatwasser tussen {hh(strong[0].hour)} en {hh(strong.at(-1).hour + 1)} uur.</p>
        </>
      )}
      <details className="va-uitleg"><summary>Wat is zelf gebruiken waard?</summary><p className="note">
        {zelf != null ? (
          afterSaldering ? (
            <span>Elke kWh zon die je zelf gebruikt, scheelt je <b>{euro(zelf)}</b> (stroomprijs {euro(t.stroom)} min wat terugleveren netto oplevert, {euro(terug, 3)}).</span>
          ) : (
            <span>
              {t0?.kost && nuTerug != null ? <>Zon die je nu zelf gebruikt scheelt <b>{euro(t0.stroom - nuTerug)}</b> per kWh aan terugleverkosten.</> : "Tot 1 januari maakt het met salderen niet uit wanneer je stroom gebruikt."} <b>Vanaf 2027</b> scheelt zelf gebruiken <b>{euro(zelf)}</b> per kWh, want terugleveren levert dan netto {euro(terug, 3)} op.
              {total > 0 && <> Een vaatwasser (~1 kWh) op zon scheelt dan ~{euro(zelf)} per keer, de auto op zon (10 kWh) ~{euro(zelf * 10)}.</>}
            </span>
          )
        ) : (
          <span className="mute">Vul je stroom- en teruglevertarief vanaf 2027 in bij Instellingen om de waarde per kWh te zien.</span>
        )}
      </p></details>
    </Uitklap>
  );
}
