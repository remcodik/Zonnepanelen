// GET /api/avond — dagelijks rond 19:00 NL (Vercel Cron, zie vercel.json; Hobby kan binnen het uur vallen).
// Afval: staat er morgen een bak op de kalender, dan één pushmelding via ntfy.
// Auto: slaap je vanaf morgen niet thuis, dan één melding hoe vol de auto vanavond moet.
import { sendError, getJson, setJson, nlDate } from './_lib/enphase.js';
import { remindTomorrow } from './_lib/afval.js';
import { autoMelding } from './_lib/logeer.js';
import { WEEK_DEFAULT } from './_lib/week.js';
import { WEEK_KEY } from './_lib/thuis/week.js';
import { nlTs } from './_lib/thuis/travel.js';
import { getRoute, travelFor } from './_lib/route.js';
import { notify } from './_lib/notify.js';

async function remindAuto() {
  const stored = await getJson(WEEK_KEY);
  if (!stored) return { sent: false, reason: 'geen werkweek' };
  const week = { ...WEEK_DEFAULT, ...stored.week };
  const route = process.env.GOOGLE_MAPS_API_KEY ? await getRoute() : {};
  const kmOf = async (date, dest) => (route.home ? (await travelFor(route, date, week.arrive, nlTs(date, week.arrive), dest.id))?.km : null);
  const m = await autoMelding(week, { today: nlDate(), kmOf });
  if (!m) return { sent: false, reason: 'morgen niet weg' };
  if ((await getJson('auto:melding')) === m.from) return { sent: false, reason: 'al gestuurd' };
  const out = await notify(m.title, m.body, { priority: 'default', tags: 'electric_plug', click: 'https://zonnepanelen-liard.vercel.app/thuis/#laden' });
  if (out.sent) await setJson('auto:melding', m.from);
  return out;
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Geen toegang' });
  try {
    let afval;
    try { afval = await remindTomorrow(); } catch (err) { afval = { sent: false, error: err.message }; }
    let auto;
    try { auto = await remindAuto(); } catch (err) { auto = { sent: false, error: err.message }; }
    return res.status(200).json({ ok: true, afval, auto });
  } catch (err) {
    return sendError(res, err);
  }
}
