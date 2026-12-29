// GET /api/notify-test — stuurt een testmelding naar ntfy, max 1x per 10 min.
import { redis, sendError } from './_lib/enphase.js';
import { notify } from './_lib/notify.js';
import { requireRead } from './_lib/auth.js';

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  try {
    const ok = await redis(['SET', 'notify:test', '1', 'NX', 'EX', '600']);
    if (!ok) return res.status(429).json({ error: 'Net al een test gestuurd, probeer over 10 minuten.' });
    const r = await notify('Zonnepanelen: test', 'Meldingen werken. Je krijgt hier bericht als de panelen niets opleveren.', {
      priority: 'default',
      tags: 'sunny',
    });
    return res.status(r.sent ? 200 : 500).json(r);
  } catch (err) {
    return sendError(res, err);
  }
}
