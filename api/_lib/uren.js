// Alle uurmetingen die het verbruik nodig heeft, uit de uurstatistieken van Home Assistant.
// Bewaard per maand in Redis (uren:v1:YYYY-MM) en altijd samengevoegd met wat er al stond: zo blijft
// de historie staan als Home Assistant ooit opnieuw begint.
import { getJson, setJson } from './enphase.js';
import { haStatistics, haFetch } from './ha.js';
import { getMap, toActual } from './entitymap.js';
import { METER, POWER, DEVICES } from './thuis-config.js';
import { monthRange, prevMonth, nlParts } from './nltime.js';

const HOUR = 3600000;
const GAS_KEY = 'thuis:gasmeter';
const VELDEN = ['imp', 'exp', 'zonW', 'netW', 'netMax', 'autoW', 'socMin', 'socMax', 'gas', 'laadW', 'kmStand']; // nieuwe velden achteraan: oude uren blijven leesbaar
const VERSIE = 12; // ophogen als afgesloten maanden opnieuw opgehaald moeten worden (12: accustand uit de geschiedenis)
const HISTORIE = 10 * 24 * HOUR; // zo lang bewaart HA losse standen
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const teller = (max) => (r) => (r.change >= 0 && r.change <= max ? r3(r.change) : null); // reset of rare sprong telt niet

// De gasmeter heet per installatie anders. Gekoppeld bij Aansluiten gaat voor; anders zoekt de app de m³-teller, één keer.
// Een teller die nu een stand geeft gaat voor een oude die niets meer doorgeeft.
export const vindGas = (list) => {
  const m = list.filter((s) => s.attributes?.device_class === 'gas' && s.attributes?.unit_of_measurement === 'm³'
    && /^total/.test(s.attributes?.state_class || '') && !/vandaag|today|dag/i.test(s.entity_id));
  return (m.find((s) => Number.isFinite(parseFloat(s.state))) || m[0])?.entity_id || null;
};
async function gasMeter() {
  const gekoppeld = toActual(await getMap(), POWER.gasMeter);
  if (gekoppeld !== POWER.gasMeter) return gekoppeld;
  const bekend = await getJson(GAS_KEY);
  if (bekend) return bekend;
  const id = vindGas(await haFetch('/api/states').catch(() => []));
  if (id) await setJson(GAS_KEY, id);
  return id;
}

