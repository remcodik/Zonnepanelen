// GET /api/thuis/deurbel?f=20261217-071502.jpg — één deurbelfoto uit Home Assistant
// (/media/deurbel, gemaakt door packages/deurbel.yaml). De lijst met foto's komt
// mee in /api/thuis/state (sensor.deurbel, Folder-integratie). Alleen ingelogd.
import { sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured } from '../ha.js';

const NAME = /^[\w-]{1,60}\.jpg$/;

export default async function deurbel(req, res) {
  if (!requireRead(req, res)) return;
  try {
    if (!haConfigured()) throw new HttpError(404, 'Home Assistant is nog niet gekoppeld');
    if (!loginRequired()) throw new HttpError(403, 'Zet eerst APP_PASSWORD in Vercel');
    const f = String(req.query?.f || '');
    if (!NAME.test(f)) throw new HttpError(400, 'Onbekende foto');
    const base = process.env.HA_URL.replace(/\/+$/, '');
    let r;
    try {
      r = await fetch(`${base}/media/local/deurbel/${f}`, { headers: { Authorization: `Bearer ${process.env.HA_TOKEN}` }, signal: AbortSignal.timeout(8000) });
    } catch {
      throw new HttpError(502, 'Home Assistant niet bereikbaar');
    }
    if (!r.ok) throw new HttpError(r.status === 404 ? 404 : 502, `Foto niet gevonden (HA status ${r.status})`);
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400'); // foto's veranderen niet
    return res.status(200).end(buf);
  } catch (err) {
    return sendError(res, err);
  }
}
