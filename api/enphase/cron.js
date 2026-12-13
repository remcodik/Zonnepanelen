// GET /api/enphase/cron — dagelijks aangeroepen door Vercel Cron (zie vercel.json).
// 1. Ververst de tokens, zodat de refresh token (1 maand geldig) nooit verloopt.
// 2. Slaat de dagproductie van gisteren (en eerdere dagen) op in Redis.
// 3. Stuurt een pushmelding bij een verdacht lage dag of een stille Envoy.
import { getAccessToken, syncDaily, sendError } from '../_lib/enphase.js';
import { runAlerts } from '../_lib/alerts.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Geen toegang' });
  }
  try {
    const tokens = await getAccessToken({ force: true });
    let daily;
    try {
      daily = await syncDaily();
    } catch (err) {
      // Tokens zijn wel ververst; historie probeert het later opnieuw.
      daily = { synced: false, error: err.message };
    }
    let alerts;
    try {
      alerts = await runAlerts();
    } catch (err) {
      alerts = { error: err.message };
    }
    return res.status(200).json({
      ok: true,
      access_token_expires_at: new Date(tokens.expires_at).toISOString(),
      daily,
      alerts,
    });
  } catch (err) {
    return sendError(res, err);
  }
}
