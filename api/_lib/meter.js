// Afname en teruglevering per uur van de HomeWizard-meter, via de uurstatistieken van Home Assistant.
import { getJson, setJson } from './enphase.js';
import { haStatistics } from './ha.js';
import { METER } from './thuis-config.js';
import { monthRange } from './nltime.js';

const HOUR = 3600000;

// Alleen wat al bewaard is, zonder Home Assistant te vragen: Map uur -> { imp, exp }.
export async function bewaardeUren(months) {
  const cache = await Promise.all(months.map((ym) => getJson(`meter:${ym}`)));
  return new Map(cache.flatMap((c) => Object.entries(c?.hours || {}).map(([t, [imp, exp]]) => [Number(t), { imp, exp }])));
}

// Uren uit HA, per maand in Redis (meter:YYYY-MM). Hele maanden blijven staan.
export async function haHours(months, now) {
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
