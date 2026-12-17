// GET /api/thuis/dynamisch — vast vs dynamisch contract, per maand (12 maanden t/m nu).
// Verbruik per uur: Home Assistant (HomeWizard-tellers, uurstatistieken) zodra
// HA_URL/HA_TOKEN er zijn; anders voorbeeld (huisprofiel + echte zon + laadsessies).
// Prijzen: EPEX via EnergyZero (echt). Tarieven: /api/settings (echt).
import { getJson, setJson, getDaily, sendError } from '../enphase.js';
import { requireRead } from '../auth.js';
import { getSettings } from '../settings.js';
import { haConfigured, haStatistics } from '../ha.js';
import { METER } from '../thuis-config.js';
import { epexMonth } from '../epex.js';
import { monthRange, prevMonth, nlParts } from '../nltime.js';
import { demoSessions } from './sessions.js';
import { EB, ebFor, tariffFor, evPerHour, shiftSessions, demoHours, monthSums } from '../dynamisch.js';

const HOUR = 3600000;
const MONTHS = 12;

// Uren uit HA, per maand in Redis (meter:YYYY-MM). Hele maanden blijven staan.
async function haHours(months, now) {
  const cache = await Promise.all(months.map((ym) => getJson(`meter:${ym}`)));
  const missing = months.filter((ym, i) => !cache[i]?.complete && !(cache[i] && now - cache[i].fetched_at < HOUR));
  if (missing.length) {
    const from = monthRange(missing[0])[0];
    const stats = await haStatistics([METER.import, METER.export], from, now);
    const by = {};
    for (const [key, field] of [[METER.import, 0], [METER.export, 1]]) {
      for (const r of stats[key] || []) {
        if (r.change == null || r.change < 0 || r.change > 60) continue; // tellerreset of rare sprong
        const t = Math.floor(r.start / HOUR) * HOUR;
        (by[t] ||= [0, 0])[field] = Math.round(r.change * 1000) / 1000;
      }
    }
    for (const ym of missing) {
      const [a, b] = monthRange(ym);
      const hours = {};
      for (const [t, v] of Object.entries(by)) if (t >= a && t < b) hours[t] = v;
      const entry = { hours, complete: b <= now - 2 * HOUR, fetched_at: now };
      await setJson(`meter:${ym}`, entry);
      cache[months.indexOf(ym)] = entry;
    }
  }
  return months.map((ym, i) => Object.entries(cache[i]?.hours || {}).map(([t, [imp, exp]]) => ({ t: Number(t), imp, exp })));
}

export default async function dynamisch(req, res) {
  if (!requireRead(req, res)) return;
  try {
    const now = Date.now();
    const cur = nlParts(now).date.slice(0, 7);
    const months = [cur];
    while (months.length < MONTHS) months.unshift(prevMonth(months[0]));

    const [settings, epexList, stored] = await Promise.all([
      getSettings(),
      Promise.all(months.map((ym) => epexMonth(ym, now))),
      getJson('thuis:sessions'),
    ]);
    const epex = Object.assign({}, ...epexList.map((e) => e.hours));
    const sessions = stored?.length ? stored : demoSessions(now);
    const sessionSource = stored?.length ? 'import' : 'demo';
    const ev = evPerHour(sessions);

    let source = 'demo', warning = null, perMonth;
    if (haConfigured()) {
      try {
        perMonth = await haHours(months, now);
        source = 'ha';
      } catch (err) {
        warning = `${err.message}; je ziet voorbeeldverbruik.`;
      }
    }
    if (!perMonth) {
      const daily = await getDaily().catch(() => ({ days: [] }));
      const solar = Object.fromEntries(daily.days.map((d) => [d.date, d.wh]));
      const until = Math.floor(now / HOUR) * HOUR;
      perMonth = months.map((ym) => {
        const [a, b] = monthRange(ym);
        return demoHours(a, Math.min(b, until), solar, ev);
      });
    }

    const impAt = new Map(perMonth.flat().map((h) => [h.t, h.imp]));
    const list = months.map((ym, i) => monthSums(ym, perMonth[i], epex, settings.tariffs));
    // Slim laden alleen met echte sessies bij echte meterdata (of alles voorbeeld).
    const slimOk = source === 'demo' || sessionSource === 'import';
    if (slimOk) {
      const gridShare = (h) => {
        const e = ev.get(h);
        const imp = impAt.get(h);
        return e && imp != null ? Math.min(1, imp / e) : null;
      };
      const shifted = shiftSessions(sessions.filter((s) => s.start >= monthRange(months[0])[0]), gridShare, epex);
      for (const m of list) Object.assign(m, { evGrid: 0, evEpex: 0, evCheap: 0 }, shifted[m.month] && { evGrid: shifted[m.month].grid, evEpex: shifted[m.month].actual, evCheap: shifted[m.month].cheap });
    }

    res.setHeader('Cache-Control', 'private, max-age=900');
    return res.status(200).json({
      source,
      sessionSource,
      warning,
      months: list.filter((m) => m.hours > 0),
      tariffNow: tariffFor(settings.tariffs, nlParts(now).date),
      tariff2027: tariffFor(settings.tariffs, '2027-01-01'),
      eb: EB,
      eb2027: ebFor(2027),
    });
  } catch (err) {
    return sendError(res, err);
  }
}
