// GET /api/thuis/roomba — op welke dagen de Roomba deze week (vanaf maandag) al zoog.
// Remco wil maximaal 3 keer per week; de app slaat "Ik ga weg" daarna over.
import { sendError, nlDate, addDays } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { DEVICES } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';
import { nlMidnightUtc } from '../nltime.js';

export default async function handler(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo' });
  try {
    const today = nlDate();
    const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
    const id = toActual(await getMap(), DEVICES.roomba.vacuum);
    const since = nlMidnightUtc(monday).toISOString();
    const now = new Date().toISOString();
    const hist = await haFetch(`/api/history/period/${since}?end_time=${encodeURIComponent(now)}&filter_entity_id=${encodeURIComponent(id)}&minimal_response&no_attributes`);
    const days = [...new Set((hist?.[0] || []).filter((x) => x.state === 'cleaning').map((x) => nlDate(new Date(x.last_changed))))];
    return res.status(200).json({ mode: 'live', days });
  } catch (err) {
    return sendError(res, err);
  }
}
