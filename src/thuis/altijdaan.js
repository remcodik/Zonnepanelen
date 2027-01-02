// Wat dag en nacht aan staat zonder eigen meting, in W. Zo blijft er bij "Nu in huis" minder over als Overig.
// Opgezocht op 2 jan 2027, niet gemeten: de meetstekker gaat altijd voor. Bronnen:
//   ventilatie  oude box laagste stand: 20 W (weltechniek.nl) tot 25-45 W (dehuisgids.nl)
//   modem       modem met glasvezelkastje samen 12 W (community.kpn.com), Hue Bridge 1, P1-meter < 1, zonnepanelen-kastje 3-5
//   Quooker     10 W om het water heet te houden (bemmelenkroon.nl)
//   hoek        tv-kastje 1-4, mini-computer 2-4, tv, laptop en schermen op stand-by: samen 6-12
//   laadpaal    4 tot 9 W in rust, de fabrikant noemt beide
//   keuken      hooguit 0,5 W per apparaat op stand-by, 1 W met schermpje (Europese regel sinds 2013)
//   ketel       zie ketel.js
// Kan iets op de meetstekker, dan is `naam` dezelfde als in LIJST. `ook` = andere namen waaronder (een deel van) hetzelfde gemeten wordt.
import { sleutel } from "../../api/_lib/stekker.js";
import { KETEL_BRANDT, KETEL_RUST } from "./ketel.js";

const VAST = [
  { id: "ventilatie", naam: "Ventilatie", w: 30 },
  { id: "modem", naam: "Modem, wifi en kastjes", w: 18 },
  { id: "quooker", naam: "Quooker", w: 10 },
  { id: "hoek", naam: "Tv, laptop, schermen en Pi", w: 10, ook: ["Laptop en 2 schermen", "Tv-hoek"] },
  { id: "laadpaal", naam: "Laadpaal in rust", w: 6 },
  { id: "keuken", naam: "Keuken, stand-by", w: 5 },
  { id: "ketel", naam: "Cv-ketel in rust", w: KETEL_RUST, ook: ["Cv-ketel"] },
];
// Een slimme lamp die uit is luistert nog: 0,32 tot 0,37 W gemeten (blog.didierstevens.com).
export const LAMP_UIT = 0.35;

// over = wat er na alle bekende regels van de meter overblijft: de schattingen komen daar samen nooit boven.
// Brandt de ketel, dan heeft die zijn eigen regel (`brandt`), maar hij deelt wel mee in wat de meter overlaat.
// staatEr = namen die al een eigen regel hebben, gemeten = eerdere metingen met een gemiddelde per dag.
export function altijdAan({ over, staatEr, gemeten, laadt, brandt }) {
  const al = new Set(staatEr.map(sleutel));
  const l = VAST.filter((x) => !(x.id === "laadpaal" && laadt) && ![x.naam, ...(x.ook || [])].some((n) => al.has(sleutel(n)))).map((x) => {
    const m = gemeten.find((a) => a.genoeg && a.perDag > 0 && sleutel(a.naam) === sleutel(x.naam));
    return m ? { ...x, w: (m.perDag * 1000) / 24, meting: true } : x.id === "ketel" && brandt ? { ...x, naam: "Cv-ketel", w: KETEL_BRANDT, brandt } : x;
  });
  const som = l.reduce((n, x) => n + x.w, 0), past = som > 0 ? Math.min(1, Math.max(0, over) / som) : 0;
  return { som, minder: past < 0.995, delen: l.map((x) => ({ ...x, nu: x.w * past })).sort((a, b) => b.w - a.w) };
}
