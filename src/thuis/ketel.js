// Brandt de cv-ketel? Er is geen koppeling met de ketel, wel een gasmeter. Koken gaat op inductie, dus gas = ketel.
// Een nieuwere slimme meter geeft elke 5 minuten een nieuwe gasstand door (helpdesk.homewizard.com, artikel 5953756).
// Is de stand net veranderd, dan brandde de ketel in de laatste minuten; hij loopt dus hooguit ongeveer 7 minuten achter.
// Geeft een oudere meter maar één keer per uur door, dan ziet de app het branden maar kort.
// Na een herstart van Home Assistant lijkt de stand één keer net veranderd.
import { POWER } from "../../api/_lib/thuis-config.js";

const VERS = 7 * 60000;
// Stroom van de ketel zelf (ventilator, elektronica, ingebouwde pomp): 2 W in rust, 127 W op vol vermogen (handleiding
// Nefit ProLine HRC). Meestal brandt hij zachter. Aanname, niet gemeten: 60% van het maximum.
export const KETEL_RUST = 2, KETEL_MAX = 127, KETEL_BRANDT = Math.round(KETEL_MAX * 0.6);

// true = brandt, false = brandt niet, null = niet te zien. De laatste stroommeting is de klok, zo maakt de tijd van je telefoon niet uit.
export function ketelBrandt(states) {
  const gas = states?.[POWER.gasMeter], nu = Date.parse(states?.[POWER.net]?.updated), sinds = Date.parse(gas?.changed);
  if (!gas || !Number.isFinite(Number.parseFloat(gas.state)) || !Number.isFinite(nu) || !Number.isFinite(sinds)) return null;
  return nu - sinds < VERS;
}
