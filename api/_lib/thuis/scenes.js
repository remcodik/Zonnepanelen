// GET/POST /api/thuis/scenes — eigen lichtscènes (max 12), alleen ingelogd op te slaan.
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { LAMPS } from '../thuis-config.js';

const KEY = 'thuis:scenes';
const ENTS = new Set(LAMPS.flatMap((l) => l.entities));
const HEX = /^#[0-9a-fA-F]{6}$/;

export function cleanScenes(list) {
  if (!Array.isArray(list)) throw new HttpError(400, 'scenes moet een lijst zijn');
  return list.slice(0, 12).map((s) => {
    const lights = {};
    for (const [e, v] of Object.entries(s.lights || {})) {
      if (!ENTS.has(e)) continue;
      if (!v?.on) { lights[e] = { on: false }; continue; }
      const bri = Math.max(1, Math.min(100, Math.round(Number(v.bri) || 100)));
      if (v.kelvin) lights[e] = { on: true, bri, kelvin: Math.max(2000, Math.min(6500, Math.round(Number(v.kelvin)))) };
      else lights[e] = { on: true, bri, c: HEX.test(v.c || '') ? v.c : '#FFC98A' };
    }
    return { id: String(s.id || '').replace(/[^\w-]/g, '').slice(0, 40) || `s${Date.now()}`, label: String(s.label || 'Scène').slice(0, 24), dot: HEX.test(s.dot || '') ? s.dot : '#FFB866', lights };
  });
}

export default async function scenes(req, res) {
  try {
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      const stored = await getJson(KEY);
      return res.status(200).json({ stored: Boolean(stored), scenes: stored || [] });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET of POST');
    if (!loginRequired() || !isAuthed(req)) throw new HttpError(403, 'Opslaan op de server kan alleen ingelogd');
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const clean = cleanScenes(body.scenes);
    await setJson(KEY, clean);
    return res.status(200).json({ stored: true, scenes: clean });
  } catch (err) {
    return sendError(res, err);
  }
}
