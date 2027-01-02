// /api/thuis/stekker — welk apparaat zit in de meetstekker, en wat gebruikte het. Alleen ingelogd.
//   GET                                       { mode, metingen, gekoppeld, kwh, fout? } gekoppeld = stekker zit in Home Assistant
//   POST { naam, start, begin?, altijd? }     nieuw apparaat in de stekker. Wat er nog in zat, stopt op die tijd met dezelfde stand
//   POST { id, stand }                        stand van nu, met de hand afgelezen
//   POST { id, stop: true, stand? }           stekker is eruit
//   POST { id, wijzig: { naam, start, begin, eind, stand, altijd? } }   altijd = staat altijd aan, alleen bij een eigen naam
//   DELETE ?id=
// Zonder stand leest de server hem uit Home Assistant, ook van een eerder moment. Kan dat niet, dan vraagt hij erom.
// Opslag: Redis-hash per meting; de laatst gelezen stand apart, zodat verversen nooit een wijziging overschrijft.
import crypto from 'node:crypto';
import { redis, getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { STEKKER } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';
import { leesMeting, loopt, overlapt, waarde, MAX_METINGEN } from '../stekker.js';

const KEY = 'thuis:stekker', LAATST = 'thuis:stekker:laatst';
const ID = /^[\w-]{1,40}$/;
const VERS = 10 * 60000; // zo vaak bewaren we de gelezen stand
const TERUG = 6 * 3600000; // zo ver terug zoeken we de laatste stand, voor als de stekker al uit het stopcontact is

async function alle() {
  const flat = (await redis(['HGETALL', KEY])) || [], uit = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { uit.push(JSON.parse(flat[i])); } catch { /* kapotte regel overslaan */ }
  }
  return uit.sort((a, b) => b.start - a.start);
}

// Kwh-teller van de stekker nu. null = niet gekoppeld of even geen verbinding met de stekker zelf.
async function teller() {
  if (!haConfigured() || !loginRequired()) return { gekoppeld: false, kwh: null };
  try {
    const s = await haFetch(`/api/states/${toActual(await getMap(), STEKKER.kwh)}`);
    return { gekoppeld: true, kwh: waarde(s) };
  } catch (e) {
    if (e.haStatus === 404) return { gekoppeld: false, kwh: null };
    return { gekoppeld: null, kwh: null, fout: e.message };
  }
}

// De stand op een moment: de laatste echte waarde van de 6 uur ervoor.
async function standOp(t) {
  const id = toActual(await getMap(), STEKKER.kwh);
  const h = await haFetch(`/api/history/period/${new Date(t - TERUG).toISOString()}?end_time=${encodeURIComponent(new Date(t).toISOString())}&filter_entity_id=${encodeURIComponent(id)}&significant_changes_only=0`);
  const l = (h?.[0] || []).filter((s) => Date.parse(s.last_changed) <= t).map(waarde).filter((v) => v != null);
  return l.length ? l.at(-1) : null;
}

async function leesStand(gegeven, t, now) {
  if (gegeven != null && gegeven !== '') return Number(gegeven);
  const nu = await teller();
  let v = now - t < 2 * 60000 ? nu.kwh : null;
  if (v == null && nu.gekoppeld) v = await standOp(t).catch(() => null);
  if (v == null) throw new HttpError(409, 'Vul de stand van de stekker in');
  return v;
}

const goed = (x, now) => {
  const r = leesMeting(x, now);
  if (!r.ok) throw new HttpError(400, r.fout);
  return { ...r.v, id: x.id };
};

export default async function stekker(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const now = Date.now();
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      if (!loginRequired()) return res.status(200).json({ mode: 'demo' });
      const [metingen, nu, laatst] = await Promise.all([alle(), teller(), getJson(LAATST)]);
      const m = loopt(metingen);
      if (m && nu.kwh != null && nu.kwh >= m.begin) {
        if (laatst?.id !== m.id || now - laatst.op > VERS) await setJson(LAATST, { id: m.id, stand: nu.kwh, op: now });
      } else if (m && laatst?.id === m.id && laatst.op > Math.max(m.op ?? 0, m.start) && laatst.stand >= m.begin) Object.assign(m, { stand: laatst.stand, op: laatst.op });
      return res.status(200).json({ mode: 'live', metingen, ...nu });
    }
    requireControl(req);
    if (req.method === 'DELETE') {
      const id = String(req.query?.id || '');
      if (!ID.test(id)) throw new HttpError(400, 'Onbekende meting');
      await redis(['HDEL', KEY, id]);
      return res.status(200).json({ metingen: await alle() });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    let body;
    try {
      body = (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
    } catch {
      throw new HttpError(400, 'Onleesbaar verzoek');
    }
    const metingen = await alle(), nieuw = [];
    if (body.id) {
      const m = metingen.find((x) => x.id === body.id);
      if (!m) throw new HttpError(404, 'Deze meting bestaat niet meer');
      if (body.wijzig) {
        const w = body.wijzig, begin = { id: m.id, naam: w.naam, start: w.start, begin: w.begin, altijd: w.altijd ?? m.altijd };
        // Klaar: de stand hoort bij het einde. Loopt nog: de laatst ingevulde stand blijft staan, als die na het begin is.
        if (m.eind != null) nieuw.push(goed({ ...begin, eind: w.eind, stand: w.stand, op: w.eind }, now));
        else nieuw.push(goed({ ...begin, eind: null, ...(m.op > Number(w.start) ? { stand: m.stand, op: m.op } : {}) }, now));
      } else {
        if (m.eind != null) throw new HttpError(409, 'Deze meting is al klaar');
        nieuw.push(goed({ ...m, stand: await leesStand(body.stand, now, now), op: now, eind: body.stop ? now : null }, now));
      }
    } else {
      if (metingen.length >= MAX_METINGEN) throw new HttpError(409, `Er passen ${MAX_METINGEN} metingen in de app`);
      const start = Math.round(Number(body.start ?? now));
      goed({ naam: body.naam, start, begin: 0 }, now); // eerst naam en tijd, dan pas naar de stekker
      const begin = await leesStand(body.begin, start, now), oud = loopt(metingen);
      if (oud) {
        if (start <= oud.start) throw new HttpError(409, `${oud.naam} zat er toen nog niet in. Kies een latere tijd`);
        nieuw.push(goed({ ...oud, eind: start, stand: begin, op: start }, now));
      }
      nieuw.push(goed({ id: crypto.randomUUID(), naam: body.naam, start, begin, altijd: body.altijd }, now));
    }
    const samen = [...metingen.filter((x) => !nieuw.some((n) => n.id === x.id)), ...nieuw];
    for (const n of nieuw) {
      const x = overlapt(samen, n);
      if (x) throw new HttpError(409, `${x.naam} zat in die tijd in de stekker`);
    }
    await redis(['HSET', KEY, ...nieuw.flatMap((n) => [n.id, JSON.stringify(n)])]);
    return res.status(200).json({ metingen: samen.sort((a, b) => b.start - a.start) });
  } catch (err) {
    return sendError(res, err);
  }
}
