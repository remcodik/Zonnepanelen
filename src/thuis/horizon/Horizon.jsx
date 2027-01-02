// Schil van de Thuis-app: kop, menu en welk scherm er staat. Adressen: #nu, #lampen, #laden, …
//   Dag = nu · Licht = lampen · Auto = laden · Inzicht · Huis = knoppen, apparaten, rond het huis, boodschappen en recepten · tandwiel = instellingen
import { useEffect, useRef } from "react";
import "./horizon.css";
import "./grafiek.css";
import { Icon, P } from "../icons.jsx";
import { nlDate, sinds } from "../format.js";
import { tariffFor } from "../../calc.js";
import { solar, expectation, zonAlert } from "../derive.js";
import { usePlanCtx } from "../screens/Planner.jsx";
import NuKort, { flowNote } from "../screens/NuKort.jsx";
import Vandaag from "../screens/Vandaag.jsx";
import { zonMelding } from "../screens/ZonJaren.jsx";
import { BronRegel } from "../screens/Bronnen.jsx";
import Agenda from "../screens/Agenda.jsx";
import Taken from "../screens/Taken.jsx";
import { Indelen, KnopRij } from "../screens/Acties.jsx";
import Inzicht from "../screens/Inzicht.jsx";
import Laden, { LaadOpbrengst, Week } from "../screens/Laden.jsx";
import Bereik from "../screens/Bereik.jsx";
import Sessies from "../screens/Sessies.jsx";
import Huis from "../screens/Huis.jsx";
import Boodschappen from "../screens/Boodschappen.jsx";
import Recepten from "../screens/Recepten.jsx";
import Beurten from "../screens/Beurten.jsx";
import Stekker from "../screens/Stekker.jsx";
import Instellingen from "../screens/Instellingen.jsx";
import { aantalOpLijst } from "../boodschappen.js";
import { useRecepten } from "../recepten.js";
import { countOn } from "../screens/Lampen.jsx";
import { liveStand, stilTekst } from "./stand.js";
import Dag from "./Dag.jsx";
import Licht from "./Licht.jsx";
import Accu from "./Accu.jsx";
import Vergelijk from "./Vergelijk.jsx";

const TABS = [["nu", "Dag"], ["lampen", "Licht"], ["laden", "Auto"], ["inzicht", "Inzicht"], ["huis", "Huis"]];
const INZICHT = [["zuinig", "Stroom"], ["gas", "Gas"], ["zon", "Zon"], ["prijzen", "Prijzen"], ["verbanden", "Verbanden"]];
// Onderdelen bovenaan Auto en Huis, met hun adres.
const DELEN = {
  laden: [["laden", "Laden", ["laden"]], ["week", "Werkweek en wekker", ["laden", "week"]], ["opbrengst", "Opbrengst", ["laden", "opbrengst"]]],
  huis: [["knoppen", "Knoppen", ["huis"]], ["apparaten", "Apparaten", ["huis", "apparaten"]], ["rond", "Rond het huis", ["huis", "rond"]], ["boodschappen", "Boodschappen", ["huis", "boodschappen"]], ["recepten", "Recepten", ["recepten"]]],
};
const APPARAAT = ["apparaten", "auto", "licht", "tv", "roomba", "ketel", "vaat", "meten"]; // #huis/tv opent de regel van de tv
function deelVan(scherm, sub) {
  if (scherm === "laden") return sub === "sessies" ? null : ["week", "opbrengst"].includes(sub) ? sub : "laden";
  if (scherm === "recepten") return receptNaam(sub) === "Recepten" ? "recepten" : null;
  if (scherm === "huis") return ["beurten", "stekker"].includes(sub) ? null : ["rond", "boodschappen"].includes(sub) ? sub : APPARAAT.includes(sub) ? "apparaten" : "knoppen";
  return null;
}
function Delen({ d, van, deel, go }) {
  const { nieuw } = useRecepten();
  const lijst = aantalOpLijst(d);
  return (
    <div className={`seg hz-seg hs-seg${van === "huis" ? " vijf" : ""}`} role="group" aria-label={`Onderdeel van ${van === "huis" ? "Huis" : "Auto"}`}>
      {DELEN[van].map(([k, l, adres]) => {
        const n = k === "recepten" ? nieuw.length : k === "boodschappen" ? lijst : 0; // recepten: van de iPhone, nog niet bewaard
        return <button key={k} aria-pressed={k === deel} aria-label={n ? `${l}, ${n} ${k === "recepten" ? "nieuw" : "op je lijst"}` : undefined} onClick={() => go(...adres)}>{l}{n > 0 && <sup>{n}</sup>}</button>;
      })}
    </div>
  );
}
const INSTEL = { tarieven: "Tarieven", adres: "Woonplaats en adres", werk: "Werkweek en wekker", koppelen: "Aansluiten", laden: "Slim laden", bronnen: "Bronnen en status", regels: "Slimme regels", herinneringen: "iPhone-lijst" };
const receptNaam = (sub) => (!sub || sub === "zon" ? "Recepten" : sub === "instellen" ? "iPhone" : sub.startsWith("nieuw") ? "Nieuw" : sub.startsWith("wijzig-") ? "Wijzig" : "Recept");
// Geopend door een tik op een widget: welke widgetpagina, anders null (VAN_WIDGET in widget/Widgets.jsx).
const vanWidget = () => { const w = sessionStorage.getItem("thuis:vanwidget"); return /^[a-z]+$/.test(w || "") ? w : null; };
const RUST_MS = 90000; // wandstand en wisselende widgets: na 90 s zonder tik terug
function naRust(fn) {
  let x;
  const tik = () => { clearTimeout(x); x = setTimeout(fn, RUST_MS); }, op = ["pointerdown", "keydown", "scroll"];
  tik();
  op.forEach((n) => window.addEventListener(n, tik, { passive: true }));
  return () => { clearTimeout(x); op.forEach((n) => window.removeEventListener(n, tik)); };
}

