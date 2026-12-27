// Verbinding met Home Assistant. Tailscale Funnel kan traag verbinden (gemeld: 5 tot 14 s
// voor de TLS-opbouw). De ingebouwde fetch geeft het verbinden na 10 s op, dus gebruiken we
// node:https met een eigen tijdslimiet en open gehouden verbindingen.
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { HttpError } from './enphase.js';

const LIMIT_MS = 25000;
const HEDGE_MS = 5000; // nog geen antwoord: tweede poging ernaast (alleen lezen), de snelste wint
const opts = { keepAlive: true, keepAliveMsecs: 15000, maxSockets: 6 };
const agents = { 'http:': new http.Agent(opts), 'https:': new https.Agent(opts) };

// Ook goed als https:// vergeten is of er spaties of een / omheen staan.
export function haBase(raw = process.env.HA_URL) {
  let s = String(raw || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') throw new Error('host');
  } catch {
    throw new HttpError(502, 'HA_URL in Vercel is geen geldig adres');
  }
  return s;
}

// Oorzaak in gewone taal, zonder het adres te tonen.
export function haCause(err) {
  const code = String(err?.code || err?.cause?.code || '');
  if (code === 'HA_TIMEOUT' || code === 'ETIMEDOUT') return 'Home Assistant antwoordt te traag (time-out)';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'Adres van Home Assistant niet gevonden, controleer HA_URL';
  if (code === 'ECONNREFUSED') return 'Home Assistant weigert de verbinding';
  if (/CERT|SSL|TLS|EPROTO/.test(code)) return 'Beveiligde verbinding met Home Assistant mislukt (certificaat)';
  return `Home Assistant niet bereikbaar${code ? ` (${code})` : ''}`;
}

function once(url, { method = 'GET', headers = {}, body } = {}, signal, limit) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === 'http:' ? http : https;
    const data = body == null ? null : Buffer.from(body);
    const req = lib.request(u, {
      method, signal, agent: agents[u.protocol],
      headers: { 'Accept-Encoding': 'gzip', ...headers, ...(data ? { 'Content-Length': data.length } : {}) },
    }, (res) => {
      const parts = [];
      res.on('data', (c) => parts.push(c));
      res.on('error', reject);
      res.on('end', () => {
        try {
          const raw = Buffer.concat(parts);
          resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, buf: res.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(raw) : raw });
        } catch (e) { reject(e); }
      });
    });
    const t = setTimeout(() => req.destroy(Object.assign(new Error('time-out'), { code: 'HA_TIMEOUT' })), limit);
    req.on('close', () => clearTimeout(t));
    req.on('error', reject);
    req.end(data);
  });
}

// Lezen mag dubbel (tweede poging na 5 s), schakelen nooit: een opdracht gaat precies één keer.
export async function haRequest(path, init = {}, { limit = LIMIT_MS, hedge = HEDGE_MS } = {}) {
  const url = `${haBase()}${path}`;
  const full = { ...init, headers: { Authorization: `Bearer ${String(process.env.HA_TOKEN || '').trim()}`, ...(init.headers || {}) } };
  const started = Date.now();
  const stop = new AbortController();
  let timer;
  try {
    if ((init.method || 'GET') !== 'GET') return await once(url, full, stop.signal, limit);
    const first = once(url, full, stop.signal, limit);
    let failed = false;
    const second = new Promise((resolve, reject) => {
      const go = () => { clearTimeout(timer); once(url, full, stop.signal, Math.max(1000, limit - (Date.now() - started))).then(resolve, reject); };
      timer = setTimeout(go, hedge);
      first.catch(() => { if (!failed) { failed = true; if (Date.now() - started < hedge) go(); } });
    });
    return await Promise.any([first, second]);
  } catch (e) {
    const err = e instanceof AggregateError ? e.errors[0] : e;
    console.error('Home Assistant:', err?.code || err?.name || 'fout', `${Date.now() - started} ms`);
    throw new HttpError(502, haCause(err));
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}
