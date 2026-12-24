// /api/thuis/beurten — beurten van vaatwasser en wasmachine: wanneer aangezet, en wat dat kostte.
//   GET                          { mode, beurten: [{ id, app, start, eind, uit }], fout? }
//   POST { id?, app, start, eind } noteren of wijzigen (tijden in ms)
//   DELETE ?id=                  verwijderen
// Opslag: Redis-hash per beurt, de uitkomst in een aparte hash. Een uitkomst geldt alleen als start en
// eind nog kloppen, dus na wijzigen rekent hij opnieuw. Bewaard blijft hij ook als HA de cijfers opruimt.
import crypto from 'node:crypto';
import { redis, sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { haConfigured } from '../ha.js';
import { vermogen5 } from './dag.js';
import { APPARATEN, naarPunten, meetBeurt, STAP, RAND, BEWAAR, MAX_DUUR, MIN } from '../beurten.js';

const KEY = 'thuis:beurten', UIT = 'thuis:beurten:uit';
const MAX = 1000;
const ID = /^[\w-]{1,40}$/;

async function hash(key) {
  const flat = (await redis(['HGETALL', key])) || [], out = new Map();
  for (let i = 0; i < flat.length; i += 2) {
    try { out.set(flat[i], JSON.parse(flat[i + 1])); } catch { /* kapotte regel overslaan */ }
  }
  return out;
}

// Draaiden er twee tegelijk, dan verandert de uitkomst van de ander mee: opnieuw laten rekenen zolang dat kan.
async function vergeetBuren(al, b, now) {
  const ids = [...al.values()].filter((x) => x.app !== b.app && x.start > now - BEWAAR && x.start < b.eind + RAND && x.eind + RAND > b.start).map((x) => x.id);
  if (ids.length) await redis(['HDEL', UIT, ...ids]);
}

export function cleanBeurt(b, now = Date.now()) {
  if (!Object.hasOwn(APPARATEN, String(b?.app))) throw new HttpError(400, 'Onbekend apparaat');
  const start = Math.round(Number(b.start)), eind = Math.round(Number(b.eind));
  if (!Number.isFinite(start) || !Number.isFinite(eind)) throw new HttpError(400, 'Tijd ontbreekt');
  if (start < now - BEWAAR) throw new HttpError(400, 'Dat is te lang geleden: de meetcijfers blijven 9 dagen bewaard');
  if (start > now + 86400000) throw new HttpError(400, 'De starttijd mag hooguit 24 uur vooruit liggen');
  if (eind - start < 5 * MIN || eind - start > MAX_DUUR * MIN) throw new HttpError(400, 'Een beurt duurt 5 minuten tot 8 uur');
  return { id: ID.test(b.id || '') ? b.id : crypto.randomUUID(), app: b.app, start, eind };
}

const past = (u, b) => u && u.start === b.start && u.eind === b.eind;

async function lijst(now) {
  const [ruw, uit] = await Promise.all([hash(KEY), hash(UIT)]);
  const beurten = [...ruw.values()].sort((a, b) => b.start - a.start).map((b) => ({ ...b, uit: past(uit.get(b.id), b) ? uit.get(b.id) : null }));
  const open = beurten.filter((b) => !b.uit && b.start < now && b.start > now - BEWAAR);
  if (!open.length) return { beurten };
  try {
    const van = Math.floor((Math.min(...open.map((b) => b.start)) - RAND) / STAP) * STAP;
    const tot = Math.min(now, Math.max(...open.map((b) => b.eind)) + RAND + STAP);
    const punten = naarPunten({ start: van, ...(await vermogen5(van, tot)) });
    const klaar = [];
    for (const b of open) {
      b.uit = meetBeurt(punten, b, beurten.filter((x) => x.app !== b.app), now);
      if (b.uit?.compleet && b.uit.kwh != null) klaar.push(b.id, JSON.stringify(b.uit));
    }
    if (klaar.length) await redis(['HSET', UIT, ...klaar]);
    return { beurten };
  } catch (e) {
    return { beurten, fout: e.message }; // noteren blijft werken als HA even weg is
  }
}

export default async function beurten(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo' });
      return res.status(200).json({ mode: 'live', ...(await lijst(Date.now())) });
    }
    requireControl(req);
    if (req.method === 'DELETE') {
      const id = req.query?.id;
      if (!ID.test(id || '')) throw new HttpError(400, 'Onbekende beurt');
      const al = await hash(KEY), oud = al.get(id);
      await redis(['HDEL', KEY, id]);
      await redis(['HDEL', UIT, id]);
      if (oud) await vergeetBuren(al, oud, Date.now());
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      throw new HttpError(400, 'Onleesbaar verzoek');
    }
    const b = cleanBeurt(body), al = await hash(KEY);
    if (!al.has(b.id) && al.size >= MAX) throw new HttpError(409, `Er passen ${MAX} beurten in de app`);
    if ([...al.values()].some((x) => x.id !== b.id && x.app === b.app && x.start < b.eind && x.eind > b.start)) throw new HttpError(409, `${APPARATEN[b.app].naam} staat in die tijd al genoteerd`);
    await redis(['HSET', KEY, b.id, JSON.stringify(b)]);
    const oud = al.get(b.id), now = Date.now();
    await vergeetBuren(al, b, now);
    if (oud) await vergeetBuren(al, oud, now);
    return res.status(200).json({ beurt: b });
  } catch (err) {
    return sendError(res, err);
  }
}
