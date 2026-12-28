// GET/POST /api/thuis/doelen — eigen verbruiksdoelen: huis (kWh per dag, zonder auto), sluip (W altijd aan), gas (m³ per jaar).
// GET  → { huis, sluip, gas }  (null = geen doel), met inlog-eis alleen ingelogd
// POST { huis, sluip, gas } → bewaart (alleen ingelogd)
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { DOELEN, leesDoel } from '../doelen.js';

const KEY = 'thuis:doelen';
const LEEG = { huis: null, sluip: null, gas: null };

export default async function doelen(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      return res.status(200).json({ ...LEEG, ...(await getJson(KEY)) });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET of POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Doelen opslaan kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const uit = {};
    for (const veld of Object.keys(DOELEN)) {
      const r = leesDoel(veld, body[veld]);
      if (!r.ok) throw new HttpError(400, r.fout);
      uit[veld] = r.v;
    }
    await setJson(KEY, uit);
    return res.status(200).json(uit);
  } catch (err) {
    return sendError(res, err);
  }
}
