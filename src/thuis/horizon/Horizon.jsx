// De horizon: het nieuwe ontwerp van de Thuis-app. Zelfde data, adressen (#nu, #lampen, …) en
// instellingen als het vorige ontwerp; elk bestaand onderdeel heeft hier zijn plek:
//   Dag = nu + acties · Licht = lampen · Auto = laden · Inzicht · Huis · tandwiel = instellingen
import { useEffect, useRef } from "react";
import "./horizon.css";
import { Icon, P } from "../icons.jsx";
import { nlDate } from "../format.js";
import { tariffFor } from "../../calc.js";
import { rainSummary } from "../rain.js";
import { solar, expectation, prices } from "../derive.js";
import { usePlanCtx } from "../screens/Planner.jsx";
import NuKort from "../screens/NuKort.jsx";
import { flowNote } from "../screens/Nu.jsx";
import Vandaag from "../screens/Vandaag.jsx";
import { BronRegel } from "../screens/Bronnen.jsx";
import Agenda from "../screens/Agenda.jsx";
import Acties from "../screens/Acties.jsx";
import Inzicht from "../screens/Inzicht.jsx";
import Laden from "../screens/Laden.jsx";
import Sessies from "../screens/Sessies.jsx";
import Huis from "../screens/Huis.jsx";
import Instellingen from "../screens/Instellingen.jsx";
import { kiesOntwerp } from "../ontwerp.js";
import Dag from "./Dag.jsx";
import Licht from "./Licht.jsx";
import Accu from "./Accu.jsx";
import Vergelijk from "./Vergelijk.jsx";

const TABS = [["nu", "Dag"], ["lampen", "Licht"], ["laden", "Auto"], ["inzicht", "Inzicht"], ["huis", "Huis"]];
const INZICHT = [["zon", "Zon"], ["zuinig", "Verbruik"], ["prijzen", "Prijzen"], ["verbanden", "Verbanden"]];
const RUST_MS = 90000; // wandstand: na 90 s zonder tik terug naar Dag

const Tandwiel = () => <Icon size={21} d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5" />;

// Alles wat op het vorige Nu-scherm stond en niet op Dag zelf past: kerncijfers, kort overzicht, agenda, bronnen.
function AllesVanNu({ d, ctx, go }) {
  const tariff = tariffFor(d.settings?.tariffs, nlDate());
  return (
    <>
      <NuKort d={d} e={d.energy} s={solar(d)} ex={expectation(d)} pr={prices(d)} tariff={tariff} plan={ctx.plan} ctx={ctx} rain={rainSummary(d.rain)} go={go} note={flowNote(d.energy, tariff)} />
      <Vandaag d={d} go={go} />
      <BronRegel d={d} go={go} style={{ width: "100%" }} />
    </>
  );
}

