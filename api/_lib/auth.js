// Inlog voor de Thuis-app. Aan zodra env APP_PASSWORD gezet is.
// Sessie = HttpOnly-cookie met verloopdatum + HMAC. Wachtwoord wijzigen = iedereen uitgelogd.
import crypto from 'node:crypto';
import { redis, HttpError } from './enphase.js';

const COOKIE = 'thuis_s';
const DAYS = 180;

export const loginRequired = () => Boolean(process.env.APP_PASSWORD);

function secret() {
  return crypto.createHash('sha256').update(`thuis:${process.env.APP_PASSWORD}:${process.env.SESSION_SECRET || ''}`).digest();
}
const sign = (exp) => crypto.createHmac('sha256', secret()).update(String(exp)).digest('base64url');

function readCookie(req) {
  const raw = req.headers?.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sessionValid(req) {
  if (!loginRequired()) return false;
  const tok = readCookie(req);
  if (!tok) return false;
  const [exp, mac] = tok.split('.');
  if (!exp || !mac || Number(exp) < Date.now()) return false;
  const want = sign(exp);
  return mac.length === want.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want));
}

// Oude sleutel-route (x-app-key of ?key) blijft werken voor scripts/HA.
function keyValid(req) {
  const k = process.env.APP_ACCESS_KEY;
  return Boolean(k) && (req.headers?.['x-app-key'] || req.query?.key) === k;
}

export function isAuthed(req) {
  return sessionValid(req) || keyValid(req);
}

// Voor lezen: zonder inlog-eis open (zoals nu), met inlog-eis alleen ingelogd.
// Sessie verlengen bij gebruik: een wandscherm dat elke dag aan staat logt nooit uit.
function renew(req, res) {
  const tok = readCookie(req);
  const exp = Number(tok?.split('.')[0]);
  if (!exp || exp - Date.now() > (DAYS - 30) * 86400000 || !res?.setHeader) return;
  const next = Date.now() + DAYS * 86400000;
  res.setHeader('Set-Cookie', cookie(`${next}.${sign(next)}`, DAYS * 86400));
}

export function requireRead(req, res) {
  if (!loginRequired() && !process.env.APP_ACCESS_KEY) return true;
  if (sessionValid(req)) { renew(req, res); return true; }
  if (isAuthed(req)) return true;
  res.status(401).json({ error: 'Niet ingelogd', login: loginRequired() });
  return false;
}

// Voor schakelen: altijd ingelogd (of sleutel). Zonder APP_PASSWORD/APP_ACCESS_KEY staat schakelen uit.
export function requireControl(req) {
  if (!loginRequired() && !process.env.APP_ACCESS_KEY) throw new HttpError(403, 'Bediening staat uit: zet eerst APP_PASSWORD in Vercel');
  if (!isAuthed(req)) throw new HttpError(401, 'Niet ingelogd');
}

const cookie = (val, maxAge) => `${COOKIE}=${val}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export async function login(req, res, password) {
  if (!loginRequired()) throw new HttpError(409, 'Inloggen staat uit (APP_PASSWORD ontbreekt)');
  const ip = String(req.headers?.['x-forwarded-for'] || 'x').split(',')[0].trim().slice(0, 64);
  const k = `auth:fails:${ip}`;
  const fails = Number(await redis(['GET', k])) || 0;
  if (fails >= 10) throw new HttpError(429, 'Te veel pogingen. Probeer het over een kwartier opnieuw.');
  const a = crypto.createHash('sha256').update(String(password || '')).digest();
  const b = crypto.createHash('sha256').update(process.env.APP_PASSWORD).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    await redis(['INCR', k]);
    await redis(['EXPIRE', k, '900']);
    throw new HttpError(401, 'Wachtwoord klopt niet');
  }
  const exp = Date.now() + DAYS * 86400000;
  res.setHeader('Set-Cookie', cookie(`${exp}.${sign(exp)}`, DAYS * 86400));
}

export function logout(res) {
  res.setHeader('Set-Cookie', cookie('', 0));
}

// Vaste sleutel voor de wekker-URL (iPhone-opdracht kan geen cookie meesturen).
// Geeft alleen de wektijd vrij; verandert mee als APP_PASSWORD of SESSION_SECRET wijzigt.
export function wakeToken() {
  if (!loginRequired()) return null;
  return crypto.createHmac('sha256', secret()).update('wake').digest('base64url').slice(0, 24);
}
export function wakeTokenValid(t) {
  const want = wakeToken();
  return Boolean(want && typeof t === 'string' && t.length === want.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want)));
}

// Eigen sleutel voor de widgets (Scriptable op de iPhone kan geen cookie meesturen).
// Geeft alleen de widgetcijfers vrij (zon, vertrek, werkweek), niets schakelen.
export function widgetToken() {
  if (!loginRequired()) return null;
  return crypto.createHmac('sha256', secret()).update('widget').digest('base64url').slice(0, 24);
}
export function widgetTokenValid(t) {
  const want = widgetToken();
  return Boolean(want && typeof t === 'string' && t.length === want.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want)));
}

// Eigen sleutel voor de iPhone-opdrachten "Bewaar recept". Kan alleen iets toevoegen, niets lezen.
export function receptToken() {
  if (!loginRequired()) return null;
  return crypto.createHmac('sha256', secret()).update('recept').digest('base64url').slice(0, 24);
}
export function receptTokenValid(t) {
  const want = receptToken();
  return Boolean(want && typeof t === 'string' && t.length === want.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want)));
}

// Eigen sleutel voor de iPhone-automatisering die de boodschappenlijst gelijkzet met Herinneringen.
// Kan alleen die ene lijst lezen en wijzigen.
export function lijstToken() {
  if (!loginRequired()) return null;
  return crypto.createHmac('sha256', secret()).update('boodschappen').digest('base64url').slice(0, 24);
}
export function lijstTokenValid(t) {
  const want = lijstToken();
  return Boolean(want && typeof t === 'string' && t.length === want.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(want)));
}
// Onleesbare vingerafdruk van een tekst: genoeg om hem later te herkennen, zonder hem te bewaren.
export const afdruk = (tekst) => crypto.createHmac('sha256', secret()).update(`lijst:${tekst}`).digest('base64url').slice(0, 16);
