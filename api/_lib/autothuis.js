// Staat de auto thuis? Home Assistant kijkt naar de zone Thuis; staat die verkeerd, dan is de auto
// altijd "not_home". Daarom leert de app de plek zelf: waar hij stond terwijl hij minstens een half
// uur aan de eigen meter laadde. De coördinaten blijven op de server (Redis), de app krijgt alleen "home".
import { getJson, setJson } from './enphase.js';
import { haFetch, haStatistics } from './ha.js';
import { DEVICES, POWER } from './thuis-config.js';
import { getMap, toActual } from './entitymap.js';

const KEY = 'thuis:autothuis';
const STAP = 5 * 60000;
const TERUG_MS = 3 * 86400000; // zo ver terugkijken naar een laadbeurt
const OPNIEUW_MS = 6 * 3600000; // niets gevonden: pas na 6 uur weer proberen
const WACHT_MS = 8000;
const STRAAL_M = 150;
const K = DEVICES.skoda;

export function afstandM(a, b) {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}
const plekVan = (s) => {
  const { latitude: lat, longitude: lon } = s?.attributes || {};
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
};

// Midden van de laatste laadbeurt (≥ 30 min) die de eigen meter helemaal zag. Streng: een kookbeurt
// thuis terwijl de auto elders laadt mag nooit tellen.
export function laadMoment(zon = [], net = [], laad = []) {
  const m = (rows) => new Map(rows.map((r) => [r.start, r.mean]));
  const z = m(zon), n = m(net);
  let reeks = [], beste = null;
  const sluit = () => { if (reeks.length >= 6) beste = reeks[reeks.length >> 1]; reeks = []; };
  for (const r of [...laad].sort((a, b) => a.start - b.start)) {
    if (reeks.length && r.start - reeks.at(-1) !== STAP) sluit();
    const ok = r.mean >= 3500 && n.get(r.start) != null && Math.max(0, z.get(r.start) ?? 0) + n.get(r.start) >= r.mean * 0.95;
    if (ok) reeks.push(r.start);
    else sluit();
  }
  sluit();
  return beste;
}

async function leer(now) {
  const st = await haStatistics([POWER.zon, POWER.net, K.power], now - TERUG_MS, now, { period: '5minute', type: 'mean', units: { power: 'W' } });
  const t = laadMoment(st[POWER.zon], st[POWER.net], st[K.power]);
  if (t == null) return null;
  const id = toActual(await getMap(), K.position);
  const q = new URLSearchParams({ filter_entity_id: id, end_time: new Date(t + 60000).toISOString() });
  const h = await haFetch(`/api/history/period/${encodeURIComponent(new Date(t).toISOString())}?${q}`);
  return plekVan(h?.[0]?.[0]);
}

// Geeft de states terug, met "home" voor de auto als hij op de geleerde plek staat.
export async function metAutoThuis(states, tracker, now = Date.now()) {
  const s = states[K.position], plek = plekVan(tracker);
  if (!s || s.state === 'home' || !plek) return states;
  try {
    let thuis = await getJson(KEY);
    if (thuis?.lat == null) {
      if (now - (thuis?.geprobeerd || 0) < OPNIEUW_MS) return states;
      await setJson(KEY, { geprobeerd: now });
      let timer;
      thuis = await Promise.race([leer(now), new Promise((r) => { timer = setTimeout(r, WACHT_MS, null); })]).finally(() => clearTimeout(timer));
      if (!thuis) return states;
      await setJson(KEY, { ...thuis, at: now });
    }
    return afstandM(thuis, plek) <= STRAAL_M ? { ...states, [K.position]: { ...s, state: 'home' } } : states;
  } catch {
    return states; // geen geleerde plek: gewoon wat Home Assistant zegt
  }
}