// Laagste en hoogste accustand per heel uur uit losse standen [{ state, last_changed }]. De auto meldt alleen
// wijzigingen, dus een stand geldt tot de volgende; tijdens "niet beschikbaar" is er geen stand.
export function accuPerUur(standen, now) {
  const uit = {};
  const p = (standen || []).map((s) => ({ t: Date.parse(s.last_changed), v: s.state === '' ? NaN : Number(s.state) })).filter((x) => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
  p.forEach((x, i) => {
    if (!Number.isFinite(x.v)) return;
    const tot = p[i + 1]?.t ?? now;
    for (let t = Math.floor(x.t / HOUR) * HOUR; t < tot && t + HOUR <= now; t += HOUR) {
      const u = (uit[t] ||= [x.v, x.v]);
      u[0] = Math.min(u[0], x.v);
      u[1] = Math.max(u[1], x.v);
    }
  });
  return uit;
}

// Tot en met Home Assistant 2026.12 houdt de Škoda-koppeling geen uurstatistiek van de accustand bij.
// Daarom uit de geschiedenis, vanaf het laatste uur dat al bewaard is. Null = ophalen mislukt.
async function accuHistorie(cache, now) {
  const laatste = Math.max(0, ...plat(cache).filter((u) => u.socMin != null).map((u) => u.t));
  const van = Math.max(now - HISTORIE, laatste - 2 * HOUR);
  try {
    const id = toActual(await getMap(), DEVICES.skoda.soc);
    const h = await haFetch(`/api/history/period/${new Date(van).toISOString()}?end_time=${encodeURIComponent(new Date(now).toISOString())}&filter_entity_id=${encodeURIComponent(id)}&minimal_response&no_attributes`);
    return accuPerUur(h?.[0], now);
  } catch { return null; }
}

const plat = (cache) => cache.flatMap((c) => Object.entries(c?.uren || {}).map(([t, v]) => ({ t: Number(t), ...Object.fromEntries(VELDEN.map((f, i) => [f, v[i] ?? null])) })));

// Uren van de afgelopen `n` maanden. De uurstatistiek van HA is even na het hele uur klaar.
export async function haUren(n, now) {
  const maanden = [nlParts(now).date.slice(0, 7)];
  while (maanden.length < n) maanden.unshift(prevMonth(maanden[0]));
  const cache = await Promise.all(maanden.map((ym) => getJson(`uren:v1:${ym}`)));
  const blok = (t) => Math.floor((t - 2 * 60000) / HOUR);
  const oud = maanden.filter((ym, i) => !(cache[i]?.compleet && cache[i].velden === VERSIE) && !(cache[i] && blok(cache[i].at) === blok(now)));
  if (oud.length) {
    const k = DEVICES.skoda;
    let gas = null, st = null;
    try {
      gas = await gasMeter();
      const ids = [METER.import, METER.export, POWER.zon, POWER.net, POWER.auto, k.soc, k.power, k.mileage, ...(gas ? [gas] : [])];
      st = await haStatistics(ids, monthRange(oud[0])[0], now, { type: ['change', 'mean', 'min', 'max', 'state'], units: { energy: 'kWh', power: 'W', volume: 'm³', distance: 'km' } });
    } catch (err) {
      if (!cache.some((c) => Object.keys(c?.uren || {}).length)) throw err;
      return plat(cache); // HA even weg: verder met de bewaarde uren
    }
    if (gas && !st[gas]?.length) await setJson(GAS_KEY, null); // geen uurcijfers: volgende keer opnieuw zoeken
    const by = {};
    const zet = (id, veld, f) => {
      for (const r of st[id] || []) {
        const v = f(r), t = Math.floor(r.start / HOUR) * HOUR;
        if (v != null) (by[t] ||= Array(VELDEN.length).fill(null))[VELDEN.indexOf(veld)] = v;
      }
    };
    zet(METER.import, 'imp', teller(60));
    zet(METER.export, 'exp', teller(60));
    zet(POWER.zon, 'zonW', (r) => r3(r.mean));
    zet(POWER.net, 'netW', (r) => r3(r.mean));
    zet(POWER.net, 'netMax', (r) => r3(r.max));
    zet(POWER.auto, 'autoW', (r) => r3(r.mean));
    zet(k.soc, 'socMin', (r) => r3(r.min));
    zet(k.soc, 'socMax', (r) => r3(r.max));
    zet(k.power, 'laadW', (r) => r3(r.mean));
    zet(k.mileage, 'kmStand', (r) => r3(r.state ?? r.max)); // stand aan het eind van het uur
    if (gas) zet(gas, 'gas', teller(20));
    const accu = st[k.soc]?.length ? {} : await accuHistorie(cache, now);
    for (const [t, [min, max]] of Object.entries(accu || {})) {
      const u = (by[t] ||= Array(VELDEN.length).fill(null));
      u[VELDEN.indexOf('socMin')] = min;
      u[VELDEN.indexOf('socMax')] = max;
    }
    await Promise.all(oud.map(async (ym) => {
      const [a, b] = monthRange(ym), i = maanden.indexOf(ym);
      const uren = { ...(cache[i]?.uren || {}) };
      for (const [t, v] of Object.entries(by)) if (t >= a && t < b) uren[t] = v.map((x, j) => x ?? uren[t]?.[j] ?? null); // wat HA niet meer weet, blijft staan
      cache[i] = { uren, compleet: accu != null && b <= now - 2 * HOUR && Object.keys(by).length > 0, at: now, velden: VERSIE };
      await setJson(`uren:v1:${ym}`, cache[i]);
    }));
  }
  return plat(cache);
}
