// GET/POST /api/thuis/knoppen — eigen knoppen (max 12, elk max 8 stappen), eigen namen voor vaste knoppen en
// per scherm (Dag, Licht, Auto, Huis, Acties) de knoppen in volgorde (v 2). Oude opslag: pins/meer/tabs.
// Alleen ingelogd op te slaan; stappen komen uit een vaste lijst (geen vrije HA-aanroepen).
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';

const KEY = 'thuis:knoppen';
const HEX = /^#[0-9a-fA-F]{6}$/;
export const STEP_RE = /^(scene:[\w-]{1,40}|lampen-uit|tv-aan|tv-uit|roomba-start|roomba-dock|roomba-pauze|tv-stil|verwarm-aan|verwarm-uit|limiet-(80|100)|temp-(18|20|22|24)|laden-(direct|zon|goedkoop))$/;
const ID = (s, f) => String(s || '').replace(/[^\w-]/g, '').slice(0, 40) || f;
// Plek op een scherm: actie-id of scene:<id>.
const PLEK = (s) => String(s || '').replace(/[^\w:-]/g, '').slice(0, 48);
const MAX = { dag: 12, licht: 12, auto: 12, huis: 24, acties: 12 }; // eerste 4 in beeld, rest achter Meer. Acties is opgegaan in Huis (blijft voor oudere apps)

export function cleanKnoppen(body) {
  const list = Array.isArray(body?.knoppen) ? body.knoppen : [];
  const knoppen = list.slice(0, 12).map((k, i) => ({
    id: ID(k.id, `k${Date.now()}${i}`),
    label: String(k.label || 'Knop').trim().slice(0, 24) || 'Knop',
    color: HEX.test(k.color || '') ? k.color : '#5E9BFF',
    steps: [...new Set((Array.isArray(k.steps) ? k.steps : []).map(String).filter((s) => STEP_RE.test(s)))].slice(0, 8),
  }));
  const pins = [...new Set((Array.isArray(body?.pins) ? body.pins : []).map((p) => ID(p, '')).filter(Boolean))].slice(0, 4);
  const meer = [...new Set((Array.isArray(body?.meer) ? body.meer : []).map((p) => ID(p, '')).filter(Boolean))].slice(0, 40);
  const lijst = (l, n) => [...new Set((Array.isArray(l) ? l : []).map(PLEK).filter(Boolean))].slice(0, n);
  const ids = (l, n) => [...new Set((Array.isArray(l) ? l : []).map((p) => ID(p, '')).filter(Boolean))].slice(0, n);
  const t = body?.tabs || {};
  const tabs = { licht: ids(t.licht, 8), auto: ids(t.auto, 8), huis: ids(t.huis, 8) };
  const namen = {};
  for (const [k, v] of Object.entries(body?.namen || {}).slice(0, 40)) {
    const id = ID(k, ''), label = String(v || '').trim().slice(0, 24);
    if (id && label) namen[id] = label;
  }
  // Vanaf 24 dec: één lijst per scherm (v 2). Oude velden blijven geaccepteerd voor oudere apps.
  if (body?.v === 2) {
    const sc = body.schermen || {};
    return { v: 2, knoppen, namen, schermen: Object.fromEntries(Object.entries(MAX).map(([t, n]) => [t, lijst(sc[t], n)])) };
  }
  return { knoppen, pins, meer, tabs, namen };
}

export default async function knoppen(req, res) {
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      const stored = await getJson(KEY);
      return res.status(200).json({ stored: Boolean(stored), ...(stored || { knoppen: [], pins: [], meer: [] }) });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET of POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Opslaan op de server kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const clean = cleanKnoppen(body);
    await setJson(KEY, clean);
    return res.status(200).json({ stored: true, ...clean });
  } catch (err) {
    return sendError(res, err);
  }
}
