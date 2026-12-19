// Afvalkalender gemeente Lingewaard (afvalwijzer.lingewaard.nl, open REST-API zonder sleutel,
// zelfde bron als de HA-integratie Afvalbeheer). Adres = thuisadres uit settings:route
// (postcode + huisnummer worden eruit gehaald; het adres zelf gaat nooit naar de app).
import { getJson, setJson, nlDate, addDays, HttpError } from './enphase.js';
import { getRoute } from './route.js';
import { notify } from './notify.js';

const BASE = 'https://afvalwijzer.lingewaard.nl/rest/adressen';
const CACHE = 'afval:v1';
const MAX_AGE = 12 * 3600000;

// Soorten die aan de weg gaan. Kleur = kleur van de bak/zak, voor de app en widgets.
export const SOORTEN = {
  3: { key: 'rest', label: 'Restafval', kort: 'Rest', bak: 'grijze container', color: '#8C96A8' },
  9: { key: 'gft', label: 'GFT', kort: 'GFT', bak: 'groene container', color: '#3DB46D' },
  4: { key: 'pmd', label: 'PMD', kort: 'PMD', bak: 'pmd-zakken', color: '#FF8A1F' },
  2: { key: 'papier', label: 'Oud papier', kort: 'Papier', bak: 'papier in dozen of gebundeld', color: '#4C8DFF' },
  5: { key: 'kerstboom', label: 'Kerstboom', kort: 'Kerstboom', bak: 'kerstboom zonder versiering', color: '#2E9E5B' },
};

