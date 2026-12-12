// GET /api/enphase/summary
// Geeft actuele productie terug, maximaal 1x per uur vers bij Enphase opgehaald.
// Optioneel afgeschermd met APP_ACCESS_KEY (header x-app-key of ?key=).
import { getSummary, sendError } from '../_lib/enphase.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Alleen GET' });
  }
  const required = process.env.APP_ACCESS_KEY;
  if (required) {
    const given = req.headers['x-app-key'] || req.query?.key;
    if (given !== required) return res.status(401).json({ error: 'Geen toegang' });
  }
  try {
    const summary = await getSummary();
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).json(summary);
  } catch (err) {
    return sendError(res, err);
  }
}
