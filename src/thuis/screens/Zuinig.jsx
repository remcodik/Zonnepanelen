// Inzicht > Stroom. Volgorde: wat gebruikt het huis (auto apart), hoe sta je ervoor tegen je doel,
// waar zit het in, wat er nu aan staat en of je zuiniger wordt. Doel en vergelijking gaan over het huis, nooit over de auto.
import { useMemo } from "react";
import Uitklap from "./Uitklap.jsx";
import { DeltaBar, tone } from "../viz.jsx";
import { euro, nf } from "../format.js";
import { vergelijk, maandenTegenVorigJaar, besparing, pompNotitie, voorNaStroom, naWijziging } from "../verbruik.js";
import { useNotities } from "../notities.js";
import HuisAuto, { Nachten, WaarInHuis } from "./HuisAuto.jsx";
import { BeurtRij } from "./Beurten.jsx";
import { StekkerRij } from "./Stekker.jsx";
import Doelen from "./Doelen.jsx";
import Bespaard from "./Bespaard.jsx";
import Verbruik from "./Verbruik.jsx";

const ML = "JFMAMJJASOND".split("");
const teken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "");

// Word je zuiniger? Huis, gas en sluipverbruik tegen eerder (of vorig jaar zodra dat gemeten is).
function Eerder({ v, demo, tariffs }) {
  const huis = useMemo(() => vergelijk(v.dagen, (x) => x.huis), [v.dagen]);
  const gas = useMemo(() => vergelijk(v.dagen, (x) => x.gas), [v.dagen]);
  const sluip = useMemo(() => vergelijk(v.dagen, (x) => x.sluip), [v.dagen]);
  const mnd = useMemo(() => maandenTegenVorigJaar(v.dagen, (x) => x.huis), [v.dagen]);
  const kan = huis.pct != null, prijs = besparing(tariffs);
  const perJaar = kan && prijs != null ? (huis.toen - huis.nu) * 365 * prijs : null;
  const rest = (x, eenheid, dec) => `${x.met}: ${nf(x.toen, dec)} ${eenheid}`;
  const nu = new Date().getMonth();
  return (
    <Uitklap titel="Vergeleken met eerder" sub={!kan ? `Nog ${huis.nodig} ${huis.nodig === 1 ? "dag" : "dagen"} meten, dan zie je of je zuiniger wordt`
        : huis.pct === 0 ? `Je huis gebruikt evenveel als ${huis.met}` : `Je huis gebruikt ${Math.abs(huis.pct)}% ${huis.pct < 0 ? "minder" : "meer"} dan ${huis.met}`}>
      {!kan && <p className="note">Dan komen hier huisstroom, gas en sluipverbruik, eerst tegen de weken ervoor. Zodra er een jaar gemeten is, met dezelfde dagen vorig jaar.</p>}
      {perJaar != null && Math.abs(perJaar) >= 1 && <p>{perJaar > 0 ? "Houd je dit vol, dan scheelt het " : "Blijft dit zo, dan kost het "}<b>{euro(Math.abs(perJaar), 0)}</b> per jaar{perJaar > 0 ? "" : " extra"}.</p>}
      {mnd.some((x) => x != null) && (
        <div>
          <div className="va-mnd" aria-label="Huisverbruik per maand tegen vorig jaar">
            {mnd.map((p, i) => (
              <div key={i} title={p == null ? `${ML[i]}: niet gemeten` : `${ML[i]}: ${teken(p)}${Math.abs(p)}%`}>
                <i className={p == null ? "leeg" : i === nu ? "nu" : ""} style={p == null ? null : { background: `color-mix(in srgb, ${tone(p)} ${Math.round(Math.min(1, 0.25 + Math.abs(p) / 14) * 100)}%, transparent)` }} />
                <span className="num">{p == null ? "" : `${teken(p)}${Math.abs(p)}`}</span><span className="mute">{ML[i]}</span>
              </div>
            ))}
          </div>
          <p className="note">Per maand in procenten tegen vorig jaar. Groen is zuiniger.</p>
        </div>
      )}
      {kan && <DeltaBar label="Huisstroom, zonder auto" pct={huis.pct} demo={demo} base={rest(huis, "kWh per dag", 1)} />}
      {gas.pct != null && <DeltaBar label="Gas" pct={gas.pct} demo={demo} base={rest(gas, "m³ per dag", 1)} />}
      {sluip.pct != null && <DeltaBar label="Sluipverbruik" pct={sluip.pct} demo={demo} base={rest(sluip, "W", 0)} />}
      {kan && huis.met !== "vorig jaar" && <p className="note">Gas en sluipverbruik schommelen met het weer. Vergelijken met vorig jaar kan zodra er een jaar gemeten is.</p>}
    </Uitklap>
  );
}

export default function Zuinig({ d, vb, go }) {
  const { v: v0, demo, fout } = vb, tariffs = d.settings?.tariffs;
  const nt = useNotities(), { lijst } = nt;
  const pomp = useMemo(() => (v0 && !demo ? voorNaStroom(v0.dagen, pompNotitie(lijst)) : null), [v0, demo, lijst]);
  const v = useMemo(() => v0 && naWijziging(v0, pomp?.op), [v0, pomp]);
  const leeg = v && !v.dagen.length;
  return (
    <>
      {demo && <div className="banner">Voorbeeld met je eigen tarieven en zon. Het wordt echt zodra Home Assistant meet.</div>}
      {fout && !v && <div className="banner err">Verbruik per dag komt nu niet binnen: {fout}</div>}
      {!v && !fout && <div className="banner">Verbruik laden…</div>}
      {leeg && <div className="banner">Home Assistant geeft nog geen uurcijfers van de meter en de zonnepanelen door. Kijk bij Instellingen, Aansluiten, of Energie gekoppeld is.</div>}
      {v && !leeg && <><HuisAuto v={v} demo={demo} tariffs={tariffs} nuW={demo ? null : d.energy.huis} pomp={pomp} nt={nt} /><Doelen v={v} demo={demo} tariffs={tariffs} velden={["huis", "sluip"]} pomp={pomp} />{!demo && <Bespaard v={v0} d={d} tariffs={tariffs} nt={nt} />}<WaarInHuis v={v} d={d} demo={demo} tariffs={tariffs} /><Nachten v={v} demo={demo} tariffs={tariffs} pomp={pomp} nt={nt} /></>}
      <Verbruik d={d} sluip={v && !demo ? v : null} />
      <BeurtRij d={d} go={go} />
      <StekkerRij d={d} go={go} />
      {v && !leeg && <Eerder v={v} demo={demo} tariffs={tariffs} />}
    </>
  );
}
