// GET /api/enphase/history
// Dagproductie per NL-datum uit Redis. Vult zichzelf aan als gisteren nog
// ontbreekt (max 1 Enphase-call per 3 uur), zodat de historie er ook staat
// voordat de nachtelijke cron heeft gedraaid.
import { getDaily, syncDaily, sendError } from '../_lib/enphase.js';
import { checkAccess } from '../_lib/access.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Alleen GET' });
  }
  if (!checkAccess(req, res)) return;
  try {
    let warning = null;
    try {
      await syncDaily();
    } catch (err) {
      warning = `Historie bijwerken mislukt: ${err.message}`;
    }
    const daily = await getDaily();
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).json({ ...daily, warning });
  } catch (err) {
    return sendError(res, err);
  }
}
