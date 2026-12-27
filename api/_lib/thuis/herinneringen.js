// GET  /api/thuis/herinneringen — open herinneringen uit de takenlijst in Home Assistant (TAKEN).
// POST /api/thuis/herinneringen { uid, klaar } — afvinken of weer openzetten.
// POST /api/thuis/herinneringen { uid, dag } — wel of niet op Dag tonen (geldt op iPhone en iPad).
// Privé: alleen ingelogd. Titels worden nooit opgeslagen of gelogd, alleen het kenmerk (uid)
// met de keuze voor Dag. De HA-app op de iPhone houdt de takenlijst gelijk met de lijst in Herinneringen.
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { TAKEN } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';

const MAX = 100;
const DAG = 'thuis:takendag', MAX_DAG = 300; // { uid: true | false }, oudste keuzes vallen eraf
const dienst = (naam, data, antwoord) => haFetch(`/api/services/todo/${naam}${antwoord ? '?return_response' : ''}`, { method: 'POST', body: JSON.stringify(data) });

export default async function herinneringen(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'POST') {
      requireControl(req);
      if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      if (typeof body.uid !== 'string' || !body.uid || body.uid.length > 200 || (typeof body.klaar !== 'boolean' && typeof body.dag !== 'boolean')) throw new HttpError(400, 'Onbekende herinnering');
      if (typeof body.dag === 'boolean') {
        const rest = Object.entries((await getJson(DAG)) || {}).filter(([k]) => k !== body.uid);
        await setJson(DAG, Object.fromEntries([...rest, [body.uid, body.dag]].slice(-MAX_DAG)));
        return res.status(200).json({ ok: true });
      }
      await dienst('update_item', { entity_id: toActual(await getMap(), TAKEN), item: body.uid, status: body.klaar ? 'completed' : 'needs_action' });
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'GET') throw new HttpError(405, 'Alleen GET of POST');
    if (!requireRead(req, res)) return;
    if (!haConfigured() || !loginRequired()) return res.status(200).json({ items: [] });
    const id = toActual(await getMap(), TAKEN);
    const keuze = getJson(DAG).catch(() => null); // zonder opslag gelden de standaardregels
    const r = await dienst('get_items', { entity_id: id, status: ['needs_action'] }, true);
    const items = (r?.service_response?.[id]?.items || []).slice(0, MAX)
      .map((x) => ({ uid: String(x.uid), titel: String(x.summary || '').slice(0, 200), due: x.due || null, notitie: x.description ? String(x.description).slice(0, 1000) : null }));
    return res.status(200).json({ items, dag: (await keuze) || {} });
  } catch (err) {
    return sendError(res, err);
  }
}
