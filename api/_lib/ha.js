// Home Assistant-koppeling (server-side). Leest HA via de REST API.
// Env (alleen Vercel Production):
//   HA_URL   = https://xxxx.ui.nabu.casa  (of Tailscale Funnel-adres)
//   HA_TOKEN = long-lived access token (HA > profiel > Beveiliging)
// Zonder deze env vars draait de app in demo-modus.
import { HttpError } from './enphase.js';
import { allEntities, ALLOWED_SERVICES, INVERTER_RE, POWER, DEVICES, vindLaadvermogen, vindDeurbel, vindStekker } from './thuis-config.js';
import { getMap, setMappings, toActual, reverse } from './entitymap.js';
import { haBase, haRequest } from './ha-net.js';

export function haConfigured() {
  return Boolean(process.env.HA_URL && process.env.HA_TOKEN);
}

export async function haFetch(path, init = {}) {
  const r = await haRequest(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } });
  if (r.status === 401) throw new HttpError(502, 'Home Assistant weigert de token (HA_TOKEN)');
  if (!r.ok) throw Object.assign(new HttpError(502, `Home Assistant gaf status ${r.status}`), { haStatus: r.status });
  try {
    return JSON.parse(r.buf.toString('utf8'));
  } catch {
    throw new HttpError(502, 'Onverwacht antwoord, controleer HA_URL');
  }
}

// De app rekent in W; de Envoy-integratie geeft vermogen vaak in kW.
const POWER_IDS = new Set([...Object.values(POWER), DEVICES.skoda.power]);
export function toWatt(id, s) {
  const unit = s.attributes?.unit_of_measurement;
  const v = Number(s.state);
  if (!POWER_IDS.has(id) || unit !== 'kW' || s.state === '' || !Number.isFinite(v)) return { state: s.state, unit };
  return { state: String(Math.round(v * 1000)), unit: 'W' };
}

// Het laadvermogen van de auto, de deurbel en de meetstekker koppelen zichzelf: hun namen verschillen per apparaat en per taal.
export async function koppelVanzelf(list, map) {
  const er = new Set(list.map((s) => s.entity_id));
  const bezet = new Set(Object.values(map));
  const gevonden = { ...vindDeurbel(list), ...vindStekker(list), [DEVICES.skoda.power]: vindLaadvermogen(list) };
  const nieuw = Object.entries(gevonden).filter(([canon, actual]) => actual && !map[canon] && !er.has(canon) && !bezet.has(actual)).map(([canon, actual]) => ({ canon, actual }));
  if (!nieuw.length) return map;
  return setMappings(nieuw).catch(() => ({ ...map, ...Object.fromEntries(nieuw.map((x) => [x.canon, x.actual])) }));
}

// Alleen de entiteiten uit thuis-config.js, compact.
export async function getStates() {
  const wanted = allEntities();
  const [list, bekend] = await Promise.all([haFetch('/api/states'), getMap()]);
  const map = await koppelVanzelf(list, bekend);
  const rev = reverse(map);
  const states = {};
  for (const s of list) {
    const id = rev[s.entity_id] || s.entity_id; // terug naar de naam die de app kent
    if (!wanted.has(id) && !INVERTER_RE.test(id)) continue;
    const a = s.attributes || {};
    states[id] = {
      ...toWatt(id, s),
      echt: id === s.entity_id ? undefined : s.entity_id, // naam in HA, voor de slimme regels
      autoId: id.startsWith('automation.') ? a.id : undefined, // om de regel in HA te openen
      brightness: a.brightness,
      rgb: a.rgb_color,
      color_temp_kelvin: a.color_temp_kelvin,
      modes: a.supported_color_modes, // wat de lamp kan: onoff | brightness | color_temp | hs/xy/rgb
      battery: a.battery_level,
      // agenda / afval / reistijd
      message: a.message,
      start_time: a.start_time,
      friendly_name: a.friendly_name,
      days: a.days_until ?? a.days,
      changed: s.last_changed,
      updated: s.last_reported || s.last_updated, // laatste keer dat de bron iets doorgaf (ook bij gelijke waarde)
      category: a.category, // deurbel: soort van de laatste activiteit (ding, motion, on_demand)
    };
  }
  const tracker = list.find((s) => s.entity_id === toActual(map, DEVICES.skoda.position)); // met coördinaten, alleen voor de server
  return { states, tracker, devices: discoverDevices(list, new Set([...wanted, ...Object.values(map)])), total: list.length, bruikbaar: Object.values(states).filter((x) => x.state != null && !['unavailable', 'unknown'].includes(x.state)).length };
}

