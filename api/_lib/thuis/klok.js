// /api/thuis/klok — staat er echt een wekker aan in de iPhone-app Klok?
//   POST ?t=<wekkersleutel> { wekkers: "06:25 | Werk | nooit\n..." }  → bewaart de lijst + tijdstip
//   GET  (ingelogd) → { verdict, next, checkedAt, expected, lijst }, zie klokStatus
// Elke controle vervangt de vorige, ook een lege of onleesbare: een verwijderde wekker mag niet blijven staan.
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, isAuthed, wakeTokenValid } from '../auth.js';
import { parseWekkers, klokStatus } from '../klok.js';
import { nextWake } from './wake.js';

const KEY = 'thuis:klok';

// Tekst met wekkers, '' als er geen is, of null als het verzoek niet klopt.
// Opdrachten kan een leeg veld weglaten, dus {} betekent ook: geen wekker aan.
function bodyText(req) {
  let b;
  try {
    b = req.body; // Vercel gooit hier zelf een fout bij kapotte JSON
    if (typeof b === 'string' && b.trim().startsWith('{')) b = JSON.parse(b);
  } catch { return null; }
  if (b && typeof b === 'object' && !Array.isArray(b)) {
    if (!('wekkers' in b) && Object.keys(b).length) return null;
    b = b.wekkers;
  }
  return Array.isArray(b) ? b.join('\n') : String(b ?? '');
}

export default async function klok(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      if (!wakeTokenValid(req.query?.t) && !isAuthed(req)) throw new HttpError(401, 'Sleutel klopt niet');
      const text = bodyText(req);
      const alarms = text === null ? null : parseWekkers(text);
      await setJson(KEY, { at: Date.now(), alarms });
      if (!alarms) throw new HttpError(400, 'Geen tijden gevonden in de lijst');
      return res.status(200).json({ ok: true, wekkers: alarms.length });
    }
    if (req.method !== 'GET') throw new HttpError(405, 'Alleen GET of POST');
    if (!requireRead(req, res)) return;
    const now = Date.now();
    const [stored, plan] = await Promise.all([getJson(KEY), nextWake(now)]);
    return res.status(200).json({
      ...klokStatus(stored, plan.wake ? { hm: plan.wake, date: plan.date } : null, now),
      lijst: stored?.alarms?.map(({ hm, label, ruw }) => ({ hm, label, ruw })) ?? null,
    });
  } catch (err) {
    return sendError(res, err);
  }
}
