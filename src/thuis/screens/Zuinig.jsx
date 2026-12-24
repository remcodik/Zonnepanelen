// Inzicht > Verbruik. Volgorde: wat gebruikt het huis (auto apart), waar zit dat in, hoe sta je ervoor
// tegen je doel, en wat er nu aan staat. Doel en vergelijking gaan over het huis, nooit over de auto.
import { useMemo, useState } from "react";
import { solar } from "../derive.js";
import { DeltaBar, Ring, tone } from "../viz.jsx";
import { euro, nf } from "../format.js";
import { vergelijk, maandenTegenVorigJaar, besparing } from "../verbruik.js";
import HuisAuto, { WaarInHuis } from "./HuisAuto.jsx";
import { BeurtRij } from "./Beurten.jsx";
import Verbruik from "./Verbruik.jsx";

const ML = "JFMAMJJASOND".split("");
const teken = (v) => (v > 0 ? "+" : v < 0 ? "−" : "");

function useGoal() {
  const [g, setG] = useState(() => Number(localStorage.getItem("thuis:doel")) || -10);
  return [g, (v) => { localStorage.setItem("thuis:doel", String(v)); setG(v); }];
}

const Doelkeuze = ({ goal, setGoal }) => (
  <div className="va-doel">
    <span className="mute">Mijn doel voor het huis</span>
    <div className="seg" role="group" aria-label="Doel" style={{ gridTemplateColumns: "repeat(5,minmax(0,1fr))" }}>
      {[-5, -10, -15, -20, -25].map((g) => <button key={g} aria-pressed={goal === g} onClick={() => setGoal(g)} className="num">−{-g}%</button>)}
    </div>
  </div>
);

function Doel({ v, demo, d, goal, setGoal }) {
  const huis = useMemo(() => vergelijk(v.dagen, (x) => x.huis), [v.dagen]);
  const gas = useMemo(() => vergelijk(v.dagen, (x) => x.gas), [v.dagen]);
  const sluip = useMemo(() => vergelijk(v.dagen, (x) => x.sluip), [v.dagen]);
  const mnd = useMemo(() => maandenTegenVorigJaar(v.dagen, (x) => x.huis), [v.dagen]);
  const s = useMemo(() => solar(d), [d]);
  const zonPct = s.prevYtd ? Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100) : null;
  const kan = huis.pct != null, prijs = besparing(d.settings?.tariffs);
  const perJaar = kan && prijs != null ? (huis.toen - huis.nu) * 365 * prijs : null;
  const klaar = kan && huis.pct <= goal, c = kan ? tone(huis.pct) : "var(--grid)";
  const gemeten = v.dagen.filter((x) => x.vol).length;
  const rest = (x, eenheid, dec) => `${x.met}: ${nf(x.toen, dec)} ${eenheid}`;
  const nu = new Date().getMonth();
  return (
    <section className="card va">
      <h2 className="h2b">{!kan ? `Nog ${huis.nodig} ${huis.nodig === 1 ? "dag" : "dagen"} meten, dan zie je of je zuiniger wordt`
        : huis.pct === 0 ? `Je huis gebruikt evenveel als ${huis.met}` : `Je huis gebruikt ${Math.abs(huis.pct)}% ${huis.pct < 0 ? "minder" : "meer"} dan ${huis.met}`}</h2>
      <div className="va-ring">
        <Ring value={kan ? Math.max(0, -huis.pct) : gemeten} max={kan ? Math.abs(goal) : 14} size={128} stroke={13} color={c}>
          <div>
            <b className="num" style={{ fontSize: 32, color: kan ? c : undefined }}>{kan ? `${teken(huis.pct)}${Math.abs(huis.pct)}%` : gemeten}</b>
            <span className="mute" style={{ display: "block", fontSize: 13 }}>{kan ? `doel −${-goal}%` : "van 14 dagen"}</span>
          </div>
        </Ring>
        <div>
          {kan ? <>
            <b style={{ color: klaar ? "var(--good)" : undefined }}>{klaar ? "✓ Doel gehaald" : `Nog ${huis.pct - goal} procentpunt te gaan`}</b>
            {perJaar != null && Math.abs(perJaar) >= 1 && <span>{perJaar > 0 ? "Houd je dit vol, dan scheelt het " : "Blijft dit zo, dan kost het "}<b>{euro(Math.abs(perJaar), 0)}</b> per jaar{perJaar > 0 ? "" : " extra"}.</span>}
            <span className="mute">{nf(huis.nu, 1)} nu tegen {nf(huis.toen, 1)} kWh per dag toen</span>
          </> : <span className="mute">Dan komen hier huisstroom, gas en sluipverbruik, eerst tegen de weken ervoor. Zodra er een jaar gemeten is, met dezelfde dagen vorig jaar.</span>}
        </div>
      </div>
      <Doelkeuze goal={goal} setGoal={setGoal} />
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
      {kan && <DeltaBar label="Huisstroom, zonder auto" pct={huis.pct} goal={goal} demo={demo} base={rest(huis, "kWh per dag", 1)} />}
      {gas.pct != null && <DeltaBar label="Gas" pct={gas.pct} goal={goal} demo={demo} base={rest(gas, "m³ per dag", 1)} />}
      {sluip.pct != null && <DeltaBar label="Sluipverbruik" pct={sluip.pct} goal={goal} demo={demo} base={rest(sluip, "W", 0)} />}
      <DeltaBar label="Zonne-opbrengst" pct={zonPct} better="higher" base={`vorig jaar (${s.prevYear})`} />
      <p className="note">{huis.met && huis.met !== "vorig jaar" ? "Gas en sluipverbruik schommelen met het weer. Vergelijken met vorig jaar kan zodra er een jaar gemeten is. " : ""}{kan ? "Het streepje is je doel." : ""}</p>
    </section>
  );
}

export default function Zuinig({ d, vb, go }) {
  const [goal, setGoal] = useGoal();
  const { v, demo, fout } = vb, tariffs = d.settings?.tariffs;
  const leeg = v && !v.dagen.length;
  return (
    <>
      {demo && <div className="banner">Voorbeeld met je eigen tarieven en zon. Het wordt echt zodra Home Assistant meet.</div>}
      {fout && !v && <div className="banner err">Verbruik per dag komt nu niet binnen: {fout}</div>}
      {!v && !fout && <div className="banner">Verbruik laden…</div>}
      {leeg && <div className="banner">Home Assistant geeft nog geen uurcijfers van de meter en de zonnepanelen door. Kijk bij Instellingen, Aansluiten, of Energie gekoppeld is.</div>}
      {v && !leeg && <><HuisAuto v={v} demo={demo} tariffs={tariffs} /><WaarInHuis v={v} demo={demo} tariffs={tariffs} /></>}
      <BeurtRij d={d} go={go} />
      <Verbruik d={d} sluip={v && !demo ? v : null} />
      {v && !leeg && <Doel v={v} demo={demo} d={d} goal={goal} setGoal={setGoal} />}
    </>
  );
}
