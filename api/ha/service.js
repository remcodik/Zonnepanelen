// POST /api/ha/service — iets schakelen in Home Assistant.
// body: { domain, service, entity_id: string | string[], data? }
// Alleen als APP_ACCESS_KEY gezet is (anders kan iedereen met de link je
// lampen bedienen) en alleen voor entiteiten/acties uit thuis-config.js.
import { sendError, HttpError } from '../_lib/enphase.js';
import { checkAccess } from '../_lib/access.js';
import { haConfigured, callService } from '../_lib/ha.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new HttpError(405, 'Alleen POST');
    }
    if (!process.env.APP_ACCESS_KEY) throw new HttpError(403, 'Schakelen staat uit: zet eerst APP_ACCESS_KEY in Vercel');
    if (!checkAccess(req, res)) return;
    if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    await callService(String(body.domain || ''), String(body.service || ''), body.entity_id, body.data || {});
    return res.status(200).json({ ok: true });
  } catch (err) {
    return sendError(res, err);
  }
}
