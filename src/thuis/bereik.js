// Hoe ver de auto komt bij welke buitentemperatuur. Begint als schatting en schuift met elke gereden
// kilometer op naar de eigen metingen (/api/thuis/bereik).
//
// Schatting: Enyaq 85, 77 kWh, snelweg 110 km/u volgens ev-database.org: 237 Wh/km bij -10 °C met verwarming,
// 186 Wh/km bij 23 °C. Daartussen een rechte lijn: verwarmen kost meer naarmate het buiten kouder is.
const KWH = 77, KOUD = [-10, 237], WARM = [23, 186];
export const T_MIN = -10, T_MAX = 25;
const STEUN = [-10, 0, 10, 20], STEUN_KM = 150; // de schatting weegt samen als 600 zelf gereden km

const begrens = (t) => Math.max(T_MIN, Math.min(WARM[0], t));
// Accu-% per km volgens de schatting.
const schat = (t) => (KOUD[1] + ((t - KOUD[0]) / (WARM[0] - KOUD[0])) * (WARM[1] - KOUD[1])) / (KWH * 10);

// Afronden op 5 km: nauwkeuriger is het niet.
export const rond5 = (km) => Math.round(km / 5) * 5;
// De verwachte temperatuur in het uur van vertrek, als de weersverwachting zo ver gaat.
export const tempBij = (temp, ts) => (ts && temp?.uren.find(([t]) => ts >= t && ts < t + 3600000)?.[1]) ?? null;

// ritten: [{ km, pct, temp }]. Gewogen rechte lijn door de eigen ritten en vier steunpunten van de schatting.
export function bereikLijn(ritten = []) {
  const p = [
    ...STEUN.map((t) => ({ t, v: schat(t), w: STEUN_KM })),
    ...ritten.map((r) => ({ t: begrens(r.temp), v: r.pct / r.km, w: r.km })),
  ];
  const W = p.reduce((n, x) => n + x.w, 0), mt = p.reduce((n, x) => n + x.t * x.w, 0) / W, mv = p.reduce((n, x) => n + x.v * x.w, 0) / W;
  const a = Math.min(0, p.reduce((n, x) => n + x.w * (x.t - mt) * (x.v - mv), 0) / p.reduce((n, x) => n + x.w * (x.t - mt) ** 2, 0));
  const eigenKm = ritten.reduce((n, r) => n + r.km, 0);
  return {
    eigenKm, eigen: eigenKm / W, // 0 = alleen schatting, 1 = alleen gemeten
    km: (t, pct = 100) => pct / (mv + a * (begrens(t) - mt)),
  };
}
