// GET /api/ha/state — live toestand uit Home Assistant (alleen entiteiten uit
// api/_lib/thuis-config.js). Zonder HA_URL/HA_TOKEN: { mode: 'demo' }.
import { sendError } from '../_lib/enphase.js';
import { checkAccess } from '../_lib/access.js';
import { haConfigured, getStates } from '../_lib/ha.js';

export default async function handler(req, res) {
  if (!checkAccess(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured()) return res.status(200).json({ mode: 'demo' });
  try {
    return res.status(200).json({ mode: 'live', states: await getStates(), fetched_at: Date.now() });
  } catch (err) {
    return sendError(res, err);
  }
}
