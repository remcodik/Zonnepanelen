// POST /api/thuis/service — iets schakelen in Home Assistant.
// body: { domain, service, entity_id: string | string[], data? }
// Alleen ingelogd (APP_PASSWORD) of met APP_ACCESS_KEY, en alleen voor
// entiteiten/acties uit thuis-config.js.
import { sendError, HttpError } from '../enphase.js';
import { requireControl } from '../auth.js';
import { haConfigured, callService } from '../ha.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new HttpError(405, 'Alleen POST');
    }
    requireControl(req);
    if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const wat = `${body.domain}.${body.service} ${[].concat(body.entity_id).join(',')} ${JSON.stringify(body.data || {})}`;
    try {
      await callService(String(body.domain || ''), String(body.service || ''), body.entity_id, body.data || {});
    } catch (e) {
      console.error(`[service] mislukt: ${wat}: ${e.message}`); // Vercel-logs (1 uur bewaard): waarom een knop niets deed
      throw e;
    }
    console.log(`[service] ok: ${wat}`);
    return res.status(200).json({ ok: true });
  } catch (err) {
    return sendError(res, err);
  }
}
