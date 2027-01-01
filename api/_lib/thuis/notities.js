// /api/thuis/notities — wat er in huis veranderd is, voor de streepjes in de grafieken van stroom en gas. Alleen ingelogd.
//   GET                                      { notities: [{ id, date, tijd, tekst, bij? }] }, nieuwste eerst
//   POST { notities: [{ id?, date, tijd?, tekst, bij? }] }   toevoegen of (met id) wijzigen; wat er al staat komt er niet dubbel in
//   DELETE ?id=                              verwijderen
// Opslag: Redis-hash per notitie. De teksten zelf staan nooit in de code: de repo is openbaar.
import crypto from 'node:crypto';
import { redis, nlDate, sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl } from '../auth.js';
import { leesNotitie, opDatum, zelfde, MAX_NOTITIES } from '../notities.js';

const KEY = 'thuis:notities';

async function alle() {
  const flat = (await redis(['HGETALL', KEY])) || [], uit = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { uit.push(JSON.parse(flat[i])); } catch { /* kapotte regel overslaan */ }
  }
  return uit;
}

export default async function notities(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      return res.status(200).json({ notities: opDatum(await alle()) });
    }
    requireControl(req);
    if (req.method === 'DELETE') {
      const id = String(req.query?.id || '');
      if (!/^[\w-]{1,40}$/.test(id)) throw new HttpError(400, 'Onbekende notitie');
      await redis(['HDEL', KEY, id]);
      return res.status(200).json({ notities: opDatum(await alle()) });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      throw new HttpError(400, 'Onleesbaar verzoek');
    }
    const lijst = Array.isArray(body.notities) ? body.notities.slice(0, 20) : [];
    if (!lijst.length) throw new HttpError(400, 'Geen notitie');
    const by = new Map((await alle()).map((n) => [n.id, n])), velden = [];
    for (const x of lijst) {
      const r = leesNotitie(x, nlDate());
      if (!r.ok) throw new HttpError(400, r.fout);
      if (r.v.id && !by.has(r.v.id)) throw new HttpError(404, 'Deze notitie bestaat niet meer');
      if (!r.v.id && [...by.values()].some((n) => zelfde(n, r.v))) continue;
      const n = { ...r.v, id: r.v.id || crypto.randomUUID() };
      by.set(n.id, n);
      velden.push(n.id, JSON.stringify(n));
    }
    if (by.size > MAX_NOTITIES) throw new HttpError(409, `Er passen ${MAX_NOTITIES} notities in de app`);
    if (velden.length) await redis(['HSET', KEY, ...velden]);
    return res.status(200).json({ notities: opDatum([...by.values()]) });
  } catch (err) {
    return sendError(res, err);
  }
}