// "Dorpsstraat 12a, 6681 AB Bemmel" → { postcode: '6681AB', nr: 12, toev: 'a' }.
// Zonder postcode (bijv. "Dorpsstraat 12a, Bemmel" uit Google): postcode = null.
export function parseAddress(s) {
  const pc = String(s || '').toUpperCase().match(/\b(\d{4})\s?([A-Z]{2})\b/);
  const nr = String(s || '').match(/\b[A-Za-z][A-Za-z.'\- ]*\s(\d{1,5})\s?([A-Za-z]{1,2}\b|-\s?\d{1,3})?/);
  if (!nr) return null;
  return { postcode: pc ? pc[1] + pc[2] : null, nr: Number(nr[1]), toev: (nr[2] || '').replace(/[-\s]/g, '').toLowerCase() };
}

// Postcode opzoeken bij het Kadaster (PDOK Locatieserver, open, geen sleutel).
export async function lookupPostcode(home, addr, fetchImpl = fetch) {
  const q = String(home).replace(/,?\s*(Nederland|Netherlands)\s*$/i, '');
  const url = `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${encodeURIComponent(q)}&fq=type:adres&rows=5&fl=postcode,huisnummer,huisletter,huisnummertoevoeging`;
  const r = await fetchImpl(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new HttpError(502, `Adres opzoeken (PDOK): ${r.status}`);
  const docs = (await r.json())?.response?.docs || [];
  const hit = docs.find((x) => x.huisnummer === addr.nr) || docs[0];
  if (!hit?.postcode) throw new HttpError(404, 'Postcode van je thuisadres niet gevonden');
  return hit.postcode;
}

async function get(url, fetchImpl) {
  const r = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new HttpError(502, `Afvalwijzer Lingewaard: ${r.status}`);
  return r.json();
}

// Ophaaldagen vanaf vandaag, gesorteerd: [{ date, id, key, label, kort, bak, color }]
export async function fetchAfval(addr, fetchImpl = fetch, today = nlDate()) {
  const list = await get(`${BASE}/${addr.postcode}-${addr.nr}`, fetchImpl);
  if (!Array.isArray(list) || !list.length) throw new HttpError(404, 'Adres niet gevonden bij de afvalwijzer van Lingewaard');
  const hit = list.find((a) => addr.toev && [String(a.huisletter || '').toLowerCase(), String(a.huisnummerToevoeging || '').toLowerCase()].includes(addr.toev))
    || list.find((a) => !a.huisletter && !a.huisnummerToevoeging) || list[0];
  const bag = hit.bagId;
  const year = Number(today.slice(0, 4));
  const [stromen, ...kal] = await Promise.all([
    get(`${BASE}/${bag}/afvalstromen`, fetchImpl),
    get(`${BASE}/${bag}/kalender/${year}`, fetchImpl).catch(() => []),
    get(`${BASE}/${bag}/kalender/${year + 1}`, fetchImpl).catch(() => []),
  ]);
  const pairs = [
    ...(Array.isArray(stromen) ? stromen : []).map((s) => [s.id, s.ophaaldatum]),
    ...kal.flat().filter((x) => x && typeof x === 'object').map((x) => [x.afvalstroom_id, x.ophaaldatum]),
  ];
  const seen = new Set();
  const out = [];
  for (const [id, date] of pairs) {
    if (!SOORTEN[id] || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date < today) continue;
    const k = `${date}:${id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ date, id, ...SOORTEN[id] });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

// Uit de cache (12 uur), anders vers ophalen. Zonder thuisadres: { none: reason }.
export async function getAfval({ force = false, fetchImpl = fetch } = {}) {
  const route = await getRoute().catch(() => ({}));
  const addr = parseAddress(route.home);
  if (!addr) return { none: true, reason: route.home ? 'Geen huisnummer gevonden in je thuisadres' : 'Vul je thuisadres in bij Instellingen' };
  if (!addr.postcode) {
    const pcKey = `afval:pc:${route.home}`.slice(0, 200);
    addr.postcode = (await getJson(pcKey).catch(() => null)) || (await lookupPostcode(route.home, addr, fetchImpl));
    await setJson(pcKey, addr.postcode).catch(() => {});
  }
  const sig = `${addr.postcode}-${addr.nr}${addr.toev}`;
  const today = nlDate();
  const c = await getJson(CACHE).catch(() => null);
  if (!force && c && c.sig === sig && Date.now() - c.at < MAX_AGE) return { at: c.at, items: c.items.filter((x) => x.date >= today) };
  try {
    const items = await fetchAfval(addr, fetchImpl, today);
    await setJson(CACHE, { sig, at: Date.now(), items });
    return { at: Date.now(), items };
  } catch (err) {
    if (c && c.sig === sig) return { at: c.at, stale: true, items: c.items.filter((x) => x.date >= today) };
    throw err;
  }
}

const DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

// Samenvatting voor app en widgets: volgende ophaaldag (alle soorten op die dag) + de rest.
export function summarize(all, today = nlDate()) {
  const items = (all || []).filter((x) => x.date >= today);
  const next = items[0];
  if (!next) return { next: null, upcoming: [] };
  const days = daysBetween(today, next.date);
  const same = items.filter((x) => x.date === next.date);
  const when = days === 0 ? 'vandaag' : days === 1 ? 'morgen' : days < 7 ? DAG[new Date(`${next.date}T12:00:00Z`).getUTCDay()] : `over ${days} dagen`;
  const upcoming = [];
  for (const x of items) {
    if (upcoming.find((u) => u.key === x.key)) continue;
    upcoming.push({ ...x, days: daysBetween(today, x.date) });
  }
  return {
    next: { date: next.date, days, when, soorten: same.map(({ key, label, kort, bak, color }) => ({ key, label, kort, bak, color })), text: same.map((x) => x.label).join(' + ') },
    upcoming: upcoming.slice(0, 5),
  };
}

// Avondherinnering (cron rond 19:00 NL): staat er morgen iets op de kalender, dan één ntfy-melding.
export async function remindTomorrow(now = Date.now()) {
  const a = await getAfval({ force: true });
  if (a.none) return { sent: false, reason: a.reason };
  const tomorrow = addDays(nlDate(now), 1);
  const morgen = a.items.filter((x) => x.date === tomorrow);
  if (!morgen.length) return { sent: false, reason: 'morgen niets' };
  const title = `Morgen ${morgen.map((x) => x.label).join(' + ')}`;
  const body = `Zet vanavond ${morgen.map((x) => x.bak).join(' en ')} aan de straat (voor 7:30 opgehaald).`;
  const n = await notify(title, body, { priority: 'default', tags: 'wastebasket', click: 'https://zonnepanelen-liard.vercel.app/thuis/' });
  return { ...n, title };
}
