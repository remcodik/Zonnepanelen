// GET /api/enphase/cron — dagelijks aangeroepen door Vercel Cron (zie vercel.json).
// Ververst de tokens, zodat de refresh token (1 maand geldig) nooit verloopt,
// ook als niemand de app opent.
import { getAccessToken, sendError } from '../_lib/enphase.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Geen toegang' });
  }
  try {
    const tokens = await getAccessToken({ force: true });
    return res.status(200).json({
      ok: true,
      access_token_expires_at: new Date(tokens.expires_at).toISOString(),
    });
  } catch (err) {
    return sendError(res, err);
  }
}
