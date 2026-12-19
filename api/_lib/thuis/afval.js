// GET /api/thuis/afval — volgende ophaaldag + komende per soort (Lingewaard). Ingelogd lezen.
import { sendError, HttpError } from '../enphase.js';
import { requireRead } from '../auth.js';
import { getAfval, summarize } from '../afval.js';

export default async function afval(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!requireRead(req, res)) return;
    const a = await getAfval();
    if (a.none) return res.status(200).json({ none: true, reason: a.reason });
    return res.status(200).json({ at: a.at, stale: Boolean(a.stale), ...summarize(a.items) });
  } catch (err) {
    return sendError(res, err instanceof HttpError ? err : new HttpError(502, 'Afvalkalender ophalen mislukt'));
  }
}
