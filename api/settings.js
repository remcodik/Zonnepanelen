// GET /api/settings  — woonplaats + tarieven (openbaar leesbaar).
// POST /api/settings — opslaan, alleen ingelogd (zonder APP_PASSWORD kan opslaan niet).
//   body: { place: "Utrecht" | null, tariffs: [{from, stroom, terug, kost, laad, gas,
//           vast, net, gasVast, gasNet, korting}], home? }
// Het thuisadres wordt alleen opgeslagen, nooit teruggegeven (GET toont alleen of ze er zijn).
// GET geeft ook `current`: het tarief dat vandaag geldt (voor Home Assistant).
import { sendError, HttpError } from './_lib/enphase.js';
import { getSettings, saveSettings, cleanTariffs, geocode, currentTariff } from './_lib/settings.js';
import { loginRequired, isAuthed } from './_lib/auth.js';
import { checkAccess } from './_lib/access.js';
import { saveRoute, routeStatus } from './_lib/route.js';

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      const s = await getSettings();
      return res.status(200).json({ ...s, current: currentTariff(s.tariffs), route: await routeStatus() });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      throw new HttpError(405, 'Alleen GET of POST');
    }
    if (!loginRequired()) throw new HttpError(403, 'Opslaan staat uit: zet eerst APP_PASSWORD in Vercel');
    if (!isAuthed(req)) return res.status(401).json({ error: 'Niet ingelogd', login: true });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const current = await getSettings();
    const tariffs = cleanTariffs(body.tariffs ?? current.tariffs);
    let place = current.place;
    const wanted = (body.place ?? '').trim();
    if (!wanted) place = null;
    else if (!place || wanted.toLowerCase() !== place.name.toLowerCase()) place = await geocode(wanted.slice(0, 80));
    const saved = await saveSettings({ place, tariffs, updated_at: Date.now() });
    const route = await saveRoute({ home: body.home });
    return res.status(200).json({ ...saved, route: { ...route, google: Boolean(process.env.GOOGLE_MAPS_API_KEY) } });
  } catch (err) {
    return sendError(res, err);
  }
}
