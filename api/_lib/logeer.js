// Nachten niet thuis en de auto, zonder React: gedeeld door de Thuis-app en de avondmelding.
// Vraag: haalt de auto het van de laatste keer thuis laden tot je weer thuis bent? Op de logeerplek
// is geen laadpaal. Afstanden naar het werk gelden vanaf thuis; vanaf de logeerplek scheelt dat weinig.
import { isWorkday, isHomeDay, destFor, shiftDate } from "./week.js";

export const KM_PER_PCT = 3.25; // Enyaq 85, winter en snelweg: 325 km vol (ev-database.org)
export const BATTERY_KWH = 77;
export const RESERVE_PCT = 10; // zoveel moet er altijd over zijn
export const ENKEL_KM = 70; // terugval zolang een afstand onbekend is
export const LEAVE = "12:00"; // vrije dag: zo laat ga je weg
export const BACK = "18:00"; // zo laat ben je weer thuis, en rijd je na je werk

export const kppOf = (car) => (car?.live && car.range > 0 && car.soc >= 10 ? car.range / car.soc : KM_PER_PCT);
export const rideDay = (week, date) => isWorkday(week, date) && !isHomeDay(week, date);

// Eerstvolgende (of lopende) reeks nachten niet thuis, binnen `days` dagen.
// at = "YYYY-MM-DDTHH:MM" in NL-tijd. departOf(date) = vertrek van huis op een werkdag.
// carHome: staat de auto thuis volgens de Škoda (null = onbekend).
export function findTrip(week, { at, days = 14, departOf = () => null, carHome = null }) {
  const today = at.slice(0, 10);
  const weg = new Set(week.nights || []);
  for (let from = shiftDate(today, -1); from <= shiftDate(today, days); from = shiftDate(from, 1)) {
    if (!weg.has(from)) continue;
    let to = shiftDate(from, 1);
    while (weg.has(to)) to = shiftDate(to, 1);
    if (to <= today && (`${to}T${BACK}` <= at || carHome === true)) { from = shiftDate(to, -1); continue; } // al terug
    const leave = (rideDay(week, from) && departOf(from)) || LEAVE;
    const away = from < today || (from === today && (carHome != null ? !carHome : `${from}T${leave}` <= at));
    return { from, to, leave, back: BACK, away, legs: tripLegs(week, from, to, leave) };
  }
  return null;
}

// Alle ritten van vertrek tot weer thuis: [{ date, hm, dest }]. hm = wanneer de rit voorbij is.
// dest = bestemming (null = werkdag zonder gekozen bestemming); stay = rit tussen huis en logeerplek.
export function tripLegs(week, from, to, leave = LEAVE) {
  const out = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    if (rideDay(week, date)) {
      const dest = destFor(week, date);
      out.push({ date, hm: week.arrive, dest }, { date, hm: BACK, dest });
    } else if (date === from || date === to) out.push({ date, hm: date === from ? leave : BACK, stay: true, km: week.stayKm });
  }
  return out;
}

// Accu over de ritten die nog komen. start = % aan het begin, km = { [place-id]: enkele reis }.
//   needPct  = verbruik in %            limit = laadlimiet die genoeg is (per 10%, max 100)
//   laag     = dag waarop hij onder de reserve komt, null als het past
//   bijKwh   = wat je dan onderweg moet laden om met reserve thuis te komen
export function tripEnergy(legs, { at, start, kpp = KM_PER_PCT, km = {} }) {
  let total = 0, soc = start, laag = null, exact = true;
  for (const l of legs) {
    if (`${l.date}T${l.hm}` <= at) continue;
    const d = l.stay ? l.km : km[l.dest?.id];
    if (d == null) exact = false;
    total += d ?? ENKEL_KM;
    soc = start - total / kpp;
    if (soc < RESERVE_PCT && !laag) laag = l.date;
  }
  const needPct = total / kpp;
  return {
    km: Math.round(total), exact, needPct, end: soc, laag,
    limit: Math.min(100, Math.max(50, Math.ceil((needPct + RESERVE_PCT) / 10 - 1e-9) * 10)),
    past: needPct + RESERVE_PCT <= 100,
    bijKwh: laag ? Math.ceil(((RESERVE_PCT - soc) / 100) * BATTERY_KWH) : 0,
  };
}

const dagNaam = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" });

// Avond vóór vertrek: één melding. Bewust zonder "je bent weg" of adres, want een ntfy-topic is
// leesbaar voor wie de naam kent. null = morgen begint er geen reeks.
export async function autoMelding(week, { today, kmOf }) {
  const from = shiftDate(today, 1), at = `${from}T00:00`;
  if (!week.nights?.includes(from) || week.nights.includes(today)) return null;
  const trip = findTrip(week, { at });
  if (trip?.from !== from) return null;
  const km = {};
  for (const l of trip.legs) if (l.dest) km[l.dest.id] ??= await kmOf(l.date, l.dest).catch(() => null);
  const e = tripEnergy(trip.legs, { at, start: 100, km });
  const rit = `Je rijdt ${e.exact ? "" : "ongeveer "}${e.km} km tot en met ${dagNaam(trip.to)}.`;
  return {
    from,
    title: `Auto vanavond aan de paal, tot ${e.limit}%`,
    body: e.past
      ? `${rit} Met ${e.limit}% houd je minstens ${RESERVE_PCT}% over.`
      : `${rit} Vol is niet genoeg: laad uiterlijk ${dagNaam(e.laag)} onderweg bij, samen zo'n ${e.bijKwh} kWh.`,
  };
}
