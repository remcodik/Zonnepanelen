// Gedeelde logica voor de Enphase-functies: tokenopslag in Upstash Redis,
// automatisch verversen van tokens en een uur-cache van de summary.
// Geheimen komen alleen uit Vercel env vars; niets wordt gelogd.

const ENPHASE = 'https://api.enphaseenergy.com';
const TOKENS_KEY = 'enphase:tokens';
const SUMMARY_KEY = 'enphase:summary';
// Watt-plan: 1000 calls/maand. Max 1 summary-call per uur = max ~744/maand.
export const SUMMARY_MAX_AGE_MS = 60 * 60 * 1000;
// Ververs het access token als het binnen 2 uur verloopt.
const REFRESH_MARGIN_MS = 2 * 60 * 60 * 1000;

function env(name, ...fallbacks) {
  for (const n of [name, ...fallbacks]) {
    if (process.env[n]) return process.env[n];
  }
  throw new HttpError(500, `Env var ${name} ontbreekt in Vercel`);
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// --- Upstash Redis via REST (geen extra dependency) ---
async function redis(command) {
  const url = env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
  const token = env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new HttpError(502, `Redis gaf status ${res.status}`);
  const data = await res.json();
  if (data.error) throw new HttpError(502, `Redis-fout: ${data.error}`);
  return data.result;
}

async function getJson(key) {
  const raw = await redis(['GET', key]);
  return raw ? JSON.parse(raw) : null;
}

async function setJson(key, value) {
  await redis(['SET', key, JSON.stringify(value)]);
}

// --- Tokens ---
async function refreshTokens(refreshToken) {
  const basic = Buffer.from(
    `${env('ENPHASE_CLIENT_ID')}:${env('ENPHASE_CLIENT_SECRET')}`,
  ).toString('base64');
  const qs = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken });
  const res = await fetch(`${ENPHASE}/oauth/token?${qs}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}` },
  });
  if (!res.ok) {
    const status = res.status === 400 || res.status === 401 ? 401 : 502;
    throw new HttpError(
      status,
      `Token verversen mislukt (Enphase ${res.status}). Waarschijnlijk is de refresh token verlopen: opnieuw autoriseren en ENPHASE_REFRESH_TOKEN bijwerken.`,
    );
  }
  const data = await res.json();
  const tokens = {
    access_token: data.access_token,
    // Enphase geeft meestal een nieuwe refresh token; anders de oude houden.
    refresh_token: data.refresh_token || refreshToken,
    expires_at: Date.now() + (Number(data.expires_in) || 86400) * 1000,
    refreshed_at: Date.now(),
  };
  await setJson(TOKENS_KEY, tokens);
  return tokens;
}

export async function getAccessToken({ force = false } = {}) {
  let tokens = await getJson(TOKENS_KEY);
  if (!tokens) {
    // Eerste keer: start vanuit de refresh token in de env var.
    tokens = await refreshTokens(env('ENPHASE_REFRESH_TOKEN'));
  } else if (force || tokens.expires_at - Date.now() < REFRESH_MARGIN_MS) {
    tokens = await refreshTokens(tokens.refresh_token);
  }
  return tokens;
}

