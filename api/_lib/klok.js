// Echte wekkers uit de iPhone-app Klok, zoals de opdracht ze doorgeeft.
// Uitgangspunt: nooit "staat aan" melden als dat niet zeker uit de laatste controle blijkt.
import { addDays, nlDate } from './enphase.js';
import { nlTs } from './nltime.js';
import { weekday, fromMin, toMin } from './week.js';

const DAG = [
  /\b(zondag|zo|sunday|sun)\b/, /\b(maandag|ma|monday|mon)\b/, /\b(dinsdag|di|tuesday|tue)\b/, /\b(woensdag|wo|wednesday|wed)\b/,
  /\b(donderdag|do|thursday|thu)\b/, /\b(vrijdag|vr|friday|fri)\b/, /\b(zaterdag|za|saturday|sat)\b/,
];
const TIJD = /\b(\d{1,2}):(\d{1,2})(?::\d{2})?(?:\s*([ap])\.?m\b)?/i;

// [] = eenmalig, [1,2] = weekdagen, null = er staat iets dat we niet begrijpen.
function parseDays(text) {
  const s = text.toLowerCase().replace(/^[\s|.,;:"'()[\]-]+|[\s|.,;:"'()[\]-]+$/g, '');
  if (!s || /^(nooit|never|geen|none|nee|no|0|false|onwaar|niet|null|eenmalig|once)$/.test(s)) return [];
  if (/^(herhaalt? (niet|nooit)|niet herhalen|geen herhaling(en)?|geen herhaaldagen|does not repeat|no repeat)$/.test(s)) return [];
  if (/elke dag|iedere dag|dagelijks|every ?day|daily/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  const set = new Set(DAG.flatMap((re, i) => (re.test(s) ? [i] : [])));
  if (/doordeweeks|weekdag|werkdag|weekday/.test(s)) [1, 2, 3, 4, 5].forEach((i) => set.add(i));
  if (/weekend/.test(s)) [0, 6].forEach((i) => set.add(i));
  return set.size ? [...set].sort() : null;
}

// Eén wekker per regel: "06:25 | Werk | maandag, dinsdag". Lege tekst = geen wekker aan.
// Geeft null als er wel tekst is maar geen tijd in staat (opdracht klopt niet).
export function parseWekkers(input) {
  const rows = [];
  for (const line of String(input ?? '').slice(0, 5000).split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    if (TIJD.test(line.split('|')[0])) rows.push(line);
    else if (rows.length) rows[rows.length - 1] += `, ${line}`; // herhaaldagen op eigen regels
    else return null;
  }
  const out = [];
  for (const row of rows.slice(0, 50)) {
    const [head, label = '', ...rest] = row.split('|').map((x) => x.trim());
    const m = TIJD.exec(head);
    let h = Number(m[1]);
    if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
    if (h > 23 || Number(m[2]) > 59) return null;
    // Zonder derde vak weten we de herhaling niet. Bewaar dan wat er stond, zodat Instellingen het kan tonen.
    const days = rest.length ? parseDays(rest.join(' ')) : null;
    out.push({ hm: fromMin(h * 60 + Number(m[2])), label: label.slice(0, 40), days, ...(days ? {} : { ruw: row.slice(0, 80) }) });
  }
  return out;
}

// Eerstvolgende keer dat deze wekker gaat. Eenmalig: de eerste keer ná de controle, en als die
// voorbij is gaat hij niet meer. Met herhaling: de eerste passende dag vanaf nu.
export function nextRing(a, checkedAt, now) {
  const once = !a.days?.length;
  const from = once ? checkedAt : now;
  for (let i = 0; i < 9; i++) {
    const date = addDays(nlDate(from), i);
    const ts = nlTs(date, a.hm);
    if (ts <= from || (!once && !a.days.includes(weekday(date)))) continue;
    return ts > now ? { ts, date, hm: a.hm, label: a.label, vaag: a.days === null } : null;
  }
  return null;
}

const MAX_OUD = 26 * 3600000; // dagelijkse controle + speling
const EVE = '21:00'; // vanaf dan hoort de wekker voor morgen er te staan

// verdict: nooit · oud · fout · vaag · ok · laat · mist · geen
//   ok = er gaat een wekker, op tijd voor `expected` (als die er is); mist/laat = let op.
export function klokStatus(stored, expected, now) {
  const base = { checkedAt: stored?.at || null, next: null, expected: expected || null };
  if (!stored) return { ...base, verdict: 'nooit' };
  if (now - stored.at > MAX_OUD) return { ...base, verdict: 'oud' };
  if (!stored.alarms) return { ...base, verdict: 'fout' };
  const rings = stored.alarms.map((a) => nextRing(a, stored.at, now)).filter((r) => r && r.ts - now <= 24 * 3600000).sort((a, b) => a.ts - b.ts);
  const sure = rings.filter((r) => !r.vaag);
  if (!expected) {
    if (sure[0]) return { ...base, next: sure[0], verdict: 'ok' };
    return rings[0] ? { ...base, next: rings[0], verdict: 'vaag' } : { ...base, verdict: 'geen' };
  }
  const due = nlTs(expected.date, expected.hm);
  const hit = sure.find((r) => r.ts >= due - 2 * 3600000 && r.ts <= due + 60000);
  if (hit) return { ...base, next: hit, verdict: 'ok' };
  const eve = nlTs(addDays(expected.date, -1), EVE);
  // Herhaling onbekend, maar precies de berekende tijd en gezien nadat de automatisering van 21:00 hem zette:
  // dat is de eenmalige wekker van de app zelf.
  const eigen = stored.at >= eve && rings.find((r) => r.vaag && r.date === expected.date && r.hm === expected.hm);
  if (eigen) return { ...base, next: { ...eigen, vaag: false }, verdict: 'ok' };
  if (now > eve + 15 * 60000 && stored.at < eve) return { ...base, verdict: 'oud' };
  const late = sure.find((r) => r.ts > due && r.ts <= due + 3 * 3600000);
  if (late) return { ...base, next: late, verdict: 'laat', late: toMin(late.hm) - toMin(expected.hm) };
  const vague = rings.find((r) => r.vaag && r.ts >= due - 2 * 3600000 && r.ts <= due + 60000);
  if (vague) return { ...base, next: vague, verdict: 'vaag' };
  return { ...base, next: sure[0] || null, verdict: stored.at >= eve ? 'mist' : 'geen' };
}
