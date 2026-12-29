// GET /api/enphase/summary
// Geeft actuele productie terug, maximaal 1x per uur vers bij Enphase opgehaald.
import { getSummary, sendError } from '../_lib/enphase.js';
import { requireRead } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Alleen GET' });
  }
  if (!requireRead(req, res)) return;
  try {
    const summary = await getSummary();
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).json(summary);
  } catch (err) {
    return sendError(res, err);
  }
}
