// GET/POST /api/thuis/doelen — eigen verbruiksdoelen: huis (kWh per dag, zonder auto), sluip (W altijd aan), gas (m³ per jaar).
// warm is geen doel maar het gas van een zomermaand (m³), om warm water en verwarming te verdelen.
// Daarnaast woning en bouw: met welke woning het CBS-gemiddelde voor één persoon vergelijkt (api/_lib/gemiddelde.js).
// GET  → { huis, sluip, gas, warm, woning, bouw }  (null = niet gekozen), met inlog-eis alleen ingelogd
// POST dezelfde velden → bewaart (alleen ingelogd)
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { DOELEN, leesDoel } from '../doelen.js';
import { BOUW, WONING } from '../gemiddelde.js';

const KEY = 'thuis:doelen';
const LEEG = { huis: null, sluip: null, gas: null, warm: null, woning: null, bouw: null };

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
    const uit = {}, oud = (await getJson(KEY)) || {};
    for (const veld of Object.keys(DOELEN)) {
      if (!Object.hasOwn(body, veld)) { uit[veld] = oud[veld] ?? null; continue; } // een oudere versie van de app kent dit veld nog niet
      const r = leesDoel(veld, body[veld]);
      if (!r.ok) throw new HttpError(400, r.fout);
      uit[veld] = r.v;
    }
    uit.woning = Object.hasOwn(WONING, body.woning) ? body.woning : null;
    uit.bouw = Object.hasOwn(BOUW, body.bouw) ? String(body.bouw) : null;
    await setJson(KEY, uit);
    return res.status(200).json(uit);
  } catch (err) {
    return sendError(res, err);
  }
}
