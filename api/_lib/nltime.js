// NL-tijd hulpjes (zomer-/wintertijd) voor de server.
const TZ = 'Europe/Amsterdam';
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });

// { date: 'YYYY-MM-DD', hour: 0..23 } in NL-tijd.
export function nlParts(ts) {
  const p = Object.fromEntries(fmt.formatToParts(ts).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

// Start van een NL-datum in UTC.
export function nlMidnightUtc(date) {
  for (const off of [1, 2]) {
    const t = new Date(`${date}T00:00:00Z`).getTime() - off * 3600000;
    const p = nlParts(t);
    if (p.date === date && p.hour === 0) return new Date(t);
  }
  return new Date(`${date}T00:00:00Z`);
}

export const nextMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
export const prevMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// [start, eind) van een NL-maand in ms.
export function monthRange(ym) {
  return [nlMidnightUtc(`${ym}-01`).getTime(), nlMidnightUtc(`${nextMonth(ym)}-01`).getTime()];
}

// NL-tijd (YYYY-MM-DD + HH:MM) naar ms, met zomer-/wintertijd.
export function nlTs(date, hhmm) {
  for (const off of [1, 2]) {
    const ts = Date.parse(`${date}T${hhmm}:00Z`) - off * 3600000;
    const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', hourCycle: 'h23' }).format(ts);
    if (Number(h) === Number(hhmm.slice(0, 2))) return ts;
  }
  return Date.parse(`${date}T${hhmm}:00Z`);
}
