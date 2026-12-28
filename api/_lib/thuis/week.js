// GET/POST /api/thuis/week — werkweek ook op de server, zodat de wekker (en later HA) hem kan lezen.
// GET  → { stored, at, week, wakeUrl }  (wakeUrl alleen ingelogd)
// POST { week, at } → bewaart (alleen ingelogd)
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed, wakeToken } from '../auth.js';
import { cleanWeek } from '../week.js';
import { stuurAutoMorgen } from '../automorgen.js';

export const WEEK_KEY = 'thuis:werkweek';

const origin = (req) => `https://${req.headers?.['x-forwarded-host'] || req.headers?.host || 'zonnepanelen-liard.vercel.app'}`;

export default async function week(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      const stored = await getJson(WEEK_KEY);
      const authed = loginRequired() && isAuthed(req);
      return res.status(200).json({ stored: Boolean(stored), at: stored?.at || 0, week: stored?.week || null, wakeUrl: authed ? `${origin(req)}/api/thuis/wake?t=${wakeToken()}` : null });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET of POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Opslaan op de server kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const at = Number.isFinite(body.at) ? Math.min(body.at, Date.now()) : Date.now();
    const clean = cleanWeek(body.week || {});
    await setJson(WEEK_KEY, { at, week: clean });
    await stuurAutoMorgen({ at, week: clean }); // Home Assistant weet dan meteen of de auto morgen moet rijden
    return res.status(200).json({ stored: true, at });
  } catch (err) {
    return sendError(res, err);
  }
}
