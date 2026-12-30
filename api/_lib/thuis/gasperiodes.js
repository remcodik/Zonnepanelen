// /api/thuis/gasperiodes — gas over meerdere dagen, overgenomen uit een andere app, van voor Home Assistant mat.
// Alleen voor de vergelijking voor en na een wijziging (_lib/voorna.js). Alleen ingelogd; de cijfers staan nooit in de code.
//   GET                                                { periodes: [{ van, tot, vanaf, m3, temps: { datum: °C } }] }
//   POST { periodes: [{ van, tot, vanaf?, m3 }] }      toevoegen; dezelfde dagen opnieuw = vervangen
//   DELETE ?van=                                       verwijderen
import { redis, nlDate, sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl } from '../auth.js';
import { getSettings } from '../settings.js';
import { dagTemperaturen } from '../temperatuur.js';
import { leesPeriode, dagenVan, raakt } from '../voorna.js';

const KEY = 'thuis:gasperiodes', MAX = 60;

async function alle() {
  const flat = (await redis(['HGETALL', KEY])) || [], uit = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { uit.push(JSON.parse(flat[i])); } catch { /* kapotte regel overslaan */ }
  }
  return uit.sort((a, b) => (a.van < b.van ? -1 : 1));
}

async function antwoord(res) {
  const lijst = await alle();
  const temp = lijst.length ? await dagTemperaturen((await getSettings()).place).catch(() => ({})) : {};
  return res.status(200).json({ periodes: lijst.map((p) => ({ ...p, temps: Object.fromEntries(dagenVan(p).map((d) => [d, temp[d] ?? null])) })) });
}

export default async function gasperiodes(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      return await antwoord(res);
    }
    requireControl(req);
    if (req.method === 'DELETE') {
      const van = String(req.query?.van || '');
      if (!/^\d{4}-\d\d-\d\d$/.test(van)) throw new HttpError(400, 'Onbekende meting');
      await redis(['HDEL', KEY, van]);
      return await antwoord(res);
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    } catch {
      throw new HttpError(400, 'Onleesbaar verzoek');
    }
    const nieuw = Array.isArray(body.periodes) ? body.periodes.slice(0, 20) : [];
    if (!nieuw.length) throw new HttpError(400, 'Geen meting');
    let lijst = await alle();
    const velden = [];
    for (const x of nieuw) {
      const r = leesPeriode(x, nlDate());
      if (!r.ok) throw new HttpError(400, r.fout);
      lijst = lijst.filter((p) => p.van !== r.v.van || p.tot !== r.v.tot);
      if (lijst.some((p) => raakt(p, r.v))) throw new HttpError(409, 'Over deze dagen staat al een meting');
      lijst.push(r.v);
      velden.push(r.v.van, JSON.stringify(r.v));
    }
    if (lijst.length > MAX) throw new HttpError(409, `Er passen ${MAX} metingen in de app`);
    await redis(['HSET', KEY, ...velden]);
    return await antwoord(res);
  } catch (err) {
    return sendError(res, err);
  }
}
