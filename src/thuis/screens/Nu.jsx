import { useMemo } from "react";
import NuKort from "./NuKort.jsx";
import { rainSummary } from "../rain.js";
import { solar, expectation, prices } from "../derive.js";
import { usePlanCtx } from "./Planner.jsx";
import { tariffFor } from "../../calc.js";
import { nf, euro, nlDate } from "../format.js";
import { BronRegel } from "./Bronnen.jsx";
import { useKlok, WekkerStand } from "../klok.jsx";
import { VasteActies } from "./Acties.jsx";

export function flowNote(e, tariff) {
  const zon = e.zon || 0, huis = e.huis || 0, net = e.net || 0, auto = e.auto || 0;
  const prijs = tariff?.stroom != null ? ` voor ${euro(tariff.stroom)} per kWh` : "";
  const car = auto > 50 ? ` en de auto ${nf(auto)} W` : "";
  if (zon < 20) return `Er komt nu geen zonnestroom binnen. Je woning vraagt ${nf(huis)} W${car}; dat komt van het net${prijs}.`;
  if (net < 0) {
    const self = Math.round(((zon + net) / zon) * 100);
    return `Je gebruikt nu ${self}% van je zonnestroom zelf. ${nf(-net)} W gaat naar het net.`;
  }
  return `De zon levert ${nf(zon)} W, je woning${car ? " en auto vragen" : " vraagt"} meer. ${nf(net)} W komt van het net${prijs}.`;
}

export default function Nu({ d, go }) {
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const ex = useMemo(() => expectation(d), [d.history, d.forecast]);
  const pr = useMemo(() => prices(d), [d.prices]);
  const ctx = usePlanCtx(d);
  const klok = useKlok();
  const plan = ctx.plan;
  const tariff = tariffFor(d.settings?.tariffs, nlDate());
  const e = d.energy;

  return (
    <>
      <WekkerStand k={klok} go={go} />
      <NuKort d={d} e={e} s={s} ex={ex} pr={pr} tariff={tariff} plan={plan} ctx={ctx} rain={rainSummary(d.rain)} go={go} note={flowNote(e, tariff)} strip={<VasteActies d={d} go={go} ctx={ctx} />} />
      <BronRegel d={d} go={go} style={{ width: "100%" }} />
    </>
  );
}
