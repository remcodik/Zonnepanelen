// GET /api/avond — dagelijks rond 19:00 NL (Vercel Cron, zie vercel.json; Hobby kan binnen het uur vallen).
// Afval: staat er morgen een bak op de kalender, dan één pushmelding via ntfy.
import { sendError } from './_lib/enphase.js';
import { remindTomorrow } from './_lib/afval.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Geen toegang' });
  try {
    let afval;
    try { afval = await remindTomorrow(); } catch (err) { afval = { sent: false, error: err.message }; }
    return res.status(200).json({ ok: true, afval });
  } catch (err) {
    return sendError(res, err);
  }
}
