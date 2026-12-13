// Storingscheck, draait in de nachtelijke cron na het bijwerken van de historie.
import { getDaily, getSummary, nlDate, addDays, redis } from './enphase.js';
import { checkDay } from './anomaly.js';
import { notify } from './notify.js';

const kwh = (wh) => (wh / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 });

export async function runAlerts() {
  const yesterday = addDays(nlDate(), -1);
  const problems = [];

  const { days } = await getDaily();
  const low = checkDay(days, yesterday);
  if (low) {
    problems.push(
      low.reason === 'geen data'
        ? `Geen productiedata van ${yesterday} bij Enphase.`
        : `${yesterday}: ${kwh(low.wh)} kWh, normaal rond ${kwh(low.median_wh)} kWh. Envoy offline, storing of sneeuw?`,
    );
  }

  // Summary uit de uurcache (hooguit 1 extra Enphase-call).
  try {
    const s = await getSummary();
    const ageH = s.last_report_at ? (Date.now() - s.last_report_at) / 3600000 : null;
    if (ageH == null || ageH > 24) {
      problems.push(`Envoy heeft al ${ageH == null ? 'lang' : Math.round(ageH) + ' uur'} niet gerapporteerd. Check stroom en wifi van de Envoy.`);
    } else if (s.status && s.status !== 'normal') {
      problems.push(`Enphase meldt systeemstatus "${s.status}".`);
    }
  } catch (err) {
    problems.push(`Enphase-status ophalen mislukt: ${err.message}`);
  }

  if (!problems.length) return { ok: true, problems: [] };

  // Max 1 melding per dag.
  const first = await redis(['SET', `alert:sent:${yesterday}`, '1', 'NX', 'EX', String(7 * 86400)]);
  if (!first) return { ok: false, problems, notified: false, reason: 'al gemeld' };
  const n = await notify('Zonnepanelen: check nodig', problems.join('\n'));
  return { ok: false, problems, notified: n.sent, notify: n };
}
