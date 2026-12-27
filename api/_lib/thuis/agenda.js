// GET  /api/thuis/agenda — afspraken van vandaag en de 13 dagen erna uit Google Agenda. Alleen ingelogd.
// POST /api/thuis/agenda { title, hidden } — een titel wel of niet op het hoofdscherm tonen.
import { sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { agendaConfigured, getAgenda, getHidden, setHidden, sleutel } from '../agenda.js';

export default async function agenda(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'POST') {
      requireControl(req);
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      await setHidden(body.title, Boolean(body.hidden));
      return res.status(200).json({ ok: true });
    }
    if (!requireRead(req, res)) return;
    // Zonder inlog is de app voor iedereen leesbaar: dan nooit afspraken tonen.
    if (!loginRequired() && !process.env.APP_ACCESS_KEY) return res.status(200).json({ none: true, reason: 'Zet eerst APP_PASSWORD in Vercel' });
    if (!agendaConfigured()) return res.status(200).json({ none: true, reason: 'AGENDA_ICAL_URL staat nog niet in Vercel' });
    const [a, hidden] = await Promise.all([getAgenda(), getHidden().catch(() => [])]);
    const weg = new Set(hidden);
    return res.status(200).json({
      at: a.at, stale: Boolean(a.stale), warning: a.warning || null,
      items: a.items.map((x) => ({ ...x, hidden: weg.has(sleutel(x.title)) })),
    });
  } catch (err) {
    return sendError(res, err instanceof HttpError ? err : new HttpError(502, 'Agenda ophalen mislukt'));
  }
}
