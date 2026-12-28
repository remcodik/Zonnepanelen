// POST /api/thuis/regels { id, over } — een slimme regel alleen vandaag overslaan (over: true) of toch weer
// laten gelden (false). Alleen ingelogd. Antwoord pas ok als Home Assistant het heeft aangenomen.
import { getJson, setJson, sendError, HttpError, nlDate } from '../enphase.js';
import { loginRequired, isAuthed } from '../auth.js';
import { OVER_KEY, stuurAutoMorgen } from '../automorgen.js';
import { RULES } from '../thuis-config.js';

export default async function regels(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Dit kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (!RULES.some((r) => r.id === body.id && !r.nog)) throw new HttpError(400, 'Onbekende regel');
    const date = nlDate(), oud = await getJson(OVER_KEY);
    const ids = new Set(oud?.date === date ? oud.ids : []);
    if (body.over) ids.add(body.id); else ids.delete(body.id);
    await setJson(OVER_KEY, { date, ids: [...ids] });
    const r = await stuurAutoMorgen();
    if (!r.sent) {
      await setJson(OVER_KEY, oud || { date, ids: [] });
      throw new HttpError(502, `Niet gelukt: ${r.reason || 'Home Assistant is niet bereikbaar'}`);
    }
    return res.status(200).json({ value: r.value });
  } catch (err) {
    return sendError(res, err);
  }
}
