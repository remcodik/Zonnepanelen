// GET/POST /api/thuis/scenes — lichtscènes, alleen ingelogd op te slaan.
// De lijst bevat eigen scènes (met lights) én aanpassingen op de vaste scènes uit thuis-config
// (zelfde id als de vaste scène; lights leeg = de standaardstand). Volgorde van de lijst = volgorde
// in de app. fav = bovenaan Licht, verborgen = vaste scène niet tonen (terug te zetten).
import { getJson, setJson, sendError, HttpError } from '../enphase.js';
import { requireRead, loginRequired, isAuthed } from '../auth.js';
import { LAMPS, SCENES } from '../thuis-config.js';

const KEY = 'thuis:scenes';
const ENTS = new Set(LAMPS.flatMap((l) => l.entities));
const HEX = /^#[0-9a-fA-F]{6}$/;
const VAST = new Set(SCENES.map((s) => s.id));
const BASIS = Object.fromEntries(SCENES.map((s) => [s.id, s]));

export function cleanScenes(list) {
  if (!Array.isArray(list)) throw new HttpError(400, 'scenes moet een lijst zijn');
  const seen = new Set();
  return list.slice(0, 24).map((s) => {
    const lights = {};
    for (const [e, v] of Object.entries(s.lights || {})) {
      if (!ENTS.has(e)) continue;
      if (!v?.on) { lights[e] = { on: false }; continue; }
      const bri = Math.max(1, Math.min(100, Math.round(Number(v.bri) || 100)));
      if (v.kelvin) lights[e] = { on: true, bri, kelvin: Math.max(2000, Math.min(6500, Math.round(Number(v.kelvin)))) };
      else lights[e] = { on: true, bri, c: HEX.test(v.c || '') ? v.c : '#FFC98A' };
    }
    const id = String(s.id || '').replace(/[^\w-]/g, '').slice(0, 40) || `s${Date.now()}`;
    const b = BASIS[id] || { label: 'Scène', dot: '#FFB866' };
    const out = { id, label: String(s.label || b.label).trim().slice(0, 24) || b.label, dot: HEX.test(s.dot || '') ? s.dot : b.dot, lights };
    if (typeof s.fav === 'boolean') out.fav = s.fav;
    if (VAST.has(id) && s.verborgen === true) out.verborgen = true;
    return out;
  }).filter((s) => !seen.has(s.id) && seen.add(s.id) && (VAST.has(s.id) || Object.keys(s.lights).length));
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
