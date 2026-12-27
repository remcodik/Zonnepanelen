// GET /api/thuis/verbruik — verbruik per dag en per uur, gesplitst in huis en auto, plus gas en
// buitentemperatuur. Bron: uurstatistieken van Home Assistant (_lib/uren.js), rekenwerk in _lib/verbruik.js.
// Geeft { mode: 'live', dagen, profiel, uren, sinds, tot, gas } of { mode: 'demo' } zonder Home Assistant.
import { getJson, sendError } from '../enphase.js';
import { requireRead, loginRequired } from '../auth.js';
import { haConfigured } from '../ha.js';
import { getSettings } from '../settings.js';
import { haUren } from '../uren.js';
import { splits, samenvatting, gasOverzicht } from '../verbruik.js';
import { dagTemperaturen } from '../temperatuur.js';

const MAANDEN = 25; // twee jaar, voor vergelijken met vorig jaar

export default async function verbruik(req, res) {
  if (!requireRead(req, res)) return;
  res.setHeader('Cache-Control', 'no-store');
  if (!haConfigured() || !loginRequired()) return res.status(200).json({ mode: 'demo' });
  try {
    const now = Date.now();
    const [uren, sessions, { place }] = await Promise.all([haUren(MAANDEN, now), getJson('thuis:sessions'), getSettings()]);
    const temp = await dagTemperaturen(place).catch(() => ({}));
    const s = samenvatting(splits(uren, sessions || []), now);
    const gas = gasOverzicht(uren, now), metTemp = (d) => ({ ...d, temp: temp[d.date] ?? null });
    const m3 = Object.fromEntries((gas?.dagen || []).map((d) => [d.date, d.m3])); // dagtotaal ook na een storing
    return res.status(200).json({ mode: 'live', ...s, dagen: s.dagen.map((d) => metTemp({ ...d, gas: m3[d.date] ?? null })), gas: gas && { ...gas, dagen: gas.dagen.map(metTemp) } });
  } catch (err) {
    return sendError(res, err);
  }
}
