// GET /api/avond — dagelijks rond 19:00 NL (Vercel Cron, zie vercel.json; Hobby kan binnen het uur vallen).
// Afval: staat er morgen een bak op de kalender, dan één pushmelding via ntfy.
// Auto: hoeveel km hij morgen moet kunnen, naar Home Assistant (regel "auto moet nog laden").
import { sendError } from './_lib/enphase.js';
import { remindTomorrow } from './_lib/afval.js';
import { stuurAutoMorgen } from './_lib/automorgen.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Geen toegang' });
  try {
    let afval;
    try { afval = await remindTomorrow(); } catch (err) { afval = { sent: false, error: err.message }; }
    const auto = await stuurAutoMorgen(undefined, { pogingen: 2 });
    return res.status(200).json({ ok: true, afval, auto });
  } catch (err) {
    return sendError(res, err);
  }
}
