// GET /api/settings  — woonplaats + tarieven (openbaar leesbaar).
// POST /api/settings — opslaan, met pincode (env SETTINGS_PIN).
//   body: { pin, place: "Utrecht" | null, tariffs: [{from, stroom, terug, laad}] }
import { sendError, HttpError } from './_lib/enphase.js';
import { getSettings, saveSettings, cleanTariffs, geocode, checkPin } from './_lib/settings.js';
import { checkAccess } from './_lib/access.js';

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  try {
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ ...(await getSettings()), pin_set: Boolean(process.env.SETTINGS_PIN) });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      throw new HttpError(405, 'Alleen GET of POST');
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    await checkPin(body.pin);
    const current = await getSettings();
    const tariffs = cleanTariffs(body.tariffs ?? current.tariffs);
    let place = current.place;
    const wanted = (body.place ?? '').trim();
    if (!wanted) place = null;
    else if (!place || wanted.toLowerCase() !== place.name.toLowerCase()) place = await geocode(wanted.slice(0, 80));
    const saved = await saveSettings({ place, tariffs, updated_at: Date.now() });
    return res.status(200).json(saved);
  } catch (err) {
    return sendError(res, err);
  }
}
