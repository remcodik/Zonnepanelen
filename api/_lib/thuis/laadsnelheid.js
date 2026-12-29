// GET /api/thuis/laadsnelheid — hoe snel de auto bij de laatste laadbeurt thuis laadde, voor het laadadvies.
// Geeft { mode, kw, start, end }; kw = null zolang er geen beurt gemeten is.
// Home Assistant ruimt de 5-minutencijfers na 10 dagen op, dus de laatste uitkomst blijft in Redis staan.
import { getJson, setJson, sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured } from '../ha.js';
import { BEWAAR } from '../beurten.js';
import { laatsteSnelheid } from '../laadsnelheid.js';
import { vermogen5 } from './dag.js';

const KEY = 'thuis:laadsnelheid';
const SLOT = 300000;
const OPNIEUW = 10 * 60000; // niet vaker dan dit bij Home Assistant vragen
const NIETS = { kw: null, start: null, end: null };

export default async function laadsnelheid(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo', ...NIETS });
  try {
    const now = Date.now(), oud = await getJson(KEY);
    let uit = oud || NIETS;
    if (!oud || now - oud.at > OPNIEUW) {
      try {
        // Vanaf het begin van de vorige beurt: die kan nog doorlopen.
        const van = Math.floor(Math.max(now - BEWAAR, oud?.start || 0) / SLOT) * SLOT;
        uit = laatsteSnelheid((await vermogen5(van, now)).auto, van) || uit;
        await setJson(KEY, { kw: uit.kw, start: uit.start, end: uit.end, at: now });
      } catch (err) {
        if (!oud) throw err; // Home Assistant even weg: verder met de vorige uitkomst
      }
    }
    return res.status(200).json({ mode: 'live', kw: uit.kw, start: uit.start, end: uit.end });
  } catch (err) {
    return sendError(res, err);
  }
}
