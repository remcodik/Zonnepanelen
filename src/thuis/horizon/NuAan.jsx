// Regel op Dag met wat er nu aanstaat. Is er iets groots aan dat de app niet kent, dan vraagt hij wat het is:
// een tik noteert het als beurt, zodat de app meteen leert wat het kost.
import { useEffect, useRef, useState } from "react";
import { Icon, P } from "../icons.jsx";
import { time } from "../format.js";
import { APPARATEN, bewaar, duurVan, useBeurten } from "../beurten.js";
import { nuAan } from "../aan.js";

const NEGEER = "thuis:onbekend"; // "weet ik niet": pas weer vragen als het daarna opnieuw begint
const UUR = 3600000;

export default function NuAan({ d, log, now, go }) {
  const { beurten } = useBeurten();
  const [open, setOpen] = useState(false);
  const [weg, setWeg] = useState(() => Number(sessionStorage.getItem(NEGEER)) || 0);
  const el = useRef();
  useEffect(() => {
    if (!open) return;
    const buiten = (e) => !el.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", buiten); document.removeEventListener("keydown", esc); };
  }, [open]);

  const lijst = nuAan(d, log, beurten, now).filter((x) => !x.vraag || x.vraag.sinds > weg);
  const vraag = lijst.find((x) => x.vraag)?.vraag;
  if (!lijst.length) return null;
  const sluit = () => { const t = now; sessionStorage.setItem(NEGEER, String(t)); setWeg(t); setOpen(false); };
  const kies = (app) => {
    setOpen(false);
    bewaar({ app, start: vraag.sinds, eind: Math.max(vraag.sinds + duurVan(app) * 60000, Date.now() + UUR / 6) })
      .then(() => d.say(`${APPARATEN[app].naam} genoteerd vanaf ${time(vraag.sinds)}`)).catch((e) => d.say(e.message));
  };
  return (
    <div className="hz-aan" ref={el}>
      <div className="hz-aan-rij" role="group" aria-label="Nu aan">
        {lijst.map((x) => (
          <button key={x.id} aria-expanded={x.vraag ? open : undefined} className={x.vraag ? "vraag" : ""} onClick={() => (x.vraag ? setOpen(!open) : go(...x.naar))}>
            <Icon d={x.icon} size={16} style={{ color: x.kleur }} /><b>{x.naam}</b>{x.tekst && <span>{x.tekst}</span>}
          </button>
        ))}
      </div>
      {open && vraag && (
        <div className="hz-aan-kies" role="dialog" aria-label="Wat staat er aan?">
          <b>Wat staat er aan sinds {time(vraag.sinds)}?</b>
          <div>
            {Object.keys(APPARATEN).map((app) => <button key={app} onClick={() => kies(app)}><Icon d={P[app]} size={18} style={{ color: APPARATEN[app].kleur }} />{APPARATEN[app].naam}</button>)}
            <button onClick={sluit}>Iets anders</button>
          </div>
        </div>
      )}
    </div>
  );
}
