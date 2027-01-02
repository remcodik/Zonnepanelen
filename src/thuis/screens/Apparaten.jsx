// Bediening per apparaat: per apparaat één regel met de stand en de belangrijkste knop meteen in beeld.
// Tik op de regel en de rest klapt uit. Een nieuwe actie in Acties.jsx komt vanzelf bij het goede
// apparaat, want de groep hangt aan het begin van de id (tv-…, roomba-…, beurt-…).
import { useEffect, useRef, useState } from "react";
import { Icon, P } from "../icons.jsx";
import { laadStatus } from "../laadstatus.js";
import { nf, nlDate, time } from "../format.js";
import { APPARATEN } from "../beurten.js";
import { roombaStand, roombaWeek } from "../roomba.js";
import { KETEL_BRANDT, KETEL_RUST } from "../ketel.js";
import Vaatwasser, { vaatStand } from "./Vaatwasser.jsx";
import { useBeurtTekst } from "./Beurten.jsx";
import Tegel from "./Tegel.jsx";

// Kamers uit de iRobot-kaart (i5+). Echte kamer-id's halen we op de Pi op; tot dan voorbeeld.
const KAMERS = ["Woonkamer", "Keuken", "Eethoek", "Hal en gang"];

// "Staat stil sinds 14:05"; van een eerdere dag alleen de stand.
const roombaTekst = (d) => {
  const x = d.verbruikers?.find((v) => v.kind === "stofzuiger"), s = roombaStand(x);
  if (!s) return "Onbekend";
  const t = s.let && x.sinds ? Date.parse(x.sinds) : null;
  return `${s.tekst[0].toUpperCase()}${s.tekst.slice(1)}${t && nlDate(t) === nlDate() ? ` sinds ${time(t)}` : ""}`;
};

