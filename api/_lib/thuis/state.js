// GET /api/thuis/state — live toestand uit Home Assistant (alleen entiteiten uit
// api/_lib/thuis-config.js). Zonder HA_URL/HA_TOKEN: { mode: 'demo' }.
import { sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, getStates, HA_MIN, haLeegTekst } from '../ha.js';
import { vulAutoMorgen } from '../automorgen.js';
import { haBase } from '../ha-net.js';
import { metAutoThuis } from '../autothuis.js';

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured()) return res.status(200).json({ mode: 'demo' });
  // Huisdata (aanwezigheid, auto-locatie, lampen) nooit zonder inlog.
  if (!loginRequired()) return res.status(200).json({ mode: 'demo', reason: 'Zet eerst APP_PASSWORD in Vercel' });
  try {
    const { states, tracker, devices, total, bruikbaar } = await getStates();
    if (total < HA_MIN || bruikbaar < 3) return res.status(200).json({ mode: 'fout', leeg: true, error: haLeegTekst(total) });
    await vulAutoMorgen(states);
    return res.status(200).json({ mode: 'live', states: await metAutoThuis(states, tracker), devices, haUrl: haBase(), fetched_at: Date.now() });
  } catch (err) {
    return sendError(res, err);
  }
}
