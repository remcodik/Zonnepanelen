// Instellingen (woonplaats + tarieven met ingangsdatum) in Redis.
import { redis, HttpError } from './enphase.js';

const KEY = 'settings:v1';
const EMPTY = { place: null, tariffs: [] };

export async function getSettings() {
  const raw = await redis(['GET', KEY]);
  return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
}

// min = -1 voor teruglevering: na de saldering (2027) kan terugleveren geld kosten.
const num = (v, min = 0, max = 5) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, `Ongeldig bedrag: ${v}`);
  return Math.round(n * 100000) / 100000;
};

export function cleanTariffs(list) {
  if (!Array.isArray(list)) throw new HttpError(400, 'tariffs moet een lijst zijn');
  const out = list.map((t) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.from || '')) throw new HttpError(400, 'Elke regel heeft een geldige "geldig vanaf"-datum nodig');
    return {
      from: t.from, stroom: num(t.stroom), terug: num(t.terug, -1), kost: num(t.kost), laad: num(t.laad), gas: num(t.gas),
      // Vaste kosten: per maand, en de vermindering energiebelasting per jaar.
      vast: num(t.vast, 0, 500), net: num(t.net, 0, 500), gasVast: num(t.gasVast, 0, 500), gasNet: num(t.gasNet, 0, 500), korting: num(t.korting, 0, 5000),
    };
  });
  out.sort((a, b) => (a.from < b.from ? -1 : 1));
  if (new Set(out.map((t) => t.from)).size !== out.length) throw new HttpError(400, 'Twee regels met dezelfde datum');
  return out.slice(0, 50);
}

// Tarief dat vandaag (NL-datum) geldt: laatste regel met from <= vandaag.
// Wordt o.a. door Home Assistant gelezen, zodat tarieven maar op één plek staan.
export function currentTariff(tariffs, today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' })) {
  const active = (tariffs || []).filter((t) => t.from <= today);
  return active.length ? active[active.length - 1] : null;
}

export async function saveSettings(s) {
  await redis(['SET', KEY, JSON.stringify(s)]);
  // Woonplaats gewijzigd: weercache ongeldig maken.
  await redis(['DEL', 'forecast:cache', 'forecast:cache:v2']);
  return s;
}

export async function geocode(name) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', name);
  url.searchParams.set('count', '1');
  url.searchParams.set('language', 'nl');
  url.searchParams.set('countryCode', 'NL');
  const res = await fetch(url);
  if (!res.ok) throw new HttpError(502, `Plaats zoeken mislukt (${res.status})`);
  const r = (await res.json()).results?.[0];
  if (!r) throw new HttpError(400, `Plaats "${name}" niet gevonden`);
  return { name: r.name, admin: r.admin1 || null, lat: r.latitude, lon: r.longitude };
}

// Pincode-check met max 10 foute pogingen per uur.
export async function checkPin(pin) {
  const required = process.env.SETTINGS_PIN;
  if (!required) throw new HttpError(503, 'SETTINGS_PIN is nog niet ingesteld in Vercel');
  const fails = Number(await redis(['GET', 'settings:pinfails'])) || 0;
  if (fails >= 10) throw new HttpError(429, 'Te veel foute pogingen, probeer het over een uur opnieuw');
  if (String(pin || '') !== required) {
    await redis(['INCR', 'settings:pinfails']);
    await redis(['EXPIRE', 'settings:pinfails', '3600']);
    throw new HttpError(401, 'Pincode klopt niet');
  }
}