function Rij({ id, icon, kleur, naam, status, snel, open: open0, children }) {
  const [open, setOpen] = useState(Boolean(open0));
  const el = useRef();
  // Een link als #huis/vaat (of het oude #acties/vaat) opent de regel en springt erheen.
  useEffect(() => {
    if (!open0) return;
    setOpen(true);
    const t = setTimeout(() => el.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => clearTimeout(t);
  }, [open0]);
  const tekst = <><b>{naam}{children && <i aria-hidden="true">{open ? "▴" : "▾"}</i>}</b><small>{status}</small></>;
  return (
    <div className={`ap${open ? " open" : ""}`} id={`ak-${id}`} ref={el} style={{ "--ac": kleur }}>
      <div className="ap-regel">
        {children ? <button className="ap-kop" aria-expanded={open} onClick={() => setOpen(!open)}><span className="ap-ic"><Icon d={icon} size={22} /></span><span>{tekst}</span></button>
          : <div className="ap-kop"><span className="ap-ic"><Icon d={icon} size={22} /></span><span>{tekst}</span></div>}
        {snel && <button className={`ap-snel${snel.on ? " on" : ""}`} aria-pressed={snel.on ? true : undefined} aria-label={snel.aria} onClick={snel.run}>{snel.k}</button>}
      </div>
      {open && children && <div className="ap-in">{children}</div>}
    </div>
  );
}

const Tegels = ({ list }) => list.length > 0 && <div className="act-grid">{list.map((a) => <Tegel key={a.id} a={a} />)}</div>;

// `all` = actions() uit Acties.jsx. `toon` beperkt de lijst tot een paar apparaten.
export default function Apparaten({ d, ctx, all, go, sub, toon }) {
  const beurt = useBeurtTekst(d, ["was", "droger", "oven", "magnetron", "kook"]);
  const [kop, setKop] = useState(null); // melding bij de kamers
  const bij = (f) => all.filter((a) => a.group !== "eigen" && f(a.id, a));
  const een = (id) => all.find((a) => a.id === id);
  const snel = (id, k) => { const a = een(id); return a && { k, on: a.on, run: a.run, aria: a.t }; };
  const car = d.car, tv = d.devices.tv === "on", tvW = d.verbruikers?.find((x) => x.kind === "tv")?.w, zuigt = d.devices.roomba === "cleaning";
  const rw = roombaWeek();
  const aan = d.lamps.reduce((n, l) => n + (l.off ? 0 : l.onCount || 0), 0);
  const vb = d.live ? "" : " · voorbeeld";

  const isTv = (id) => (id.startsWith("tv") || id === "film") && id !== "tv", isRoomba = (id) => id.startsWith("roomba-");
  const isAuto = (id, a) => a.group === "auto" && id !== "laden-nu", isMeet = (id) => id.startsWith("beurt-") && id !== "beurt-vaat";
  const kent = (id, a) => a.group === "licht" || a.group === "auto" || isTv(id) || isRoomba(id) || id.startsWith("beurt-") || ["tv", "roomba", "weg", "alles-uit"].includes(id);
  const over = bij((id, a) => !kent(id, a));

  const rijen = {
    weg: <Rij id="weg" icon={P.weg} kleur="var(--grid)" naam="Hele huis" status="Lampen en tv uit, Roomba start" snel={snel("weg", "Ik ga weg")} />,
    auto: (
      <Rij id="auto" icon={P.laden} kleur="var(--car)" naam="Auto" open={sub === "auto"} snel={snel("laden-nu", ctx.nuVol.aan ? "Stop laden" : "Nu vol")}
        status={car.soc == null ? "Geen gegevens" : `${nf(car.soc)}%, ${laadStatus(car, ctx.nuVol.start).kort}${!car.charging && car.cableOut ? ", kabel is los" : ""}${car.climate ? ", warmt op" : ""}${vb}`}>
        <Tegels list={bij(isAuto)} />
        <p className="note">Op zon en Goedkoopst veranderen alleen het laadadvies. De auto laadt daardoor niet anders.</p>
        <button className="act-link" onClick={() => go("laden")}>Laadplan en accu ›</button>
      </Rij>
    ),
    licht: (
      <Rij id="licht" icon={P.lampen} kleur="var(--sunf)" naam="Lampen" status={aan ? `${aan} aan` : d.stil && !d.stil.at ? "Onbekend" : "Alles uit"} open={sub === "licht"} snel={snel("alles-uit", "Alles uit")}>
        <Tegels list={bij((id, a) => a.group === "licht")} />
        <button className="act-link" onClick={() => go("lampen", "scenes")}>Scènes wijzigen ›</button>
      </Rij>
    ),
    tv: (
      <Rij id="tv" icon={P.tv} kleur="#9B7BFF" naam="Tv" status={`${[null, "unknown", "unavailable"].includes(d.devices.tv) ? "Geen verbinding, aan of uit onbekend" : tv ? `Staat aan${tvW ? `, ongeveer ${nf(tvW)} W` : ""}` : "Staat uit"}${vb}`} open={sub === "tv"} snel={snel("tv", tv ? "Zet uit" : "Zet aan")}>
        <Tegels list={bij(isTv)} />
      </Rij>
    ),
    roomba: (
      <Rij id="roomba" icon={P.roomba} kleur="var(--good)" naam="Roomba" open={sub === "roomba"} snel={snel("roomba", zuigt ? "Naar dock" : "Start")}
        status={`${roombaTekst(d)}, ${rw.n} van ${rw.max} deze week${vb}`}>
        <Tegels list={bij(isRoomba)} />
        <span className="ap-tk">Per kamer</span>
        <div className="ap-kamers">{KAMERS.map((k) => <button key={k} className="pill" onClick={() => setKop(k)}>{k}</button>)}</div>
        <p className="note">{kop ? `${kop} kan nog niet apart: de` : "Werkt nog niet: de"} kamers moeten eerst uit de kaart van de Roomba komen.</p>
      </Rij>
    ),
    vaat: (
      <Rij id="vaat" icon={P.vaat} kleur="var(--gas)" naam="Vaatwasser" status={vaatStand(d)} open={sub === "vaat"}>
        <Vaatwasser d={d} />
        <Tegels list={bij((id) => id === "beurt-vaat")} />
      </Rij>
    ),
    ketel: (
      <Rij id="ketel" icon={P.heat} kleur="var(--gas)" naam="Cv-ketel" open={sub === "ketel"}
        status={`${d.ketel == null ? "Niet te zien of hij brandt" : d.ketel ? `Brandt, ongeveer ${KETEL_BRANDT} W stroom` : `Brandt niet, ongeveer ${KETEL_RUST} W stroom`}${vb}`}>
        <p className="note">Of hij brandt leidt de app af uit de gasmeter, een paar minuten later. Het stroomverbruik is geschat uit de handleiding, tot je hem met de meetstekker meet.</p>
        <button className="act-link" onClick={() => go("inzicht", "gas")}>Gasverbruik ›</button>
        <button className="act-link" onClick={() => go("huis", "stekker")}>Meten met de meetstekker ›</button>
      </Rij>
    ),
    meten: (
      <Rij id="meten" icon={P.was} kleur={APPARATEN.was.kleur} naam="Wassen en koken" status={beurt || "Zie wat een beurt kost"} open={sub === "meten"}>
        <Tegels list={bij(isMeet)} />
        <button className="act-link" onClick={() => go("huis", "beurten")}>Alle metingen en kosten ›</button>
      </Rij>
    ),
  };
  const lijst = toon || Object.keys(rijen);
  return (
    <section className="ap-lijst" aria-label="Per apparaat">
      {lijst.map((k) => <div key={k}>{rijen[k]}</div>)}
      {!toon && over.length > 0 && <Tegels list={over} />}
    </section>
  );
}
