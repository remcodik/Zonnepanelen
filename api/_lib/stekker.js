// Meten met één meetstekker die van apparaat naar apparaat gaat. Puur rekenwerk, gedeeld door server en app.
// De stekker weet niet wat eraan hangt: Remco kiest dat. Verbruik = kWh-teller nu min de teller bij het begin.
export const DAG = 86400000;
export const WEEK = 7; // zo lang meten geeft een eerlijk beeld (advies)
export const MAX_NAAM = 30, MAX_METINGEN = 300;

// Wat Remco langs wil gaan. winter = staat in de koude garage, gebruikt in de zomer meer.
// altijd = staat dag en nacht aan; wisselt = altijd in het stopcontact, maar draait niet steeds; afEnToe = staat meestal uit, dus telt niet mee in de verdeling van een gewone dag.
// Ventilatie (Perilex) en inductie passen niet op een gewone stekker en staan er daarom niet bij.
export const LIJST = [
  { naam: 'Vriezer garage', winter: true, altijd: true }, { naam: 'Koelkast en vriezer keuken', altijd: true }, { naam: 'Quooker', altijd: true }, { naam: 'Pompen vloerverwarming', altijd: true, wisselt: true }, { naam: 'Cv-ketel', altijd: true, wisselt: true },
  { naam: 'Wasmachine' }, { naam: 'Vaatwasser' }, { naam: 'Tv, laptop, schermen en Pi' }, { naam: 'Tv-hoek' }, { naam: 'Laptop en 2 schermen' }, { naam: 'Koffiemachine' },
  { naam: 'Magnetron' }, { naam: 'Droger' }, { naam: 'Koelkast garage', winter: true, afEnToe: true },
];
export const sleutel = (naam) => String(naam ?? '').trim().toLowerCase();
export const inWinter = (naam) => LIJST.some((x) => x.winter && sleutel(x.naam) === sleutel(naam));

const kent = (k) => (naam) => LIJST.some((x) => x[k] && sleutel(x.naam) === sleutel(naam));
export const staatAltijdAan = kent('altijd'), afEnToe = kent('afEnToe'), wisselt = kent('wisselt');
// Een eigen naam kent de lijst niet: dan zegt Remco zelf of het altijd aan staat (altijd bij de meting).
export const inLijst = (naam) => LIJST.some((x) => sleutel(x.naam) === sleutel(naam));

// Meetwaarde uit Home Assistant naar kWh of W; null als hij er niet is.
export function waarde(s) {
  const v = s?.state === '' || s?.state == null ? NaN : Number(s.state);
  if (!Number.isFinite(v)) return null;
  const unit = s.unit ?? s.attributes?.unit_of_measurement;
  return unit === 'Wh' ? v / 1000 : unit === 'MWh' || unit === 'kW' ? v * 1000 : v;
}

// "1.234,5" of "0.62" → getal, anders null.
export function getal(x) {
  const s = String(x ?? '').trim();
  if (!s) return null;
  const v = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(v) ? v : null;
}

// meting: { id, naam, start, begin, eind, stand, op, altijd? }; begin/stand = kWh-teller, op = wanneer stand is afgelezen, eind = null zolang hij loopt.
export function leesMeting(x, now = Date.now()) {
  const nee = (fout) => ({ ok: false, fout });
  const naam = String(x?.naam ?? '').replace(/\s+/g, ' ').trim(), num = (v) => (v == null || v === '' ? null : Number(v));
  const start = Math.round(Number(x?.start)), eind = num(x?.eind), begin = num(x?.begin), stand = num(x?.stand), op = num(x?.op), altijd = typeof x?.altijd === 'boolean' && !inLijst(naam) ? { altijd: x.altijd } : {};
  if (!naam) return nee('Kies een apparaat');
  if (naam.length > MAX_NAAM) return nee(`Houd de naam onder ${MAX_NAAM} tekens`);
  if (!Number.isFinite(start) || start < now - 400 * DAG) return nee('De begintijd klopt niet');
  if (start > now + 60000) return nee('De begintijd ligt in de toekomst');
  if (begin == null || !(begin >= 0 && begin < 1e6)) return nee('Vul de stand van de stekker in');
  if (eind != null && !(eind > start && eind <= now + 60000)) return nee('De eindtijd moet na de begintijd liggen');
  if ((stand == null) !== (op == null) || (eind != null && stand == null)) return nee('Vul de stand van de stekker in');
  if (stand != null && !(stand < 1e6)) return nee('De stand klopt niet');
  if (stand != null && stand < begin) return nee('De stand is lager dan bij het begin');
  if (op != null && !(op > start && op <= now + 60000)) return nee('De stand is van voor het begin');
  return { ok: true, v: { naam, start, begin, eind, stand, op, ...altijd } };
}

export const loopt = (metingen) => (metingen || []).find((m) => m.eind == null) || null;
export const overlapt = (metingen, m) => metingen.find((x) => x.id !== m.id && x.start < (m.eind ?? Infinity) && m.start < (x.eind ?? Infinity));

// kWh en duur van één meting. nu = kWh-teller van dit moment (alleen als de stekker in Home Assistant zit).
export function uitkomst(m, nu = null, now = Date.now()) {
  const live = m.eind == null && nu != null, stand = live ? nu : m.stand, op = live ? now : m.op;
  if (stand == null || op == null || op <= m.start) return null;
  if (stand < m.begin) return { lager: true };
  return { kwh: stand - m.begin, dagen: (op - m.start) / DAG, op };
}

// Per apparaat alles bij elkaar: twee keer gemeten telt samen. Onder een dag geen bedrag per jaar:
// een vriezer slaat aan en af, dus een paar uur zegt niets.
export function perApparaat(metingen, nu = null, now = Date.now()) {
  const by = new Map();
  for (const m of [...metingen].sort((a, b) => a.start - b.start)) {
    const k = sleutel(m.naam), a = by.get(k) || { naam: m.naam, kwh: 0, dagen: 0, loopt: false, altijd: staatAltijdAan(m.naam), metingen: [] };
    const u = uitkomst(m, nu, now);
    if (u && !u.lager) { a.kwh += u.kwh; a.dagen += u.dagen; }
    a.loopt ||= m.eind == null;
    if (typeof m.altijd === 'boolean' && !inLijst(m.naam)) a.altijd = m.altijd; // de nieuwste meting telt
    a.metingen.push(m);
    by.set(k, a);
  }
  return [...by.values()].map((a) => {
    const genoeg = a.dagen >= 1;
    return { ...a, genoeg, vast: a.dagen >= WEEK, perDag: genoeg ? a.kwh / a.dagen : null, perJaar: genoeg ? (a.kwh / a.dagen) * 365 : null };
  });
}
