// Werkweek-logica zonder React: gedeeld door de Thuis-app (browser) en de API (wekker).
// days: index = JS getDay (0 = zondag).
export const WEEK_DEFAULT = {
  on: true,
  days: [false, true, true, true, true, true, false],
  arrive: "07:30",
  buffer: 10, // minuten marge op de reistijd (file, parkeren, lopen)
  preheat: 15, // minuten voorverwarmen vóór vertrek
  readyBefore: 15, // laden klaar zoveel minuten vóór het voorverwarmen
  offUntil: null, // vakantie/vrij t/m deze datum (YYYY-MM-DD)
  skip: [], // losse vrije dagen (YYYY-MM-DD)
  work: [], // feestdagen waarop toch gewerkt wordt (YYYY-MM-DD)
  dest: {}, // bestemming per weekdag: { 2: {id, name, sub} }
  destOn: {}, // afwijkende bestemming op één datum
  places: [], // favorieten (laatst gebruikt eerst)
  wake: 30, // wekker zoveel minuten vóór vertrek
  fallbackMin: 30, // reistijd als Google (nog) niets weet
  nights: [], // nachten niet thuis (YYYY-MM-DD = de avond waarop die nacht begint)
  stayKm: null, // enkele reis van huis naar je logeerplek in km
};

export const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const fromMin = (m) => { const t = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

// Eerste paasdag (Gauss/Meeus), als ms in UTC.
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

// Nederlandse feestdagen waarop de meeste kantoren dicht zijn: naam of null.
// Goede Vrijdag en Bevrijdingsdag staan er bewust niet in; die verschillen per werkgever.
export function holiday(date) {
  const y = Number(date.slice(0, 4));
  const md = date.slice(5);
  const king = weekday(`${y}-04-27`) === 0 ? "04-26" : "04-27";
  const fixed = { "01-01": "Nieuwjaarsdag", [king]: "Koningsdag", "12-25": "Eerste kerstdag", "12-26": "Tweede kerstdag" };
  if (fixed[md]) return fixed[md];
  const diff = Math.round((Date.parse(`${date}T00:00:00Z`) - easter(y)) / 86400000);
  return { 0: "Eerste paasdag", 1: "Tweede paasdag", 39: "Hemelvaartsdag", 49: "Eerste pinksterdag", 50: "Tweede pinksterdag" }[diff] || null;
}

// Rooster zegt werken, maar het is een feestdag: naam van de feestdag, anders null.
export function holidayOff(week, date) {
  if (!week.days[weekday(date)] || week.work?.includes(date)) return null;
  return holiday(date);
}

export function isWorkday(week, date) {
  if (!week.on) return false;
  if (week.offUntil && date <= week.offUntil) return false;
  if (week.skip.includes(date) || holidayOff(week, date)) return false;
  return Boolean(week.days[weekday(date)]);
}

export const destFor = (week, date) => week.destOn?.[date] || week.dest?.[weekday(date)] || null;

// Thuiswerken: werkdag zonder rit (geen rijtijd, geen voorverwarmen, geen wekker, laden zonder deadline).
export const HOME = { id: "thuis", name: "Thuiswerken", sub: "", home: true };
export const isHomeDay = (week, date) => Boolean(destFor(week, date)?.home);

// Datum van de nacht waar `ts` bij hoort: tot 5 uur 's ochtends telt de avond ervoor.
export const nightOf = (ts = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(ts - 5 * 3600000);
export const shiftDate = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Terugrekenen vanaf aankomst. Vertrek afgerond naar beneden op 5 minuten.
export function dayPlan(week, travelMin) {
  const arrive = toMin(week.arrive);
  const depart = Math.floor((arrive - travelMin - week.buffer) / 5) * 5;
  const preheat = depart - week.preheat;
  const ready = preheat - week.readyBefore;
  return { arrive: week.arrive, depart: fromMin(depart), preheat: fromMin(preheat), ready: fromMin(ready), travel: travelMin };
}


const HHMM = /^\d{2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const place = (p) => (p?.home ? HOME : p && typeof p.id === "string" && /^[\w-]{10,300}$/.test(p.id) ? { id: p.id, name: String(p.name || "").slice(0, 80), sub: String(p.sub || "").slice(0, 120) } : null);
const int = (v, lo, hi, def) => (Number.isInteger(v) && v >= lo && v <= hi ? v : def);

// Controle van een rooster dat de browser opstuurt.
export function cleanWeek(w = {}) {
  const d = WEEK_DEFAULT;
  return {
    on: Boolean(w.on ?? d.on),
    days: Array.isArray(w.days) && w.days.length === 7 ? w.days.map(Boolean) : d.days,
    arrive: HHMM.test(w.arrive) ? w.arrive : d.arrive,
    buffer: int(w.buffer, 0, 60, d.buffer),
    preheat: int(w.preheat, 0, 60, d.preheat),
    readyBefore: int(w.readyBefore, 0, 180, d.readyBefore),
    wake: int(w.wake, 5, 180, d.wake),
    fallbackMin: int(w.fallbackMin, 1, 240, d.fallbackMin),
    offUntil: DATE.test(w.offUntil || "") ? w.offUntil : null,
    skip: (Array.isArray(w.skip) ? w.skip : []).filter((x) => DATE.test(x)).slice(0, 60),
    work: (Array.isArray(w.work) ? w.work : []).filter((x) => DATE.test(x)).slice(0, 60),
    nights: [...new Set((Array.isArray(w.nights) ? w.nights : []).filter((x) => DATE.test(x)))].sort().slice(-60),
    stayKm: int(w.stayKm, 0, 500, null),
    dest: Object.fromEntries(Object.entries(w.dest || {}).filter(([k]) => /^[0-6]$/.test(k)).map(([k, v]) => [k, place(v)]).filter(([, v]) => v)),
    destOn: Object.fromEntries(Object.entries(w.destOn || {}).filter(([k]) => DATE.test(k)).slice(0, 60).map(([k, v]) => [k, place(v)]).filter(([, v]) => v)),
    places: (Array.isArray(w.places) ? w.places : []).map(place).filter((p) => p && !p.home).slice(0, 8),
  };
}
