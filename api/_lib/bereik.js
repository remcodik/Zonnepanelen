// Hoeveel kilometer de auto per procent accu haalt, per stuk tussen twee laadbeurten. Puur rekenwerk (geen I/O).
//
// De auto geeft hele procenten en hele kilometers door, soms pas na de rit. Per uur meten is dus te grof.
// Daarom telt alles tussen twee laadbeurten als één meting: gereden km en verbruikte accu, met de
// buitentemperatuur van de uren waarin de kilometerstand opliep. Voorverwarmen zonder kabel en stilstaan tellen mee.
const HOUR = 3600000;
const MIN_KM = 25, MIN_PCT = 8; // minder is te onnauwkeurig met hele procenten
const PER_PCT = [1.8, 8]; // km per %; daarbuiten miste er een laadbeurt of een meting
const GAT = 6 * HOUR; // langer niets gemeten: er kan ongezien geladen zijn

// uren: uitkomst van haUren(). temp: (t) => °C in dat uur, of null.
// Geeft { ritten: [{ start, end, km, pct, temp }], stand }. stand zegt wat er gemeten is, ook als er (nog) geen
// bruikbare rit bij zit: { sinds, km, langste: { km, pct } | null }, of null zonder kilometerstand.
export function naarRitten(uren, temp) {
  const ritten = [];
  let seg = null, dicht = null; // dicht: afgesloten stuk waarvan de km-stand nog kan nakomen
  let vorig = null, km = null; // laatste uur met een accustand, laatst bekende kilometerstand
  let sinds = null, eersteKm = null, langste = null;
  const klaar = (s) => {
    if (!s) return;
    const gereden = s.kmEind - s.kmBegin, pct = s.max - s.min, per = gereden / pct;
    const gewicht = s.temps.reduce((n, [, w]) => n + w, 0);
    if (gereden > (langste?.km ?? 0)) langste = { km: Math.round(gereden), pct: Math.round(pct) };
    if (gereden >= MIN_KM && pct >= MIN_PCT && per >= PER_PCT[0] && per <= PER_PCT[1]) {
      ritten.push({ start: s.start, end: s.end, km: Math.round(gereden), pct: Math.round(pct * 10) / 10, temp: gewicht ? Math.round((s.temps.reduce((n, [t, w]) => n + t * w, 0) / gewicht) * 10) / 10 : null });
    }
  };
  const tel = (s, u, stand) => {
    const erbij = stand - s.kmEind, t = temp(u.t);
    if (!(erbij > 0)) return;
    if (t != null) s.temps.push([t, erbij]);
    s.kmEind = stand;
  };
  for (const u of [...uren].sort((a, b) => a.t - b.t)) {
    if (u.socMin == null || u.socMax == null) continue;
    if (vorig && u.t - vorig.t > GAT) { klaar(dicht); klaar(seg); dicht = seg = null; km = null; }
    const stand = u.kmStand ?? km;
    if (stand != null && sinds == null) { sinds = u.t; eersteKm = stand; }
    // Laden: de auto meldt laadvermogen, of het laagste punt van dit uur ligt hoger dan dat van het vorige.
    // Eén procent erbij kan ook zonder laden, als de accu opwarmt of de auto de stand bijstelt.
    const laadt = u.laadW > 300 || (vorig && u.socMin > vorig.socMin + 1.5);
    if (!seg && !laadt && km != null) {
      klaar(dicht); dicht = null;
      seg = { start: u.t, end: u.t, max: u.socMax, min: u.socMin, kmBegin: km, kmEind: km, temps: [] };
    }
    if (seg && stand != null) {
      // Ook het uur waarin het laden begint: de rit naar huis en het laagste punt vallen daar nog in.
      seg.min = Math.min(seg.min, u.socMin);
      tel(seg, u, stand);
      seg.end = u.t + HOUR;
    } else if (dicht && stand != null) tel(dicht, u, stand); // km-stand die pas tijdens het laden binnenkomt
    if (laadt && seg) { klaar(dicht); dicht = seg; seg = null; }
    km = stand;
    vorig = u;
  }
  klaar(dicht);
  klaar(seg); // ook het stuk dat nog loopt: dat groeit gewoon door
  return { ritten, stand: sinds == null ? null : { sinds, km: Math.round((km ?? eersteKm) - eersteKm), langste } };
}
