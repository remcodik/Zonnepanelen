import { useMemo } from "react";
import Flow from "./Flow.jsx";
import Vandaag from "./Vandaag.jsx";
import { solar, expectation, prices } from "../derive.js";
import { usePlanCtx } from "./Planner.jsx";
import { tariffFor } from "../../calc.js";
import { nf, euro, kwh, nlDate, time } from "../format.js";
import { SelfBar } from "../viz.jsx";
import { BronRegel } from "./Bronnen.jsx";

export function flowNote(e, tariff) {
  const zon = e.zon || 0, huis = e.huis || 0, net = e.net || 0, auto = e.auto || 0;
  const prijs = tariff?.stroom != null ? ` voor ${euro(tariff.stroom)} per kWh` : "";
  const car = auto > 50 ? ` en de auto ${nf(auto)} W` : "";
  if (zon < 20) return `Er komt nu geen zonnestroom binnen. Je woning vraagt ${nf(huis)} W${car}; dat komt van het net${prijs}.`;
  if (net < 0) {
    const self = Math.round(((zon + net) / zon) * 100);
    return `${self}% van je zonnestroom gebruik je nu zelf. Er gaat ${nf(-net)} W naar het net.`;
  }
  return `De zon levert ${nf(zon)} W, je woning${car ? " en auto vragen" : " vraagt"} meer. ${nf(net)} W komt van het net${prijs}.`;
}

export default function Nu({ d, go }) {
  const s = useMemo(() => solar(d), [d.history, d.summary, d.settings]);
  const ex = useMemo(() => expectation(d), [d.history, d.forecast]);
  const pr = useMemo(() => prices(d), [d.prices]);
  const ctx = usePlanCtx(d);
  const plan = ctx.plan;
  const tariff = tariffFor(d.settings?.tariffs, nlDate());
  const e = d.energy;

  return (
    <>
      <div className="card" style={{ padding: "8px 0 18px" }}>
        <Flow e={e} todayWh={s.todayWh} autoLabel={e.auto > 0 ? "Auto · laadt" : "Auto · wacht"} />
        <div style={{ margin: "14px 22px 0" }}><SelfBar zon={e.zon || 0} huis={e.huis || 0} /></div>
        {e.balans?.msg && <div className="banner" style={{ margin: "10px 18px 0", fontSize: 12 }}>{e.balans.msg}</div>}
        <div className="mute" style={{ margin: "8px 22px 0", fontSize: 11, lineHeight: 1.45 }}>
          Woning = zon + net − auto: de laadpaal zit achter de slimme meter, dus de auto telt niet mee in je woningverbruik.
        </div>
        <BronRegel d={d} go={go} style={{ margin: "10px 18px 0" }} />
      </div>

      <Vandaag d={d} />

      <div className="grid2">
        <div className="tile">
          <span className="k">Stroomprijs nu (EPEX)</span>
          <span className="v num">{pr?.now ? euro(pr.now.price) : "–"}</span>
          {pr?.now && (
            <span className="s" style={{ color: pr.now.price <= pr.avg ? "var(--good)" : "var(--sun)", fontWeight: 500 }}>
              {pr.now.price <= pr.avg ? "Onder" : "Boven"} daggemiddelde {euro(pr.avg)}
            </span>
          )}
        </div>
        <div className="tile">
          <span className="k">Zon morgen</span>
          <span className="v num">
            {ex?.tomorrow != null ? `~${nf(ex.tomorrow, 1)}` : "–"}
            <span className="mute" style={{ fontSize: 14 }}> kWh</span>
          </span>
          <span className="s">{ex ? `Verwachting ${ex.place || ""}` : "Woonplaats invullen in instellingen"}</span>
        </div>
        <button className="tile" onClick={() => go("inzicht", "zon")} style={{ cursor: "pointer", font: "inherit" }}>
          <span className="k">Opgewekt sinds {s.first ? s.first.slice(0, 4) : "start"}</span>
          <span className="v num">
            {kwh(s.lifetime, 0)}
            <span className="mute" style={{ fontSize: 14 }}> kWh</span>
          </span>
          <span className="s">16 panelen · 6,48 kWp</span>
        </button>
        <button className="tile" onClick={() => go("laden")} style={{ cursor: "pointer", background: "var(--ink)", color: "var(--bg)", border: 0, font: "inherit" }}>
          <span style={{ fontSize: 12, opacity: 0.7 }}>Auto · vertrek {ctx.depLabel}</span>
          <span className="num" style={{ fontSize: 26, fontWeight: 500 }}>{plan.need < 0.5 ? "Vol" : plan.short > 0.5 ? `${Math.round(plan.finalSoc)}%` : `${time(plan.readyAt)}`}</span>
          <span style={{ fontSize: 12, fontWeight: 500 }}>{plan.need < 0.5 ? "Niets te laden" : `${plan.short > 0.5 ? "haalt het niet" : "klaar"} · ${plan.sunShare}% zon →`}</span>
        </button>
      </div>
    </>
  );
}
