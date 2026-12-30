// Regel op Dag, onder de horizon, met wat er nu aanstaat. Is er iets groots aan dat de app niet kent, dan vraagt hij wat het is:
// een tik noteert het als beurt, zodat de app meteen leert wat het kost. Bij een genoteerd apparaat opent een tik
// de eindtijd, om die aan te passen.
import { useEffect, useRef, useState } from "react";
import { Icon, P } from "../icons.jsx";
import { addDays, nf, nlDate, time } from "../format.js";
import { nlTs } from "../../../api/_lib/nltime.js";
import { MAX_DUUR } from "../../../api/_lib/beurten.js";
import { APPARATEN, bewaar, duurVan, gezien, klaarNu, kortst, lopend, stapVan, useBeurten, verwijder } from "../beurten.js";
import { nuAan, watt, GROOT } from "../aan.js";
import { useStekker } from "../stekker.js";
import { WEEK } from "../../../api/_lib/stekker.js";

const NEGEER = "thuis:onbekend"; // "weet ik niet": pas weer vragen als het daarna opnieuw begint
const MIN = 60000;

// Eindtijd van een lopende beurt: met − en + of rechtstreeks een tijd.
function Eind({ b, say, sluit, klaar, go }) {
  const [eind, setEind] = useState(b.eind);
  const [bezig, setBezig] = useState(false);
  const a = APPARATEN[b.app], stap = stapVan(b.app) * MIN, vroegst = b.start + kortst(b.app) * MIN, laatst = b.start + MAX_DUUR * MIN;
  const zet = (t) => setEind(Math.min(laatst, Math.max(vroegst, t)));
  const kies = (v) => {
    if (!v) return;
    const dag = nlDate(b.start), t = nlTs(dag, v);
    zet(t > b.start ? t : nlTs(addDays(dag, 1), v)); // na middernacht
  };
  const doe = (p, tekst, na = sluit) => { setBezig(true); p.then(() => { say(tekst); na(); }).catch((e) => { say(e.message); setBezig(false); }); };
  const min = Math.round((eind - b.start) / MIN);
  return (
    <div className="hz-aan-kies" role="dialog" aria-label={`${a.naam}: eindtijd`}>
      <b>{a.naam} sinds {time(b.start)}</b>
      <div className="eind">
        <button aria-label="Eerder klaar" disabled={eind <= vroegst} onClick={() => zet(eind - stap)}>−</button>
        <label>Klaar om<input type="time" value={time(eind)} onChange={(e) => kies(e.target.value)} /><small>{min >= 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} uur` : `${min} min`}</small></label>
        <button aria-label="Later klaar" disabled={eind >= laatst} onClick={() => zet(eind + stap)}>+</button>
      </div>
      <div>
        <button className="vol" disabled={bezig || eind === b.eind} onClick={() => doe(bewaar({ ...b, eind }), `${a.naam} tot ${time(eind)}`)}>Bewaar</button>
        <button disabled={bezig} onClick={() => doe(klaarNu(b), `${a.naam} is klaar`, klaar)}>Is nu klaar</button>
        <button disabled={bezig} onClick={() => doe(verwijder(b.id), `${a.naam} weggehaald`)}>Klopt niet, weg</button>
        <button onClick={() => go("huis", "beurten")}>Metingen ›</button>
      </div>
    </div>
  );
}

// Wat er bij de meetstekker staat: het vermogen van nu, anders het verbruik per dag, en hoe ver de week is.
const stekkerTekst = (st) => [st.demo && "voorbeeld", st.w != null ? watt(st.w) : st.app?.perDag != null && `${nf(st.app.perDag, 1)} kWh per dag`, st.weekVol ? "klaar, volgende" : `dag ${st.dag} van ${WEEK}`].filter(Boolean).join(", ");

export default function NuAan({ d, log, now, go }) {
  const { beurten } = useBeurten();
  const st = useStekker(d, now);
  const [open, setOpen] = useState(null); // "vraag" of het apparaat waarvan de eindtijd openstaat
  const [weg, setWeg] = useState(() => Number(sessionStorage.getItem(NEGEER)) || 0);
  const el = useRef();
  useEffect(() => {
    if (!open) return;
    const buiten = (e) => !el.current?.contains(e.target) && setOpen(null);
    const esc = (e) => e.key === "Escape" && setOpen(null);
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", buiten); document.removeEventListener("keydown", esc); };
  }, [open]);

  // Laadt de auto, dan staat dat al in de stroomtekening eronder.
  const lijst = nuAan(d, log, beurten, now).filter((x) => !(x.id === "auto" && x.tekst) && (!x.vraag || (x.vraag.sinds > weg && !(st.w > GROOT * 0.6)))); // trekt het apparaat in de meetstekker zoveel, dan is dat het antwoord
  const vraag = lijst.find((x) => x.vraag)?.vraag;
  if (!lijst.length && !st.nu) return null;
  const gevraagd = () => { sessionStorage.setItem(NEGEER, String(now)); setWeg(now); setOpen(null); };
  const kies = (app) => {
    // De vraag komt pas na minstens 5 minuten: een magnetron draait dan langer dan zijn standaardtijd, en is zo klaar.
    const start = vraag.sinds, vast = app === "magnetron";
    bewaar({ app, start, eind: Math.max(start + duurVan(app) * MIN, Date.now() + (vast ? 1 : 10) * MIN) })
      .then(() => { gevraagd(); d.say(`${APPARATEN[app].naam} genoteerd vanaf ${time(start)}`); if (!vast) setOpen(app); }).catch((e) => d.say(e.message));
  };
  const beurt = open && open !== "vraag" ? lopend(open) : null;
  const tik = (x) => {
    if (x.klaar) return gezien(x.klaar).catch((e) => d.say(e.message));
    const doel = x.vraag ? "vraag" : x.beurt?.app;
    if (doel) setOpen(open === doel ? null : doel);
    else go(...x.naar);
  };
  return (
    <div className="hz-aan" ref={el}>
      <div className="hz-aan-rij" role="group" aria-label="Nu aan en in de meetstekker">
        {lijst.map((x) => (
          <button key={x.id} aria-expanded={x.vraag ? open === "vraag" : x.beurt ? open === x.beurt.app : undefined} className={x.vraag ? "vraag" : x.klaar ? "klaar" : ""} style={x.let ? { boxShadow: `inset 0 0 0 1.5px ${x.kleur}` } : undefined} aria-label={x.klaar ? `${x.naam} om ${x.tekst}, tik om weg te halen` : undefined} onClick={() => tik(x)}>
            <Icon d={x.icon} size={16} style={{ color: x.kleur }} /><b>{x.naam}</b>{x.tekst && <span>{x.tekst}</span>}{x.klaar && <i aria-hidden="true">✕</i>}
          </button>
        ))}
        {st.nu && <button className={st.weekVol ? "klaar" : ""} aria-label={`Meetstekker: ${st.nu.naam}, ${stekkerTekst(st)}`} onClick={() => go("huis", "stekker")}><Icon d={P.stekker} size={16} style={{ color: "#5FE0A0" }} /><b>{st.nu.naam}</b><span>{stekkerTekst(st)}</span></button>}
      </div>
      {beurt && <Eind key={beurt.id} b={beurt} say={d.say} go={go} sluit={() => setOpen(null)} klaar={gevraagd} />}
      {open === "vraag" && vraag && (
        <div className="hz-aan-kies" role="dialog" aria-label="Wat staat er aan?">
          <b>Wat staat er aan sinds {time(vraag.sinds)}?</b>
          <div>
            {Object.keys(APPARATEN).map((app) => <button key={app} onClick={() => kies(app)}><Icon d={P[app]} size={18} style={{ color: APPARATEN[app].kleur }} />{APPARATEN[app].naam}</button>)}
            <button onClick={gevraagd}>Iets anders</button>
          </div>
        </div>
      )}
    </div>
  );
}
