// GET  /api/thuis/check — aansluit-checklist: per bron wat er staat en wat nog mist.
// POST /api/thuis/check { canon, actual } of { maps: [{ canon, actual }] } — koppel app-namen aan echte HA-entities.
import { sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { haConfigured, haFetch, koppelVanzelf, HA_MIN, haLeegTekst } from '../ha.js';
import { sourceGroups, allEntities, HINTS, MATCH, COMPUTED, firstWord, carWord } from '../thuis-config.js';
import { getMap, setMappings, toActual } from '../entitymap.js';
import { getRoute } from '../route.js';
import { getSettings } from '../settings.js';
import { agendaConfigured } from '../agenda.js';

const env = (k) => Boolean(process.env[k]);
const STOP = new Set(['hue', 'light', 'lamp', 'sensor', 'switch', 'the', 'de', 'het']);
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

// Precies één zekere treffer: die mag met één tik gekoppeld worden.
const sureOf = (c) => (c[0]?.sure && !c[1]?.sure ? c[0].id : null);

// Beste kandidaten uit HA: zelfde domein, meeste overlap met naam en label.
export function candidates(all, canon, label, taken) {
  const dom = canon.split('.')[0];
  const want = new Set([...words(canon.split('.')[1]), ...words(label)]);
  const match = MATCH[canon];
  const car = match && carWord(all);
  return all
    .filter((s) => s.entity_id.startsWith(`${dom}.`) && !taken.has(s.entity_id) && (!match || (car && firstWord(s) === car)))
    .map((s) => {
      const have = [...words(s.entity_id.split('.')[1]), ...words(s.attributes?.friendly_name)];
      const score = have.reduce((n, w) => n + (want.has(w) ? 2 : [...want].some((x) => x.length > 3 && (w.includes(x) || x.includes(w))) ? 1 : 0), 0)
        + (HINTS[canon]?.test(s.entity_id) || HINTS[canon]?.test(s.attributes?.friendly_name || '') ? 100 : 0)
        + (match ? (match(s) ? 100 : 1) : 0);
      return { id: s.entity_id, name: s.attributes?.friendly_name || '', score, sure: score >= 100 };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export default async function check(req, res) {
  try {
    if (req.method === 'POST') {
      requireControl(req);
      if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const maps = (Array.isArray(body.maps) ? body.maps : [body]).slice(0, 60).map((m) => ({ canon: String(m?.canon || ''), actual: m?.actual ? String(m.actual) : null }));
      const known = allEntities();
      if (!maps.length || maps.some((m) => !known.has(m.canon))) throw new HttpError(400, 'Onbekende naam');
      if (maps.some((m) => m.actual && !m.actual.startsWith(`${m.canon.split('.')[0]}.`))) throw new HttpError(400, 'Ander soort entity');
      if (maps.some((m) => m.actual)) {
        const have = new Set((await haFetch('/api/states')).map((s) => s.entity_id));
        if (maps.some((m) => m.actual && !have.has(m.actual))) throw new HttpError(400, 'Die entity bestaat niet in HA');
      }
      await setMappings(maps);
      return res.status(200).json({ ok: true });
    }
    if (!requireRead(req, res)) return;
    res.setHeader('Cache-Control', 'no-store');
    const [route, settings, bekend] = await Promise.all([getRoute(), getSettings(), getMap()]);
    const t = settings.tariffs || [];
    const steps = [
      { key: 'login', label: 'Inloggen', ok: loginRequired(), how: 'Vercel > Settings > Environment Variables (Production): APP_PASSWORD, daarna opnieuw deployen.' },
      { key: 'ha', label: 'Home Assistant bereikbaar', ok: false, how: 'Nabu Casa of Tailscale Funnel aan, dan HA_URL en HA_TOKEN (long-lived token) in Vercel.' },
      { key: 'google', label: 'Google rijtijd', ok: env('GOOGLE_MAPS_API_KEY') && Boolean(route.home), how: 'GOOGLE_MAPS_API_KEY in Vercel (Routes API + Places API New) en je thuisadres op /#instellingen.' , detail: [env('GOOGLE_MAPS_API_KEY') ? null : 'sleutel ontbreekt', route.home ? null : 'thuisadres ontbreekt'].filter(Boolean).join(', ') },
      { key: 'basis', label: 'Zon, prijzen en tarieven', ok: env('ENPHASE_REFRESH_TOKEN') && Boolean(settings.place) && t.length > 0, how: 'Werkt al: Enphase, woonplaats en tarieven.', detail: [settings.place ? null : 'woonplaats ontbreekt', t.length ? null : 'tarieven ontbreken', t.at(-1)?.gas == null ? 'gasprijs nog leeg' : null].filter(Boolean).join(', ') },
      { key: 'agenda', label: 'Google Agenda', ok: agendaConfigured(), how: 'Google Agenda (laptop) > Instellingen > je agenda > Agenda integreren > Geheim adres in iCal-indeling. Zet dat in Vercel (Production) als AGENDA_ICAL_URL en deploy opnieuw. Meer agenda\'s: spatie ertussen.' },
      { key: 'meldingen', label: 'Meldingen (ntfy)', ok: env('NTFY_TOPIC'), how: 'NTFY_TOPIC in Vercel + ntfy-app op iPhone.' },
    ];
    let all = null, haError = null, map = bekend;
    if (haConfigured()) {
      if (!loginRequired()) haError = 'Zet eerst APP_PASSWORD: zonder inlog laat de app geen huisdata zien.';
      else {
        try {
          all = await haFetch('/api/states');
          if (all.length < HA_MIN) haError = haLeegTekst(all.length);
          else { steps[1].ok = true; map = await koppelVanzelf(all, bekend); }
        } catch (e) {
          haError = e.message;
        }
      }
    } else haError = 'HA_URL en HA_TOKEN staan nog niet in Vercel.';
    steps[1].detail = haError || `${all.length} entiteiten gevonden`;

    const byId = all ? Object.fromEntries(all.map((s) => [s.entity_id, s])) : {};
    // Entities die al bij een andere app-naam horen, niet nog eens voorstellen.
    const taken = new Set([...Object.values(map), ...sourceGroups().flatMap((g) => g.items.map(({ e }) => toActual(map, e))).filter((id) => byId[id])]);
    const groups = sourceGroups().map((g) => {
      const items = g.items.map(({ e, t }) => {
        const actual = toActual(map, e);
        const s = byId[actual];
        const status = !all ? 'wacht' : !s ? (COMPUTED[e] ? 'app' : 'mist') : s.state === 'unavailable' ? 'onbereikbaar' : 'ok';
        const cand = status === 'mist' ? candidates(all, e, t, taken) : [];
        return { canon: e, label: t, actual, mapped: actual !== e, status, state: s ? s.state : null, note: status === 'app' ? COMPUTED[e] : undefined, sure: sureOf(cand), candidates: cand };
      });
      return { key: g.key, label: g.label, how: g.how, ok: items.filter((i) => i.status === 'ok' || i.status === 'app').length, total: items.length, items };
    });
    // Voor "Zoek in alles": alleen soorten die de app gebruikt.
    const doms = new Set([...allEntities()].map((e) => e.split('.')[0]));
    const entities = (all || []).filter((s) => doms.has(s.entity_id.split('.')[0])).map((s) => ({ id: s.entity_id, name: s.attributes?.friendly_name || '' }));
    return res.status(200).json({ steps, groups, entities, ha: Boolean(all) });
  } catch (err) {
    return sendError(res, err);
  }
}
