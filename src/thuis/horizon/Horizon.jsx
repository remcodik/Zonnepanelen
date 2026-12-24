// Schil van de Thuis-app: kop, menu en welk scherm er staat. Adressen: #nu, #lampen, #laden, …
//   Dag = nu + acties · Licht = lampen · Auto = laden · Inzicht · Huis · tandwiel = instellingen
import { useEffect, useRef } from "react";
import "./horizon.css";
import { Icon, P } from "../icons.jsx";
import { nlDate } from "../format.js";
import { tariffFor } from "../../calc.js";
import { rainSummary } from "../rain.js";
import { solar, expectation, prices, zonAlert } from "../derive.js";
import { usePlanCtx } from "../screens/Planner.jsx";
import NuKort, { flowNote } from "../screens/NuKort.jsx";
import Vandaag from "../screens/Vandaag.jsx";
import { zonMelding } from "../screens/ZonJaren.jsx";
import { BronRegel } from "../screens/Bronnen.jsx";
import Acties, { KnopRij } from "../screens/Acties.jsx";
import Inzicht from "../screens/Inzicht.jsx";
import Laden from "../screens/Laden.jsx";
import Sessies from "../screens/Sessies.jsx";
import Huis from "../screens/Huis.jsx";
import Recepten, { ReceptenRij } from "../screens/Recepten.jsx";
import Beurten, { BeurtRij } from "../screens/Beurten.jsx";
import Instellingen from "../screens/Instellingen.jsx";
import { countOn } from "../screens/Lampen.jsx";
import Dag from "./Dag.jsx";
import Licht from "./Licht.jsx";
import Accu from "./Accu.jsx";
import Vergelijk from "./Vergelijk.jsx";

const TABS = [["nu", "Dag"], ["lampen", "Licht"], ["laden", "Auto"], ["inzicht", "Inzicht"], ["huis", "Huis"]];
const INZICHT = [["zon", "Zon"], ["zuinig", "Verbruik"], ["prijzen", "Prijzen"], ["verbanden", "Verbanden"]];
const INSTEL = { tarieven: "Tarieven", adres: "Woonplaats en adres", werk: "Werkweek en wekker", koppelen: "Aansluiten", laden: "Slim laden", bronnen: "Bronnen en status", herinneringen: "iPhone-lijst" };
const receptNaam = (sub) => (!sub || sub === "zon" ? "Recepten" : sub === "instellen" ? "iPhone" : sub.startsWith("nieuw") ? "Nieuw" : sub.startsWith("wijzig-") ? "Wijzig" : "Recept");
const RUST_MS = 90000; // wandstand: na 90 s zonder tik terug naar Dag

const Tandwiel = () => <Icon size={21} d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5" />;

// Wat niet op Dag zelf past: kerncijfers, kort overzicht, agenda, bronnen.
function AllesVanNu({ d, ctx, go }) {
  const tariff = tariffFor(d.settings?.tariffs, nlDate());
  return (
    <>
      <NuKort d={d} e={d.energy} s={solar(d)} ex={expectation(d)} pr={prices(d)} tariff={tariff} plan={ctx.plan} rain={rainSummary(d.rain)} go={go} note={flowNote(d.energy, tariff)} />
      <Vandaag d={d} />
      <BronRegel d={d} go={go} style={{ width: "100%" }} />
    </>
  );
}

