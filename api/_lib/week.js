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
  dest: {}, // bestemming per weekdag: { 2: {id, name, sub} }
  destOn: {}, // afwijkende bestemming op één datum
  places: [], // favorieten (laatst gebruikt eerst)
  wake: 30, // wekker zoveel minuten vóór vertrek
  fallbackMin: 30, // reistijd als Google (nog) niets weet
};

export const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const fromMin = (m) => { const t = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

export function isWorkday(week, date) {
  if (!week.on) return false;
  if (week.offUntil && date <= week.offUntil) return false;
  if (week.skip.includes(date)) return false;
  return Boolean(week.days[new Date(`${date}T12:00:00Z`).getUTCDay()]);
}

export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const destFor = (week, date) => week.destOn?.[date] || week.dest?.[weekday(date)] || null;

// Thuiswerken: werkdag zonder rit (geen rijtijd, geen voorverwarmen, geen wekker, laden zonder deadline).
export const HOME = { id: "thuis", name: "Thuiswerken", sub: "", home: true };
export const isHomeDay = (week, date) => Boolean(destFor(week, date)?.home);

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
    dest: Object.fromEntries(Object.entries(w.dest || {}).filter(([k]) => /^[0-6]$/.test(k)).map(([k, v]) => [k, place(v)]).filter(([, v]) => v)),
    destOn: Object.fromEntries(Object.entries(w.destOn || {}).filter(([k]) => DATE.test(k)).slice(0, 60).map(([k, v]) => [k, place(v)]).filter(([, v]) => v)),
    places: (Array.isArray(w.places) ? w.places : []).map(place).filter((p) => p && !p.home).slice(0, 8),
  };
}
