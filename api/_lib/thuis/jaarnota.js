// GET/POST /api/thuis/jaarnota — afname en teruglevering (kWh) van de jaarafrekening over 2026, het laatste jaar met salderen.
// GET  → { af, terug }  (null = niet ingevuld), met inlog-eis alleen ingelogd
// POST dezelfde velden → bewaart (alleen ingelogd)
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { leesKwh } from '../jaarnota.js';

const KEY = 'thuis:jaarnota';

export default async function jaarnota(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      return res.status(200).json({ af: null, terug: null, ...(await getJson(KEY)) });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET of POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Opslaan kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const af = leesKwh(body.af), terug = leesKwh(body.terug);
    if (!af.ok || !terug.ok) throw new HttpError(400, af.fout || terug.fout);
    await setJson(KEY, { af: af.v, terug: terug.v });
    return res.status(200).json({ af: af.v, terug: terug.v });
  } catch (err) {
    return sendError(res, err);
  }
}