// --- Data ---
async function enphaseGet(path, retry = true) {
  const { access_token } = await getAccessToken();
  const url = new URL(`${ENPHASE}/api/v4${path}`);
  url.searchParams.set('key', env('ENPHASE_API_KEY'));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${access_token}` } });
  if (res.status === 401 && retry) {
    await getAccessToken({ force: true });
    return enphaseGet(path, false);
  }
  if (res.status === 429) throw new HttpError(429, 'Enphase-limiet bereikt (Watt-plan)');
  if (!res.ok) {
    // Enphase' foutmelding (bv. "Invalid API key") meegeven; bevat geen geheimen.
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    const hint =
      res.status === 401
        ? ' Token is net ververst, dus waarschijnlijk klopt ENPHASE_API_KEY niet (moet de key van dezelfde Enphase-app zijn als CLIENT_ID).'
        : '';
    throw new HttpError(502, `Enphase gaf status ${res.status}: ${detail}${hint}`);
  }
  return res.json();
}

export async function getSummary() {
  const cached = await getJson(SUMMARY_KEY);
  if (cached && Date.now() - cached.fetched_at < SUMMARY_MAX_AGE_MS) {
    return { ...cached, cached: true };
  }
  const systemId = env('ENPHASE_SYSTEM_ID');
  const s = await enphaseGet(`/systems/${encodeURIComponent(systemId)}/summary`);
  const summary = {
    system_id: s.system_id,
    current_power_w: s.current_power,
    energy_today_wh: s.energy_today,
    energy_lifetime_wh: s.energy_lifetime,
    status: s.status,
    last_report_at: s.last_report_at ? s.last_report_at * 1000 : null,
    fetched_at: Date.now(),
  };
  await setJson(SUMMARY_KEY, summary);
  return { ...summary, cached: false };
}

// --- Dagproductie-historie ---
// Hash enphase:daily met per NL-datum (YYYY-MM-DD) de productie in Wh.
// Bron: /energy_lifetime (1 call geeft alle dagen vanaf start_date).
// Normaal 1 call per dag: alleen ophalen als gisteren nog ontbreekt,
// en hooguit eens per 3 uur proberen (ook als Enphase achterloopt).
const DAILY_KEY = 'enphase:daily';
const DAILY_ATTEMPT_KEY = 'enphase:daily:attempt_at';
const DAILY_SYNCED_KEY = 'enphase:daily:synced_at';
const DAILY_RETRY_MS = 3 * 60 * 60 * 1000;
// Laatste dagen telkens opnieuw ophalen, voor late Envoy-rapportages.
const DAILY_OVERLAP_DAYS = 7;

export function nlDate(ts = Date.now()) {
  // en-CA geeft YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(ts);
}

export function addDays(isoDate, n) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function syncDaily({ force = false } = {}) {
  const dates = (await redis(['HKEYS', DAILY_KEY])) || [];
  const latest = dates.sort().at(-1) || null;
  const today = nlDate();
  const yesterday = addDays(today, -1);
  const lastAttempt = Number(await redis(['GET', DAILY_ATTEMPT_KEY])) || 0;

  if (!force) {
    if (latest && latest >= yesterday) return { synced: false, reason: 'actueel' };
    if (Date.now() - lastAttempt < DAILY_RETRY_MS) return { synced: false, reason: 'recent geprobeerd' };
  }
  // Voorkom dat twee gelijktijdige requests allebei Enphase aanroepen.
  const lock = await redis(['SET', 'enphase:daily:lock', '1', 'NX', 'EX', '120']);
  if (!lock) return { synced: false, reason: 'al bezig' };
  await redis(['SET', DAILY_ATTEMPT_KEY, String(Date.now())]);

  const systemId = env('ENPHASE_SYSTEM_ID');
  const qs = latest ? `?start_date=${addDays(latest, -DAILY_OVERLAP_DAYS)}` : '';
  const r = await enphaseGet(`/systems/${encodeURIComponent(systemId)}/energy_lifetime${qs}`);
  const start = r.start_date;
  const prod = Array.isArray(r.production) ? r.production : [];
  const fields = [];
  prod.forEach((wh, i) => {
    const date = addDays(start, i);
    // Vandaag is nog niet af; die komt uit de summary.
    if (date < today && Number.isFinite(Number(wh))) fields.push(date, String(Number(wh)));
  });
  if (fields.length) await redis(['HSET', DAILY_KEY, ...fields]);
  await redis(['SET', DAILY_SYNCED_KEY, String(Date.now())]);
  await redis(['DEL', 'enphase:daily:lock']);
  return { synced: true, days: fields.length / 2, start_date: start };
}

// Exporteer redis-helpers voor andere modules (alerts).
export { redis, getJson, setJson };

export async function getDaily() {
  const flat = (await redis(['HGETALL', DAILY_KEY])) || [];
  const days = [];
  for (let i = 0; i < flat.length; i += 2) days.push({ date: flat[i], wh: Number(flat[i + 1]) });
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const syncedAt = Number(await redis(['GET', DAILY_SYNCED_KEY])) || null;
  return { days, synced_at: syncedAt };
}

export function sendError(res, err) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  // Alleen soort en code loggen: de tekst kan een adres of plaats bevatten.
  console.error('Onverwachte fout:', err?.name, err?.cause?.code || '');
  const weg = err?.name === 'TimeoutError' || err?.name === 'AbortError' || err?.message === 'fetch failed';
  return res.status(weg ? 504 : 500).json({ error: weg ? 'reageert even niet, de app probeert het vanzelf opnieuw' : 'Onbekende fout' });
}
