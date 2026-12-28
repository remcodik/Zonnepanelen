// Hoeveel kilometer de auto morgen moet kunnen rijden, voor de regel "Spots rood: auto moet nog laden".
// Home Assistant kent de werkweek niet. Daarom zet de app dit in een tekstveld (helper) in HA:
//   "2026-12-28 190"  = op die dag 190 km nodig (heen en terug plus reserve)
//   "2026-12-28 0"    = geen rit (vrij, feestdag, thuiswerken, vakantie)
// De datum staat erbij, zodat een oude waarde nooit een signaal geeft.
// Vinkt Remco een regel voor vandaag af, dan komen die datum en de regels erachter:
//   "2026-12-29 0 2026-12-28 laden vol"
// Bij "laden" worden de km ook 0, zodat een oudere tekst van de rode regel het eveneens snapt.
import { getJson, nlDate, addDays } from './enphase.js';
import { WEEK_DEFAULT, isWorkday, isHomeDay, destFor } from './week.js';
import { getRoute, travelFor } from './route.js';
import { nlTs } from './nltime.js';
import { haConfigured, haFetch } from './ha.js';
import { HELPERS } from './thuis-config.js';

export const OVER_KEY = 'thuis:regels:over'; // { date, ids } = vandaag afgevinkte regels
export const RESERVE_KM = 50; // kou, omrijden en file
const ENKEL_KM = 70; // zelfde terugval als horizon/model.js, als Google de afstand niet geeft

export async function kmMorgen(stored, now = Date.now()) {
  const date = addDays(nlDate(now), 1);
  const week = { ...WEEK_DEFAULT, ...(stored?.week || {}) };
  if (!stored || !isWorkday(week, date) || isHomeDay(week, date)) return { date, km: 0 };
  const dest = destFor(week, date);
  let rit = null;
  if (dest && process.env.GOOGLE_MAPS_API_KEY) {
    try {
      const route = await getRoute();
      if (route.home) rit = await travelFor(route, date, week.arrive, nlTs(date, week.arrive), dest.id);
    } catch { rit = null; }
  }
  return { date, km: Math.round((rit?.km || ENKEL_KM) * 2) + RESERVE_KM };
}

// Vangnet als de avondcron miste of het tekstveld net gemaakt is: zodra iemand de app opent en er
// staat niet de datum van morgen, alsnog sturen. Hooguit eens per 10 minuten per server.
let laatste = 0;
export async function vulAutoMorgen(states, now = Date.now()) {
  const s = states[HELPERS.autoMorgen];
  if (!s || String(s.state).startsWith(addDays(nlDate(now), 1)) || now - laatste < 600000) return;
  laatste = now;
  await stuurAutoMorgen();
}

// Gooit nooit: de werkweek opslaan of de avondcron mag hier niet op stuklopen.
export async function stuurAutoMorgen(stored, { pogingen = 1 } = {}) {
  if (!haConfigured()) return { sent: false, reason: 'geen Home Assistant' };
  let fout;
  for (let i = 0; i < pogingen; i++) {
    try {
      const over = await getJson(OVER_KEY);
      const ids = over?.date === nlDate() ? over.ids : [];
      const { date, km } = await kmMorgen(stored ?? (await getJson('thuis:werkweek')));
      const value = [date, ids.includes('laden') ? 0 : km, ...(ids.length ? [over.date, ...ids] : [])].join(' ');
      await haFetch('/api/services/input_text/set_value', { method: 'POST', body: JSON.stringify({ entity_id: HELPERS.autoMorgen, value }) });
      return { sent: true, date, km, value };
    } catch (e) {
      // 400 = het tekstveld bestaat (nog) niet: opnieuw proberen helpt dan niet.
      if (e.haStatus === 400) return { sent: false, reason: 'tekstveld ontbreekt in Home Assistant' };
      fout = e.message;
    }
  }
  console.error(`[automorgen] ${fout}`);
  return { sent: false, error: fout };
}
