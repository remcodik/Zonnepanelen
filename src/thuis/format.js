export const TZ = "Europe/Amsterdam";
export const nlDate = (ts = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(ts);
export const nlHour = (ts = Date.now()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(ts));
export const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const nf = (v, d = 0) => (v == null || Number.isNaN(v) ? "–" : v.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }));
export const kwh = (wh, d = 1) => (wh == null ? "–" : nf(wh / 1000, d));
export const euro = (v, d = 2) => (v == null ? "–" : `€${nf(v, d)}`);
export const hh = (h) => String(((h % 24) + 24) % 24).padStart(2, "0");
export const time = (ts) => (ts ? new Date(ts).toLocaleTimeString("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) : "–");
// "14:05", "gisteren 14:05" of "vr 14:05": wanneer iets voor het laatst gezien of gemeten is.
export function sinds(ts) {
  const dag = nlDate(ts), nu = nlDate();
  return `${dag === nu ? "" : dag === addDays(nu, -1) ? "gisteren " : `${new Date(ts).toLocaleDateString("nl-NL", { weekday: "short", timeZone: TZ })} `}${time(ts)}`;
}
export const longDate = (ts = Date.now()) => {
  const s = new Date(ts).toLocaleDateString("nl-NL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const dayLabel = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Watt of kW, zoals in het ontwerp.
export function power(w) {
  if (w == null) return { v: "–", u: "W" };
  const a = Math.abs(w);
  if (a >= 1000) return { v: nf(a / 1000, 1), u: "kW" };
  return { v: String(Math.round(a)), u: "W" };
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (rgb) => "#" + rgb.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();

// Kleurtemperatuur (K) naar een benaderde hex-kleur, voor witte lampen.
export function kelvinToHex(k) {
  const t = k / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * Math.pow(t - 60, -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return rgbToHex([r, g, b].map((x) => Math.max(0, Math.min(255, x))));
}

// "Voorbeeld Europe BV" → "Voorbeeld Europe": de rechtsvorm zegt niets en kost ruimte.
export const kortNaam = (s) => s?.replace(/[\s,]+(b\.?\s?v\.?|n\.?\s?v\.?)$/i, "");
