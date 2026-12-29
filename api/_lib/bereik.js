// Hoeveel kilometer de auto per procent accu haalt, per stuk tussen twee laadbeurten. Puur rekenwerk (geen I/O).
//
// De auto geeft hele procenten en hele kilometers door, soms pas na de rit. Per uur meten is dus te grof.
// Daarom telt alles tussen twee laadbeurten als één meting: gereden km en verbruikte accu, met de
// buitentemperatuur van de uren waarin de kilometerstand opliep. Voorverwarmen zonder kabel en stilstaan tellen mee.
const HOUR = 3600000;
const MIN_KM = 25, MIN_PCT = 8; // minder is te onnauwkeurig met hele procenten
const PER_PCT = [1.8, 8]; // km per %; daarbuiten miste er een laadbeurt of een meting
const GAT = 6 * HOUR; // langer niets gemeten: er kan ongezien geladen zijn

// uren: uitkomst van haUren(). temp: (t) => °C in dat uur, of null. Geeft [{ start, end, km, pct, temp }].
export function naarRitten(uren, temp) {
  const uit = [];
  let seg = null, vorig = null; // vorig: laatste uur met een accustand
  let km = null; // laatst bekende kilometerstand
  const sluit = () => {
    if (seg) {
      const gereden = seg.kmEind - seg.kmBegin, pct = seg.max - seg.min, per = gereden / pct;
      const gewicht = seg.temps.reduce((n, [, w]) => n + w, 0);
      if (gereden >= MIN_KM && pct >= MIN_PCT && per >= PER_PCT[0] && per <= PER_PCT[1]) {
        uit.push({ start: seg.start, end: seg.end, km: Math.round(gereden), pct: Math.round(pct * 10) / 10, temp: gewicht ? Math.round((seg.temps.reduce((n, [t, w]) => n + t * w, 0) / gewicht) * 10) / 10 : null });
      }
    }
    seg = null;
  };
  for (const u of [...uren].sort((a, b) => a.t - b.t)) {
    if (u.socMin == null || u.socMax == null) continue;
    if (vorig && u.t - vorig.t > GAT) { sluit(); km = null; }
    const stand = u.kmStand ?? km;
    // Laden: de auto meldt laadvermogen, of het laagste punt van dit uur ligt hoger dan dat van het vorige.
    const laadt = u.laadW > 300 || (vorig && u.socMin > vorig.socMin + 0.5);
    if (!seg && !laadt && km != null) seg = { start: u.t, end: u.t, max: u.socMax, min: u.socMin, kmBegin: km, kmEind: km, temps: [] };
    if (seg && stand != null) {
      // Ook het uur waarin het laden begint: de rit naar huis en het laagste punt vallen daar nog in.
      seg.min = Math.min(seg.min, u.socMin);
      const erbij = stand - seg.kmEind, t = temp(u.t);
      if (erbij > 0 && t != null) seg.temps.push([t, erbij]);
      if (erbij > 0) seg.kmEind = stand;
      seg.end = u.t + HOUR;
    }
    if (laadt) sluit();
    km = stand;
    vorig = u;
  }
  sluit(); // ook het stuk dat nog loopt: dat groeit gewoon door
  return uit;
}
