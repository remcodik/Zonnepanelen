// Extra zon-inzicht: per paneel (omvormer) en wat je zonnestroom per uur waard is.
// Per paneel komt uit de lokale Envoy in Home Assistant (sensor.inverter_<serie>);
// zonder HA toont hij een voorbeeld. De uurwaarde rekent met de echte
// zonverwachting (Open-Meteo, geijkt op jouw opbrengst) en EPEX-prijzen.
import { useMemo, useState } from "react";
import { expectation, prices } from "../derive.js";
import { tariffFor, zonWaarde, SALDERING_END } from "../../calc.js";
import { nf, euro, hh, nlDate, addDays } from "../format.js";

// Voorbeeld: 16 IQ8+ omvormers, één doet het duidelijk minder.
const DEMO_INV = [212, 208, 215, 210, 206, 211, 214, 209, 171, 207, 213, 210, 205, 212, 209, 211].map((w, i) => ({ id: `12223610${String(i + 1).padStart(4, "0")}`, w }));

export function Panelen({ d }) {
  const live = Boolean(d.inverters);
  const list = d.inverters || DEMO_INV;
  const night = live && list.every((x) => x.w < 5);
  const sorted = [...list].sort((a, b) => a.w - b.w);
  const median = sorted[Math.floor(sorted.length / 2)]?.w || 0;
  const max = Math.max(1, ...list.map((x) => x.w));
  const low = median > 20 ? list.filter((x) => x.w < median * 0.85) : [];
  const total = list.reduce((a, x) => a + x.w, 0);
  const headline = night
    ? "Het is donker: de panelen leveren nu niets. Overdag zie je hier per paneel wat het doet."
    : low.length
      ? `${low.length === 1 ? "Eén paneel levert" : `${low.length} panelen leveren`} meer dan 15% minder dan de rest. Kijk naar schaduw, vuil of een storing.`
      : "Alle panelen leveren ongeveer even veel. Geen schaduw of storing te zien.";
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span className="mute" style={{ fontSize: 12 }}>Per paneel · {list.length} omvormers</span>
        <span className="num" style={{ fontSize: 13 }}>{nf(total)} W</span>
      </div>
      <h2 className="h2b" style={{ lineHeight: 1.3 }}>{headline}</h2>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(8, list.length)},minmax(0,1fr))`, gap: 6 }} role="img" aria-label="Vermogen per paneel">
        {list.map((x, i) => {
          const isLow = low.includes(x);
          return (
            <div key={x.id} title={`Omvormer ${x.id}: ${nf(x.w)} W`} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <div style={{ width: "100%", height: 56, borderRadius: 8, background: "var(--chip)", position: "relative", overflow: "hidden", border: isLow ? "2px solid var(--bad)" : "1px solid var(--line)" }}>
                <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(x.w / max) * 100}%`, background: isLow ? "var(--bad)" : "var(--sunf)", opacity: isLow ? 0.8 : 0.85, transition: "height .5s" }} />
              </div>
              <span className="num mute" style={{ fontSize: 10 }}>{i + 1}</span>
            </div>
          );
        })}
      </div>
      <p className="note">
        {live ? "Live uit je Envoy." : "Voorbeeld. Zodra Home Assistant met de Envoy gekoppeld is, zie je hier je eigen 16 panelen."} Het nummer is de volgorde van de omvormers in de Envoy, niet de plek op het dak.
      </p>
    </div>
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
  const maxK = Math.max(0.1, ...hrs.map((h) => h.kwh));
  const terug = zonWaarde(t, afterSaldering ? nu : SALDERING_END), nuTerug = zonWaarde(t0, nu);
  const zelf = t?.stroom != null && terug != null ? t.stroom - terug : null; // zelf gebruiken i.p.v. terugleveren

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <span className="mute" style={{ fontSize: 12 }}>Zon per uur · {day ? "morgen" : "vandaag"}</span>
      <h2 className="h2b" style={{ lineHeight: 1.3 }}>
        {hrs.length
          ? <>~{nf(total, 1)} kWh zon verwacht, het meest tussen {hh(strong[0].hour)}:00 en {hh(strong[strong.length - 1].hour + 1)}:00. Plan wasmachine, droger en vaatwasser dan.</>
          : "Nog geen zonverwachting voor deze dag."}
      </h2>
      <div className="seg" role="group" aria-label="Dag" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={day === 0} onClick={() => setDay(0)}>Vandaag</button>
        <button aria-pressed={day === 1} onClick={() => setDay(1)}>Morgen</button>
      </div>
      {hrs.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 110 }} role="img" aria-label="Verwachte zon per uur">
            {hrs.map((h) => (
              <div key={h.hour} title={`${hh(h.hour)}:00 · ${nf(h.kwh, 2)} kWh${h.price != null ? ` · EPEX ${euro(h.price)}` : ""}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, height: "100%", justifyContent: "flex-end" }}>
                <div style={{ width: "100%", borderRadius: "4px 4px 1px 1px", background: "var(--sunf)", opacity: strong.includes(h) ? 1 : 0.45, height: `${Math.max(3, (h.kwh / maxK) * 92)}%` }} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 3 }}>
            {hrs.map((h) => <span key={h.hour} className="num mute" style={{ flex: 1, textAlign: "center", fontSize: 9 }}>{h.hour % 3 === 0 ? hh(h.hour) : ""}</span>)}
          </div>
          <span className="mute" style={{ fontSize: 11 }}>Verwachte kWh per uur. Fel = de beste uren, piek ~{nf(peak.kwh, 1)} kWh om {hh(peak.hour)}:00.</span>
        </>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid var(--line)", paddingTop: 10, fontSize: 13, lineHeight: 1.45 }}>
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
      </div>
    </div>
  );
}
