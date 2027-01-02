// Vast vs dynamisch: bedragen uit de maandsommen van /api/thuis/dynamisch.
// Alleen stroomkosten per kWh; bij vast ook de terugleverkosten over elke teruggeleverde kWh. Vaste leveringskosten, netbeheer en de
// heffingskorting tellen niet mee (verschillen per leverancier, niet per uur).
import { zonWaarde, SALDERING_END } from "../calc.js";

const BTW = 1.21;
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const daysIn = (ym) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();

// Wat het einde van salderen per jaar kost: { laag, hoog } in euro's, of null zonder tarief vanaf 2027.
// Terugleverkosten betaal je met en zonder salderen, dus die vallen weg.
// Met een ingevulde jaarafrekening telt die, in plaats van de schatting: het kleinste van afname en teruglevering.
export function saldeerKosten(data, nota) {
  const s = data?.saldeer, t = data?.tariff2027;
  if (!s || !(t?.from >= SALDERING_END) || t.stroom == null || t.terug == null) return null;
  const echt = nota?.af != null && nota?.terug != null ? Math.min(nota.af, nota.terug) : null;
  const heel = s.gemeten >= s.dagen - 5; // (bijna) alles gemeten: geen schatting meer
  const rond = (kwh) => { const stap = heel || echt != null ? 10 : 50; return Math.round((kwh * (t.stroom - t.terug)) / stap) * stap; };
  const kwhLaag = echt ?? s.laag, kwhHoog = echt ?? s.hoog;
  return { laag: rond(kwhLaag), hoog: rond(kwhHoog), kwhLaag, kwhHoog, nota: echt != null, heel, gemeten: s.gemeten, dagen: s.dagen, perKwh: t.stroom - t.terug };
}

// scenario "met" = zoals nu (saldering, tarieven en belasting van die maand)
// scenario "zonder" = hetzelfde jaar alsof saldering al gestopt is (tarieven en belasting 2027)
export function compare(data, { scenario = "met", opslag = 0.02 } = {}) {
  if (!data?.months?.length) return null;
  const t27 = data.tariff2027 || data.tariffNow, terug27 = zonWaarde(t27, SALDERING_END); // na terugleverkosten
  const fixedOk = scenario === "met" ? data.months.some((m) => m.hours > m.noTariff) : t27?.stroom != null && terug27 != null;
  const rows = data.months.map((m) => {
    const eb = scenario === "met" ? m.eb : data.eb2027;
    const dynImp = m.impEpex * BTW + m.imp * (opslag + eb);
    const dynExp = m.expEpex * BTW + (scenario === "met" ? m.exp * eb : 0);
    const fixed = !fixedOk ? null : scenario === "met" ? m.fixImp - m.fixExpS + (m.fixKost || 0) : m.imp * t27.stroom - m.exp * terug27;
    const dyn = dynImp - dynExp;
    const slim = m.evGrid ? (m.evEpex - m.evCheap) * BTW : 0;
    const [y, mo] = m.month.split("-");
    return {
      month: m.month,
      label: MONTHS[+mo - 1],
      title: `${MONTHS[+mo - 1]} ${y}`,
      partial: m.hours < daysIn(m.month) * 24 - 2,
      imp: m.imp,
      exp: m.exp,
      fixed,
      dyn,
      diff: fixed == null ? null : dyn - fixed,
      slim,
      avgEpex: m.imp ? (m.impEpex / m.imp) * BTW : null,
    };
  });
  const sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
  const imp = sum("imp"), exp = sum("exp");
  let fixed = fixedOk ? sum("fixed") : null;
  let dyn = sum("dyn");
  // Saldering is per jaar: meer teruggeleverd dan afgenomen? Dat overschot krijgt
  // bij vast alleen de terugleververgoeding en bij dynamisch geen belastingteruggave.
  const surplus = scenario === "met" ? Math.max(0, exp - imp) : 0;
  if (surplus > 0) {
    const t = data.tariffNow;
    if (fixed != null && t?.stroom != null) fixed += surplus * (t.stroom - (t.terug ?? 0));
    dyn += surplus * (data.months.at(-1)?.eb ?? data.eb2027);
  }
  const slim = sum("slim");
  return {
    rows,
    fixed,
    dyn,
    diff: fixed == null ? null : dyn - fixed,
    slim,
    imp,
    exp,
    surplus,
    first: rows[0]?.title,
    last: rows.at(-1)?.title,
    n: rows.length,
    partialLast: rows.at(-1)?.partial,
  };
}