export default function Horizon({ d, now, route, go, auth, theme, ipad, dwars }) {
  const ctx = usePlanCtx(d);
  const wand = route.screen === "wand";
  const scherm = wand ? "nu" : route.screen;
  const naarWand = useRef(false);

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
      <button className="hz-actieknop" onClick={() => go("acties")} aria-label="Alle acties" aria-pressed={scherm === "acties"}><Icon d={P.nu} size={17} />Acties</button>
      <button onClick={() => go("instellingen")} aria-label="Instellingen" aria-pressed={scherm === "instellingen"}><Tandwiel /></button>
    </div>
  );
  const aan = countOn(d.lamps);
  const tabs = (
    <nav className="hz-tabs" aria-label="Hoofdmenu">
      {TABS.map(([k, l]) => <button key={k} onClick={() => go(k, k === "inzicht" ? "zon" : undefined)} aria-current={(k === scherm || (k === "huis" && scherm === "recepten")) && route.sub !== "alles" ? "page" : "false"} aria-label={k === "lampen" && aan ? `Licht, ${aan} lampen aan` : undefined}>{l}{k === "lampen" && aan > 0 && <sup>{aan}</sup>}</button>)}
    </nav>
  );
  const fouten = [...d.errors, ...(d.ha.mode === "fout" ? [`Home Assistant: ${d.ha.error}. Je ziet nu voorbeelddata.`] : [])];
  const zonFout = zonMelding(zonAlert(d));
  const soort = `${ipad ? " ipad-hz" : ""}${dwars ? " dwars" : ""}`;

  if (scherm === "nu" && route.sub !== "alles") {
    const melding = fouten.length ? <button className="hz-fout" onClick={() => go("instellingen", "bronnen")}>{fouten.length === 1 ? fouten[0] : `${fouten.length} bronnen reageren niet. Tik voor details.`}</button>
      : zonFout ? <button className="hz-fout" onClick={() => go("inzicht", "zon")}>{zonFout}</button> : null;
    return (
      <div className={`hz-app dag${soort}`}>
        <Dag d={d} ctx={ctx} now={now} go={go} knoppen={knoppen} melding={melding} />
        {tabs}
        {d.toast && <div className="toast">{d.toast}</div>}
      </div>
    );
  }

  const beurt = scherm === "huis" && route.sub === "beurten";
  const naam = scherm === "nu" ? "Vandaag" : scherm === "lampen" ? "Licht" : scherm === "laden" && route.sub !== "sessies" ? "Auto" : scherm === "instellingen" ? INSTEL[route.sub] || "Instellingen" : { laden: "Laadsessies", inzicht: "Inzicht", huis: beurt ? "Beurten" : "Huis", recepten: receptNaam(route.sub), acties: route.sub?.startsWith("indelen") ? "Knoppen" : "Acties" }[scherm];
  // Terug = naar waar je vandaan kwam (binnen de app), anders naar Dag.
  const naar = (sc, sub) => () => (sessionStorage.getItem("thuis:intern") ? history.back() : go(sc, sub));
  const terug = scherm === "nu" || scherm === "acties" ? naar("nu") : scherm === "laden" && route.sub === "sessies" ? naar("laden") : beurt ? naar("huis") : scherm === "recepten" ? naar(...(receptNaam(route.sub) === "Recepten" ? ["huis"] : ["recepten"])) : null;
  const kolommen = ipad && !beurt && ["inzicht", "huis", "acties", "nu", "instellingen"].includes(scherm);
  return (
    <div className={`hz-app${soort}`}>
      <header className="hz-kopbalk">
        {terug && <button className="hz-terug" onClick={terug} aria-label="Terug">‹</button>}
        <h1>{naam}</h1>
        {knoppen}
      </header>
      <main className="hz-main">
        {scherm !== "recepten" && fouten.map((e) => <div key={e} className="banner err">{e}</div>)}
        {scherm === "inzicht" && (
          <div className="seg hz-seg" role="group" aria-label="Onderdeel" style={{ gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
            {INZICHT.map(([k, l]) => <button key={k} aria-pressed={k === route.sub} onClick={() => go("inzicht", k)}>{l}</button>)}
          </div>
        )}
        {scherm === "inzicht" && route.sub === "zon" && zonFout && <div className="banner err">{zonFout}</div>}
        {scherm === "inzicht" && route.sub === "zon" && <Vergelijk s={solar(d)} dark={theme.dark} />}
        <div className={kolommen ? "stack cols" : "stack"}>
          {scherm === "nu" && <AllesVanNu d={d} ctx={ctx} go={go} />}
          {scherm === "acties" && <Acties key={route.sub || "-"} d={d} go={go} ctx={ctx} sub={route.sub} />}
          {scherm === "lampen" && <Licht d={d} dark={theme.dark} ipad={ipad || dwars} go={go} ctx={ctx} beheer={route.sub === "scenes"} />}
          {scherm === "laden" && (route.sub === "sessies" ? <Sessies d={d} go={go} /> : <><KnopRij d={d} ctx={ctx} go={go} scherm="auto" /><Accu d={d} ctx={ctx} dark={theme.dark} /><Laden d={d} ipad={ipad} go={go} ctx={ctx} /></>)}
          {scherm === "inzicht" && <Inzicht d={d} sub={route.sub} go={go} />}
          {beurt && <Beurten d={d} />}
          {scherm === "huis" && !beurt && <KnopRij d={d} ctx={ctx} go={go} scherm="huis" />}
          {scherm === "huis" && !beurt && <BeurtRij d={d} go={go} />}
          {scherm === "huis" && !beurt && <ReceptenRij go={go} />}
          {scherm === "recepten" && <Recepten d={d} go={go} sub={route.sub} />}
          {scherm === "huis" && !beurt && <Huis d={d} auth={auth} go={go} />}
          {scherm === "instellingen" && <Instellingen d={d} go={go} ctx={ctx} sub={route.sub} auth={auth} theme={theme} />}
        </div>
      </main>
      {tabs}
      {d.toast && <div className="toast">{d.toast}</div>}
    </div>
  );
}