// HA antwoordt wel, maar bijna leeg: net opgestart of koppelingen uitgevallen. Dan geen cijfers tonen
// alsof ze gemeten zijn. Normaal heeft dit huis ~300 entiteiten.
export const HA_MIN = 30;
export const haLeegTekst = (n) => `Home Assistant start nog op of de koppelingen zijn uitgevallen: maar ${n} entiteiten. Even wachten, of in HA kijken bij Instellingen > Apparaten`;

// Verbruik per apparaat, automatisch: alles in HA met een vermogenssensor (W/kW),
// plus apparaten zonder meter waarvan de stand een redelijke schatting geeft
// (tv aan, robotstofzuiger, Home Connect-programma loopt). Nieuw in HA = meteen zichtbaar.
const SKIP_RE = /(envoy|inverter|omvormer|p1|zon_|net_|huis_|productie|production|opwek|grid|laadpaal|teruglever)/i;
const RUN_RE = /^(run|running|actief|active|bezig|inuse)$/i; // hele woord: "inactive" is uit
// Home Connect noemt entities in de taal van HA, dus de status herkennen aan de mogelijke standen.
const isProgramma = (s) => /operation_state/.test(s.entity_id) || ['run', 'delayedstart'].every((o) => s.attributes?.options?.includes(o));
function estimateFor(s) {
  const id = s.entity_id, st = String(s.state).toLowerCase(), a = s.attributes || {};
  if (id.startsWith('media_player.') && (a.device_class === 'tv' || /tv/i.test(id))) return { kind: 'tv', w: ['on', 'playing', 'paused', 'idle'].includes(st) ? 80 : 0 };
  if (id.startsWith('vacuum.')) return { kind: 'stofzuiger', w: st === 'cleaning' ? 30 : st === 'docked' ? 3 : 0 };
  if (id.startsWith('sensor.') && isProgramma(s)) {
    const on = RUN_RE.test(st.split('.').pop()), naam = `${id} ${a.friendly_name || ''}`;
    if (/(vaat|dish|afwas)/i.test(naam)) return { kind: 'vaatwasser', w: on ? 700 : 0 };
    if (/(kook|inducti|fornuis|cooktop|hob)/i.test(naam)) return { kind: 'kookplaat', w: on ? 1500 : 0 };
    if (/(was|washer)/i.test(naam)) return { kind: 'wasmachine', w: on ? 500 : 0 };
    if (/(droog|dryer)/i.test(naam)) return { kind: 'droger', w: on ? 1000 : 0 };
    if (/(oven)/i.test(naam)) return { kind: 'oven', w: on ? 1200 : 0 };
  }
  // Een kookplaat geeft via Home Connect soms alleen een aan/uit-schakelaar. Aan = er wordt waarschijnlijk gekookt,
  // maar niet hoe hard: daarom een laag vermogen. Het kinderslot en andere schakelaars tellen niet.
  if (id.startsWith('switch.') && /(kook|inducti|fornuis|cooktop|hob)/i.test(id) && /(power|voeding|stroom|vermogen|aan.?uit)/i.test(`${id} ${a.friendly_name || ''}`)) return { kind: 'kookplaat', w: st === 'on' ? 50 : 0, terugval: true };
  return null;
}
// Verwachte eindtijd van een lopend Home Connect-programma (ms): de tijdsensor van hetzelfde apparaat, als die nog moet komen.
function eindVan(list, s) {
  if (!s.entity_id.startsWith('sensor.')) return undefined;
  const id = s.entity_id.split('.')[1].split('_')[0];
  const t = list.filter((x) => x.entity_id.startsWith(`sensor.${id}_`) && x.attributes?.device_class === 'timestamp' && /finish|eind|klaar/i.test(`${x.entity_id} ${x.attributes.friendly_name || ''}`))
    .map((x) => Date.parse(x.state)).filter((x) => x > Date.now() && x < Date.now() + 864e5);
  return t.length ? Math.min(...t) : undefined;
}
// Een HomeWizard-stekker geeft hetzelfde vermogen twee keer door: als totaal en als "fase 1". Naast het totaal telt de fase niet mee.
const FASE_RE = /_(?:fase|phase)_l?\d(_\d+)?$/i; // HA zet er soms _2 achter
export function discoverDevices(list, wanted = new Set()) {
  const out = [];
  const kookStatus = list.some((s) => s.entity_id.startsWith('sensor.') && estimateFor(s)?.kind === 'kookplaat' && !['unavailable', 'unknown'].includes(s.state));
  const vermogens = new Set(list.filter((s) => s.attributes?.device_class === 'power').map((s) => s.entity_id));
  for (const s of list) {
    const id = s.entity_id, a = s.attributes || {};
    if (INVERTER_RE.test(id) || SKIP_RE.test(id)) continue;
    if (FASE_RE.test(id) && ['', '$1'].some((x) => vermogens.has(id.replace(FASE_RE, x)))) continue;
    const name = a.friendly_name || id;
    // De robotstofzuiger geeft ook zijn stand door: buiten het dock wil je weten of hij zuigt, stilstaat, klaar is of een storing heeft.
    if (id.startsWith('vacuum.')) {
      out.push({ id, name, ...estimateFor(s), how: 'geschat', stand: s.state, status: a.status, fout: a.error_code || undefined, sinds: s.last_changed, weg: ['unavailable', 'unknown'].includes(s.state) || undefined, at: s.last_reported || s.last_updated });
      continue;
    }
    // Meters die de app al apart kent niet dubbel tellen; tv, Roomba en vaatwasser horen er wel bij.
    if (id.startsWith('sensor.') && a.device_class === 'power' && /^k?W$/.test(a.unit_of_measurement || '')) {
      const v = Number(s.state);
      if (wanted.has(id) || !Number.isFinite(v)) continue;
      const w = a.unit_of_measurement === 'kW' ? v * 1000 : v;
      // PowerCalc zet source_entity/source_domain: dat is een schatting, geen meting.
      const est = !!a.source_entity || /powercalc/i.test(id);
      out.push({ id, name, w: Math.round(w), how: est ? 'geschat' : 'gemeten', lamp: a.source_domain === 'light' || /^light\./.test(a.source_entity || ''), at: s.last_reported || s.last_updated });
      continue;
    }
    const e = estimateFor(s);
    if (e && !(e.terugval && kookStatus)) out.push({ id, name: name.replace(/ ?operation ?state| +\S*status$| +(power|voeding|stroom|vermogen)$/i, ''), w: e.w, how: 'geschat', kind: e.kind, weg: ['unavailable', 'unknown'].includes(s.state) || undefined, eind: e.w ? eindVan(list, s) : undefined, at: s.last_reported || s.last_updated });
  }
  return out;
}

