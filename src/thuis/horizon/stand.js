// Het bolletje op Dag: { k: "aan" | "fout" | "", kort, lang }. Rood alleen als de cijfers op Dag zelf niet live zijn;
// auto-accu, prijzen, verwachting en agenda staan bij Instellingen > Bronnen en status.
import { time } from "../format.js";

const HAPER_MS = 2 * 60000; // een losse hapering geeft nog geen rood
const METER_MS = 5 * 60000; // de P1-meter meldt normaal elke paar seconden

const rood = (kort, lang) => ({ k: "fout", kort, lang });

export function liveStand(d, now) {
  const { ha } = d, q = d.energy.q;
  // Een onbereikbare Pi geeft pas na ~25 s een fout. Tot dan staan er voorbeelden, dus dat meteen zeggen.
  if (ha.mode === "laden") return { k: "", kort: "voorbeeld, Pi zoeken", lang: "nog aan het verbinden met de Pi, je ziet voorbeelddata" };
  if (ha.mode === "fout") {
    if (ha.net) return rood("geen internet", "geen internet, je ziet voorbeelddata");
    // Net opgestart of koppelingen uitgevallen: dat verschil is van buiten niet te zien, vandaar het vraagteken.
    if (ha.leeg) return rood("Pi start op?", "Home Assistant geeft bijna niets door, je ziet voorbeelddata");
    return rood("Pi niet bereikbaar", "de Pi is niet bereikbaar, je ziet voorbeelddata");
  }
  if (!d.live) return rood("voorbeeld", "huis en net zijn een voorbeeld");
  if (ha.hapert && now - ha.fetched_at > HAPER_MS) return rood(ha.hapert.net ? "geen internet" : "Pi niet bereikbaar", `geen verbinding, cijfers van ${time(ha.fetched_at)}`);
  if (q.net.q === "ontbreekt") return rood("stroommeter weg", "de stroommeter geeft niets door");
  if (q.net.at && now - q.net.at > METER_MS) return rood("stroommeter oud", `stroommeter laatst gezien om ${time(q.net.at)}`);
  if (q.zon.q === "ontbreekt") return rood("zon ontbreekt", "er komt geen zonmeting binnen");
  return { k: "aan", lang: "live gemeten" };
}