export default function Horizon({ d, now, route, go, auth, theme, ipad, dwars, title }) {
  const ctx = usePlanCtx(d);
  const wand = route.screen === "wand";
  const scherm = wand ? "nu" : route.screen;
  const naarWand = useRef(false);

  useEffect(() => {
    document.documentElement.classList.add("hz");
    return () => document.documentElement.classList.remove("hz");
  }, []);

  // Wandstand (iPad aan de muur): van elk ander scherm vanzelf terug naar Dag.
  if (wand) naarWand.current = true;
  useEffect(() => {
    if (!naarWand.current || wand) return;
    let x;
    const tik = () => { clearTimeout(x); x = setTimeout(() => go("wand"), RUST_MS); };
    tik();
    ["pointerdown", "keydown", "scroll"].forEach((n) => window.addEventListener(n, tik, { passive: true }));
    return () => { clearTimeout(x); ["pointerdown", "keydown", "scroll"].forEach((n) => window.removeEventListener(n, tik)); };
  }, [wand, route.screen, route.sub]); // eslint-disable-line react-hooks/exhaustive-deps

  const knoppen = (
    <div className="hz-knoppen">
      <button onClick={d.reload} aria-label="Ververs"><Icon d={P.refresh} size={20} style={d.loading ? { animation: "spin 1s linear infinite" } : null} /></button>
      <button onClick={() => { naarWand.current = false; go(wand ? "nu" : "wand"); }} aria-label={wand ? "Wandstand uit" : "Wandstand aan"} aria-pressed={wand}><Icon d={P.ipad} size={20} style={{ transform: "rotate(90deg)" }} /></button>
      <button onClick={() => kiesOntwerp("vorig")} aria-label="Naar het vorige ontwerp"><Icon d={P.grid} size={20} /></button>
      <button onClick={() => go("instellingen")} aria-label="Instellingen" aria-pressed={scherm === "instellingen"}><Tandwiel /></button>
    </div>
  );
  const tabs = (
    <nav className="hz-tabs" aria-label="Hoofdmenu">
      {TABS.map(([k, l]) => <button key={k} onClick={() => go(k, k === "inzicht" ? "zon" : undefined)} aria-current={k === scherm && !["alles", "agenda"].includes(route.sub) ? "page" : "false"}>{l}</button>)}
    </nav>
  );
  const fouten = [...d.errors, ...(d.ha.mode === "fout" ? [`Home Assistant: ${d.ha.error}. Je ziet nu voorbeelddata.`] : [])];
  const soort = `${ipad ? " ipad-hz" : ""}${dwars ? " dwars" : ""}`;

  if (scherm === "nu" && !["alles", "agenda"].includes(route.sub)) {
    return (
      <div className={`hz-app dag${soort}`}>
        <Dag d={d} ctx={ctx} now={now} go={go} knoppen={knoppen} />
        {fouten.length > 0 && <button className="hz-fout" onClick={() => go("instellingen", "bronnen")}>{fouten.length === 1 ? fouten[0] : `${fouten.length} bronnen geven een fout`}</button>}
        {tabs}
        {d.toast && <div className="toast">{d.toast}</div>}
      </div>
    );
  }

  const naam = scherm === "nu" ? (route.sub === "agenda" ? "Agenda" : "Vandaag") : scherm === "lampen" ? "Licht" : scherm === "laden" && route.sub !== "sessies" ? "Auto" : title;
  const terug = scherm === "nu" || scherm === "acties" ? () => go("nu") : scherm === "laden" && route.sub === "sessies" ? () => go("laden") : null;
  const kolommen = ipad && ["inzicht", "huis", "acties", "nu", "instellingen"].includes(scherm);
  return (
    <div className={`hz-app${soort}`}>
      <header className="hz-kopbalk">
        {terug && <button className="hz-terug" onClick={terug} aria-label="Terug">‹</button>}
        <h1>{naam}</h1>
        {knoppen}
      </header>
      <main className="hz-main">
        {fouten.map((e) => <div key={e} className="banner err">{e}</div>)}
        {scherm === "inzicht" && (
          <div className="seg hz-seg" role="group" aria-label="Onderdeel" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
            {INZICHT.map(([k, l]) => <button key={k} aria-pressed={k === route.sub} onClick={() => go("inzicht", k)}>{l}</button>)}
          </div>
        )}
        {scherm === "inzicht" && route.sub === "zon" && <Vergelijk s={solar(d)} dark={theme.dark} />}
        <div className={kolommen ? "stack cols" : "stack"}>
          {scherm === "nu" && (route.sub === "agenda" ? <Agenda d={d} now={now} /> : <AllesVanNu d={d} ctx={ctx} go={go} />)}
          {scherm === "acties" && <Acties d={d} go={go} />}
          {scherm === "lampen" && <Licht d={d} dark={theme.dark} ipad={ipad || dwars} />}
          {scherm === "laden" && (route.sub === "sessies" ? <Sessies d={d} go={go} /> : <><Accu d={d} ctx={ctx} dark={theme.dark} /><Laden d={d} ipad={ipad} go={go} ctx={ctx} zonderAuto /></>)}
          {scherm === "inzicht" && <Inzicht d={d} sub={route.sub} go={go} zonderMenu />}
          {scherm === "huis" && <Huis d={d} auth={auth} go={go} />}
          {scherm === "instellingen" && <Instellingen d={d} go={go} sub={route.sub} auth={auth} theme={theme} />}
        </div>
      </main>
      {tabs}
      {d.toast && <div className="toast">{d.toast}</div>}
    </div>
  );
}