export async function callService(domain, service, entityIds, data = {}) {
  if (!ALLOWED_SERVICES[domain]?.includes(service)) throw new HttpError(400, 'Actie niet toegestaan');
  const wanted = allEntities();
  const ids = [].concat(entityIds || []);
  if (!ids.length || ids.some((e) => !wanted.has(e) || !e.startsWith(`${domain}.`))) {
    throw new HttpError(400, 'Onbekende entiteit');
  }
  const clean = {};
  if (domain === 'light' && service === 'turn_on') {
    if (data.brightness_pct != null) clean.brightness_pct = Math.max(1, Math.min(100, Math.round(Number(data.brightness_pct))));
    if (Array.isArray(data.rgb_color) && data.rgb_color.length === 3) clean.rgb_color = data.rgb_color.map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))));
    if (data.color_temp_kelvin != null) clean.color_temp_kelvin = Math.max(2000, Math.min(6500, Math.round(Number(data.color_temp_kelvin))));
  }
  if (domain === 'media_player' && service === 'volume_mute') clean.is_volume_muted = Boolean(data.is_volume_muted);
  if (domain === 'climate' && service === 'set_temperature') {
    const t = Math.round(Number(data.temperature) * 2) / 2;
    if (!(t >= 16 && t <= 28)) throw new HttpError(400, 'Temperatuur 16 tot 28 graden');
    clean.temperature = t;
  }
  if (domain === 'number' && service === 'set_value') {
    const v = Math.round(Number(data.value));
    if (!Number.isFinite(v) || v < 50 || v > 100) throw new HttpError(400, 'Laadlimiet moet tussen 50 en 100% liggen');
    clean.value = v;
  }
  if (domain === 'script' && data.wacht_s != null) {
    const v = Math.round(Number(data.wacht_s));
    if (!Number.isFinite(v) || v < 0 || v > 86400) throw new HttpError(400, 'Starttijd moet binnen 24 uur liggen');
    clean.variables = { wacht_s: v };
  }
  const map = await getMap();
  try {
    return await haFetch(`/api/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify({ entity_id: ids.map((e) => toActual(map, e)), ...clean }) });
  } catch (e) {
    // HA geeft 400 als de Samsung-koppeling geen "aanzetten" kent: die heeft een automatisering nodig (docs/THUIS.md).
    if (domain === 'media_player' && service === 'turn_on' && e.haStatus === 400) throw new HttpError(502, 'Home Assistant kan de tv nog niet aanzetten: de wek-automatisering ontbreekt');
    throw e;
  }
}

// Uurstatistieken (long-term statistics) via de HA-websocket: één aanroep geeft
// per uur de toename van een kWh-teller, ook maanden terug. Werkt ook via
// Nabu Casa en Tailscale Funnel. Geeft { [entity]: [{ start, change }] }.
// opts: { period: '5minute' | 'hour', type: 'change' | 'mean' | [meerdere], units } voor vermogen per 5 minuten.
// Verbinden via Funnel kan traag zijn: lukt het niet, dan nog één keer.
export async function haStatistics(...args) {
  try {
    return await statisticsOnce(...args);
  } catch (e) {
    if (!(e instanceof HttpError) || !/niet bereikbaar/.test(e.message)) throw e;
    return statisticsOnce(...args);
  }
}

async function statisticsOnce(entityIds, startMs, endMs, { period = 'hour', type = 'change', units = { energy: 'kWh' } } = {}) {
  const types = [].concat(type);
  const map = await getMap();
  const actual = entityIds.map((e) => toActual(map, e));
  const url = `${haBase().replace(/^http/, 'ws')}/api/websocket`;
  const result = await new Promise((resolve, reject) => {
    let ws;
    const timer = setTimeout(() => { try { ws?.close(); } catch { /* */ } reject(new HttpError(502, 'Home Assistant antwoordt niet (statistieken)')); }, 15000);
    const done = (fn, v) => { clearTimeout(timer); try { ws.close(); } catch { /* */ } fn(v); };
    try {
      ws = new WebSocket(url);
    } catch {
      return done(reject, new HttpError(502, 'Home Assistant niet bereikbaar'));
    }
    ws.onerror = () => done(reject, new HttpError(502, 'Home Assistant niet bereikbaar'));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: String(process.env.HA_TOKEN).trim() }));
      else if (msg.type === 'auth_invalid') done(reject, new HttpError(502, 'Home Assistant weigert de token (HA_TOKEN)'));
      else if (msg.type === 'auth_ok') {
        ws.send(JSON.stringify({
          id: 1,
          type: 'recorder/statistics_during_period',
          start_time: new Date(startMs).toISOString(),
          end_time: new Date(endMs).toISOString(),
          statistic_ids: actual,
          period,
          types,
          units,
        }));
      } else if (msg.type === 'result' && msg.id === 1) {
        if (msg.success) done(resolve, msg.result || {});
        else done(reject, new HttpError(502, `Home Assistant: ${msg.error?.message || 'statistieken mislukt'}`));
      }
    };
  });
  const out = {};
  entityIds.forEach((e, i) => {
    out[e] = (result[actual[i]] || []).map((r) => ({ start: typeof r.start === 'number' ? r.start : Date.parse(r.start), ...Object.fromEntries(types.map((k) => [k, r[k]])) }));
  });
  return out;
}