// Wat niet op Dag zelf past: kerncijfers, kort overzicht, agenda, bronnen.
function AllesVanNu({ d, ctx, go }) {
  const tariff = tariffFor(d.settings?.tariffs, nlDate());
  return (
    <>
      <NuKort d={d} e={d.energy} s={solar(d)} ex={expectation(d)} tariff={tariff} plan={ctx.plan} go={go} note={flowNote(d.energy, tariff)} />
      <Vandaag d={d} go={go} />
      <BronRegel d={d} go={go} style={{ width: "100%" }} />
    </>
  );
}

export default function Horizon({ d, now, route, go, auth, dark, ipad, dwars }) {
  const ctx = usePlanCtx(d);
  const wand = route.screen === "wand";
  const scherm = wand ? "nu" : route.screen;
  const naarWand = useRef(false);
  const van = vanWidget();

  // Wandstand (iPad aan de muur): van elk ander scherm vanzelf terug naar Dag.
  if (wand) naarWand.current = true;
  useEffect(() => {
    if (!naarWand.current || wand) return;
    return naRust(() => go("wand"));
  }, [wand, route.screen, route.sub]); // eslint-disable-line react-hooks/exhaustive-deps

  // De iPad liet widgets wisselen (w.html#wissel) en je tikte om te bedienen: vanzelf weer terug. Niet uit een recept.
  useEffect(() => {
    if (van !== "wissel" || wand || naarWand.current || route.screen === "recepten") return;
    return naRust(() => { location.href = "/thuis/w.html#wissel"; });
  }, [van, wand, route.screen, route.sub]);

  // Bolletje naast verversen: groen = live. Bij rood staat de reden ernaast; tik daarop voor Bronnen en status.
  const stand = liveStand(d, now), opDag = scherm === "nu" && !["alles", "agenda"].includes(route.sub);
  // Rechtsboven: Instellingen, en op Dag ook verversen en de wandstand. Op de iPad staat de wandstand op elk scherm.
  // In de wandstand is Dag schermvullend: geen menu, en alleen nog Sluit (en de reden als hij niet live is).
  const naarWandKnop = ipad || (scherm === "nu" && !(van && stand.kort)); // met de terugknop naar de widgets én een reden past hij niet
  const knoppen = (
    <div className="hz-knoppen">
      {opDag && stand.kort && <button className="hz-stand" onClick={() => go("instellingen", "bronnen")} aria-label={`Niet live: ${stand.lang}. Tik voor de bronnen`}><i className={`hz-live ${stand.k}`} /><span>{stand.kort}</span></button>}
      {scherm === "nu" && !wand && (
        <button className={`hz-ververs${d.loading ? " draait" : ""}`} onClick={d.reload} disabled={d.loading} aria-label={`${d.loading ? "Verversen…" : "Verversen"}, ${stand.lang}`}>
          {!(opDag && stand.kort) && <i className={`hz-live ${stand.k}`} />}<Icon d={P.refresh} size={20} />
        </button>
      )}
      {van && !wand && <button onClick={() => { location.href = `/thuis/w.html#${van}`; }} aria-label="Terug naar de widgets"><Icon d={P.widgets} size={21} /></button>}
      {wand ? <button className="hz-sluit" onClick={() => { naarWand.current = false; go("nu"); }} aria-label="Wandstand uit">Sluit</button>
        : naarWandKnop && <button onClick={() => { naarWand.current = false; go("wand"); }} aria-label="Wandstand aan"><Icon d={P.ipad} size={20} style={{ transform: "rotate(90deg)" }} /></button>}
      {!wand && <button onClick={() => go("instellingen")} aria-label="Instellingen" aria-pressed={scherm === "instellingen"}><Icon d={P.tandwiel} size={22} sw={1.6} /></button>}
    </div>
  );
  const aan = countOn(d.lamps);
  const tabs = (
    <nav className="hz-tabs" aria-label="Hoofdmenu">
      {TABS.map(([k, l]) => <button key={k} onClick={() => go(k === "nu" && naarWand.current ? "wand" : k, k === "inzicht" ? "zuinig" : undefined)} aria-current={(k === scherm || (k === "huis" && scherm === "recepten")) && !["alles", "agenda"].includes(route.sub) ? "page" : "false"} aria-label={k === "lampen" && aan ? `Licht, ${aan} lampen aan` : undefined}>{l}{k === "lampen" && aan > 0 && <sup>{aan}</sup>}</button>)}
    </nav>
  );
  const fouten = d.errors, stil = stilTekst(d);
  const zonFout = zonMelding(zonAlert(d));
  const soort = `${ipad ? " ipad-hz" : ""}${dwars ? " dwars" : ""}`;

  if (opDag) {
    // Bovenaan staat al waarom; hier van wanneer de cijfers zijn.
    const melding = d.weg ? <button className="hz-fout" onClick={() => go("instellingen", "bronnen")}>{d.stil.at ? `Laatst gemeten: ${sinds(d.stil.at)}` : "Nog niets gemeten op dit toestel"}</button>
      : fouten.length ? <button className="hz-fout" onClick={() => go("instellingen", "bronnen")}>{fouten.length === 1 ? fouten[0] : `${fouten.length} bronnen reageren niet. Tik voor details.`}</button>
      : zonFout ? <button className="hz-fout" onClick={() => go("inzicht", "zon")}>{zonFout}</button> : null;
    return (
      <div className={`hz-app dag${soort}${wand ? " wand" : ""}`}>
        <Dag morgen={route.sub === "morgen"} d={d} ctx={ctx} now={now} go={go} knoppen={knoppen} melding={melding} />
        {!wand && tabs}
        {d.toast && <div className="toast">{d.toast}</div>}
      </div>
    );
  }

  const deel = deelVan(scherm, route.sub);
  const beurt = scherm === "huis" && ["beurten", "stekker"].includes(route.sub);
  const naam = scherm === "nu" ? (route.sub === "agenda" ? "Agenda en taken" : "Vandaag") : scherm === "lampen" ? "Licht" : scherm === "laden" && route.sub !== "sessies" ? "Auto" : scherm === "instellingen" ? INSTEL[route.sub] || "Instellingen" : { laden: "Laadsessies", inzicht: "Inzicht", huis: beurt ? (route.sub === "stekker" ? "Meetstekker" : "Meten") : "Huis", recepten: deel ? "Huis" : receptNaam(route.sub), acties: "Knoppen" }[scherm];
  // Terug = naar waar je vandaan kwam (binnen de app), anders naar Dag.
  const naar = (sc, sub) => () => (sessionStorage.getItem("thuis:intern") ? history.back() : go(sc, sub));
  const terug = scherm === "nu" || scherm === "acties" ? naar("nu") : scherm === "laden" && route.sub === "sessies" ? naar("laden", "opbrengst") : beurt ? naar("huis", "apparaten") : scherm === "recepten" && !deel ? naar("recepten") : null;
  // Schermen met grafieken: een blok per onderwerp, in de kleur van de energiesoort (grafiek.css).
  const kleur = scherm === "laden" ? " gl g-auto" : scherm === "inzicht" ? ` gl g-${{ gas: "gas", zon: "zon" }[route.sub] || "stroom"}` : "";
  const kolommen = ipad && !beurt && deel !== "boodschappen" && ["inzicht", "huis", "acties", "nu", "instellingen"].includes(scherm);
  return (
    <div className={`hz-app${soort}`}>
      <header className="hz-kopbalk">
        {terug && <button className="hz-terug" onClick={terug} aria-label="Terug">‹</button>}
        <h1>{naam}</h1>
        {knoppen}
      </header>
      <main className={`hz-main${kleur}`}>
        {scherm !== "recepten" && stil && <div className="banner err">{stil}</div>}
        {scherm !== "recepten" && fouten.map((e) => <div key={e} className="banner err">{e}</div>)}
        {scherm === "inzicht" && (
          <div className="seg hz-seg" role="group" aria-label="Onderdeel" style={{ gridTemplateColumns: "repeat(5,auto)" }}>
            {INZICHT.map(([k, l]) => <button key={k} aria-pressed={k === route.sub} onClick={() => go("inzicht", k)}>{l}</button>)}
          </div>
        )}
        {deel && <Delen d={d} van={scherm === "laden" ? "laden" : "huis"} deel={deel} go={go} />}
        {scherm === "inzicht" && route.sub === "zon" && zonFout && <div className="banner err">{zonFout}</div>}
        {scherm === "inzicht" && route.sub === "zon" && <Vergelijk s={solar(d)} dark={dark} />}
        <div className={kolommen ? "stack cols" : "stack"}>
          {scherm === "nu" && (route.sub === "agenda" ? <><Taken d={d} go={go} /><Agenda d={d} now={now} /></> : <AllesVanNu d={d} ctx={ctx} go={go} />)}
          {scherm === "acties" && <Indelen key={route.sub} d={d} ctx={ctx} go={go} scherm={route.sub.split("-")[1]} />}
          {scherm === "lampen" && <Licht d={d} dark={dark} ipad={ipad || dwars} go={go} ctx={ctx} beheer={route.sub === "scenes"} />}
          {scherm === "laden" && (route.sub === "sessies" ? <Sessies d={d} go={go} /> : deel === "week" ? <Week d={d} go={go} ipad={ipad} /> : deel === "opbrengst" ? <LaadOpbrengst d={d} go={go} ipad={ipad} /> : <><KnopRij d={d} ctx={ctx} go={go} scherm="auto" /><Accu d={d} ctx={ctx} dark={dark} /><Laden d={d} ctx={ctx} /><Bereik d={d} ctx={ctx} /></>)}
          {scherm === "inzicht" && <Inzicht d={d} sub={route.sub} go={go} />}
          {beurt && (route.sub === "stekker" ? <Stekker d={d} now={now} /> : <Beurten d={d} />)}
          {deel === "knoppen" && <KnopRij d={d} ctx={ctx} go={go} scherm="huis" alles />}
          {scherm === "recepten" && <Recepten d={d} go={go} sub={route.sub} />}
          {deel === "boodschappen" && <Boodschappen d={d} go={go} />}
          {scherm === "huis" && deel && deel !== "boodschappen" && <Huis key={route.sub} d={d} ctx={ctx} auth={auth} go={go} sub={route.sub} deel={deel} />}
          {scherm === "instellingen" && <Instellingen d={d} go={go} ctx={ctx} sub={route.sub} auth={auth} />}
        </div>
      </main>
      {tabs}
      {d.toast && <div className="toast">{d.toast}</div>}
    </div>
  );
}
