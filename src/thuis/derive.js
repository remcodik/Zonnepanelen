// Afgeleide cijfers uit de echte data (Enphase, EPEX, verwachting, tarieven).
import { calibrate, euroValue, tariffFor, zonWaarde, SALDERING_END } from "../calc.js";
import { checkDay } from "../../api/_lib/anomaly.js";
import { nlDate, nlHour, addDays } from "./format.js";

export function solar(d) {
  const today = nlDate();
  const year = today.slice(0, 4);
  const prevYear = String(Number(year) - 1);
  const hist = (d.history?.days || []).filter((x) => x.date < today);
  const todayWh = d.summary?.energy_today_wh ?? null;
  const all = todayWh != null ? [...hist, { date: today, wh: todayWh }] : hist;
  const best = hist.reduce((b, x) => (!b || x.wh > b.wh ? x : b), null);
  const sumWhere = (f) => all.filter(f).reduce((a, x) => a + x.wh, 0);
  const md = today.slice(5);
  const ytd = sumWhere((x) => x.date.startsWith(year));
  const prevYtd = sumWhere((x) => x.date.startsWith(prevYear) && x.date.slice(5) <= md);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    return {
      l: "JFMAMJJASOND"[i],
      cur: sumWhere((x) => x.date.startsWith(`${year}-${m}`)),
      prev: sumWhere((x) => x.date.startsWith(`${prevYear}-${m}`)),
      future: `${year}-${m}` > today.slice(0, 7),
      partial: `${year}-${m}` === today.slice(0, 7),
    };
  });
  // Heatmap van dit jaar: 5 niveaus t.o.v. de beste dag van het jaar.
  const yearDays = all.filter((x) => x.date.startsWith(year));
  const maxWh = Math.max(1, ...yearDays.map((x) => x.wh));
  const byDate = Object.fromEntries(yearDays.map((x) => [x.date, x.wh]));
  const jan1 = new Date(`${year}-01-01T12:00:00Z`);
  const lead = (jan1.getUTCDay() + 6) % 7; // maandag = 0
  const cells = Array.from({ length: lead }, () => "lx");
  for (let dt = `${year}-01-01`; dt <= today; dt = addDays(dt, 1)) {
    const wh = byDate[dt];
    cells.push(wh == null || wh === 0 ? "l0" : `l${Math.min(5, 1 + Math.floor((wh / maxWh) * 5))}`);
  }
  // Blokken van >= 3 dagen zonder opbrengst dit jaar (storingen).
  const outages = [];
  let run = null;
  for (const x of yearDays) {
    if (x.wh === 0) run = run ? { ...run, to: x.date, n: run.n + 1 } : { from: x.date, to: x.date, n: 1 };
    else {
      if (run?.n >= 3) outages.push(run);
      run = null;
    }
  }
  if (run?.n >= 3) outages.push(run);
  const tariffs = d.settings?.tariffs || [];
  const value = tariffs.length ? euroValue(yearDays, tariffs) : null;
  return {
    today, year, prevYear, all, hist, best, ytd, prevYtd, months, cells, outages, value,
    dayCount: yearDays.length,
    lifetime: d.summary?.energy_lifetime_wh ?? null,
    todayWh,
    first: hist[0]?.date,
  };
}

// Klopt de opbrengst van gisteren, en meldt Enphase geen storing? Anders null.
export function zonAlert(d) {
  const today = nlDate();
  const hist = (d.history?.days || []).filter((x) => x.date < today);
  const a = hist.length ? checkDay(hist, addDays(today, -1)) : null;
  // Gisteren komt pas in de loop van de nacht binnen: ontbreken telt vanaf 8 uur.
  if (a && !(a.reason === "geen data" && nlHour() < 8)) return a;
  const st = d.summary?.status;
  return st && st !== "normal" ? { reason: "status", status: st } : null;
}

// Alle jaren naast elkaar, elk tot en met de dag van vandaag. bereik: "maand" of "jaar".
// vanaf: eerste meetdag, als het meten pas halverwege de periode begon.
export function zonJaren(s, bereik) {
  const md = s.today.slice(5), mm = md.slice(0, 2), eerste = s.all[0]?.date;
  const by = {};
  for (const x of s.all) {
    if (bereik === "maand" && x.date.slice(5, 7) !== mm) continue;
    const y = x.date.slice(0, 4), r = (by[y] ||= { year: y, wh: 0, totaal: 0 });
    r.totaal += x.wh;
    if (x.date.slice(5) <= md) r.wh += x.wh;
  }
  const start = bereik === "maand" ? `${mm}-01` : "01-01";
  return Object.values(by)
    .filter((r) => eerste <= `${r.year}-${md}`)
    .map((r) => ({ ...r, vanaf: eerste > `${r.year}-${start}` ? eerste : null }))
    .sort((a, b) => (a.year < b.year ? 1 : -1));
}

// Per maand de waarde van de zon in 2026 (met salderen) en in 2027 (zonder), in euro; null zonder tarief.
// geschat: die maand van 2027 is nog niet voorbij, dus telt de zon van dezelfde maand in 2026.
export function saldeerMaanden(s, tariffs, deel) {
  const van = (ym) => s.all.filter((x) => x.date.startsWith(ym));
  const waarde = (days) => { const v = euroValue(days, tariffs || [], deel); return v.covered && v.covered === v.total ? v.eur : null; };
  const wh = (days) => days.reduce((a, x) => a + x.wh, 0);
  return MONTHS_NL.map((kort, i) => {
    const mm = String(i + 1).padStart(2, "0"), d26 = van(`2026-${mm}`), d27 = van(`2027-${mm}`);
    const geschat = s.today.slice(0, 7) <= `2027-${mm}` || !d27.length;
    const naam = new Date(Date.UTC(2026, i, 1)).toLocaleDateString("nl-NL", { month: "long", timeZone: "UTC" });
    return {
      ym: `2026-${mm}`, kort, naam: naam[0].toUpperCase() + naam.slice(1), geschat, wh26: wh(d26), wh27: geschat ? null : wh(d27), met: waarde(d26),
      zonder: waarde(geschat ? d26.map((x) => ({ ...x, date: `2027${x.date.slice(4)}` })) : d27), leeg: !d26.length,
    };
  }).filter((x) => !x.leeg);
}

export function expectation(d) {
  const today = nlDate();
  const rad = d.forecast?.days || [];
  const factor = calibrate((d.history?.days || []).filter((x) => x.date < today), rad, today);
  if (factor == null) return null;
  const on = (date) => rad.find((x) => x.date === date)?.rad_mj;
  const t = on(today), m = on(addDays(today, 1));
  return { today: t != null ? t * factor : null, tomorrow: m != null ? m * factor : null, place: d.forecast?.place?.name };
}

// Uurprijzen vandaag + morgen, met uur in NL-tijd.
export function priceHours(d) {
  const list = [...(d.prices?.today?.hours || []), ...(d.prices?.tomorrow?.hours || [])];
  const today = nlDate();
  return list.map((p) => ({ ...p, date: nlDate(p.t), hour: nlHour(p.t), tomorrow: nlDate(p.t) !== today }));
}

export function prices(d) {
  const hours = priceHours(d);
  if (!hours.length) return null;
  const now = Date.now();
  const idx = hours.findIndex((h) => now >= h.t && now < h.t + 3600000);
  const todays = hours.filter((h) => !h.tomorrow);
  const avg = todays.reduce((a, h) => a + h.price, 0) / (todays.length || 1);
  const ahead = hours.filter((h) => h.t + 3600000 > now);
  const pickFrom = hours.some((h) => h.tomorrow) ? hours.filter((h) => h.tomorrow) : ahead;
  const min = pickFrom.reduce((b, h) => (!b || h.price < b.price ? h : b), null);
  const max = pickFrom.reduce((b, h) => (!b || h.price > b.price ? h : b), null);
  const lo = Math.min(...hours.map((h) => h.price)), hi = Math.max(...hours.map((h) => h.price));
  return { hours, idx, now: hours[idx] || null, avg, min, max, lo, hi, hasTomorrow: hours.some((h) => h.tomorrow) };
}

export function salderingDays() {
  const ms = new Date(`${SALDERING_END}T00:00:00+01:00`).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86400000));
}

// Reeksen voor de opbrengstgrafiek per periode, met een conclusiezin.
const MONTHS_NL = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const k1 = (wh) => (wh / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 });
const k0 = (wh) => Math.round(wh / 1000).toLocaleString("nl-NL");
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const shortDay = (iso) => `${Number(iso.slice(8))} ${MONTHS_NL[Number(iso.slice(5, 7)) - 1]}`;

export function solarSeries(s, period) {
  const by = Object.fromEntries(s.all.map((x) => [x.date, x.wh]));
  const sumRange = (from, to) => {
    let t = 0;
    for (let dt = from; dt <= to; dt = addDays(dt, 1)) t += by[dt] || 0;
    return t;
  };
  const lastYear = (iso) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`;
  if (period === "dag") {
    const bars = [];
    for (let i = 29; i >= 0; i--) {
      const dt = addDays(s.today, -i);
      bars.push({ key: dt, label: i % 7 === 0 ? String(Number(dt.slice(8))) : "", title: shortDay(dt), value: by[dt] ?? null, dim: i === 0 });
    }
    const past = bars.slice(0, -1).filter((b) => b.value != null);
    const avg = past.reduce((a, b) => a + b.value, 0) / (past.length || 1);
    const y = by[addDays(s.today, -1)];
    const text = y != null ? `Gisteren ${k1(y)} kWh, ${y >= avg ? "boven" : "onder"} het gemiddelde van ${k1(avg)} kWh per dag deze maand.` : "";
    return { bars, text, kpi: y != null ? { pct: pct(y, avg), label: "gisteren t.o.v. gemiddelde" } : null };
  }
  if (period === "week") {
    const bars = [];
    for (let i = 11; i >= 0; i--) {
      const to = addDays(s.today, -7 * i), from = addDays(to, -6);
      bars.push({ key: from, label: i % 3 === 0 ? String(Number(from.slice(8))) : "", title: `${shortDay(from)} – ${shortDay(to)}`, value: sumRange(from, to), prev: sumRange(lastYear(from), lastYear(to)), dim: i === 0 });
    }
    const a = bars.slice(-4).reduce((t, b) => t + b.value, 0), b = bars.slice(-4).reduce((t, x) => t + (x.prev || 0), 0);
    const d = pct(a, b);
    return { bars, kpi: d != null ? { pct: d, label: "laatste 4 weken t.o.v. vorig jaar" } : null, text: d != null ? `Laatste 4 weken ${k0(a)} kWh, ${Math.abs(d)}% ${d >= 0 ? "meer" : "minder"} dan dezelfde weken vorig jaar.` : `Laatste 4 weken ${k0(a)} kWh.` };
  }
  if (period === "jaar") {
    const years = [...new Set(s.all.map((x) => x.date.slice(0, 4)))].sort();
    const bars = years.map((y) => ({ key: y, label: `'${y.slice(2)}`, title: y, value: s.all.filter((x) => x.date.startsWith(y)).reduce((t, x) => t + x.wh, 0), dim: y === s.year || y === s.first?.slice(0, 4) }));
    const full = bars.filter((b) => !b.dim);
    const best = full.reduce((m, b) => (!m || b.value > m.value ? b : m), null);
    return { bars, kpi: best ? { pct: pct(s.ytd, s.prevYtd), label: `${s.year} t.o.v. ${s.prevYear} op dezelfde dag` } : null, text: best ? `Beste volle jaar: ${best.key} met ${k0(best.value)} kWh. Lichte staven zijn niet compleet.` : "Nog geen volledig jaar gemeten." };
  }
  // maand
  const bars = s.months.map((m, i) => ({ key: String(i), label: m.l, title: `${MONTHS_NL[i]} ${s.year}`, value: m.future ? null : m.cur, prev: m.prev, dim: m.partial }));
  const cm = s.today.slice(0, 7);
  const cur = sumRange(`${cm}-01`, s.today), prev = sumRange(lastYear(`${cm}-01`), lastYear(s.today));
  const d = pct(cur, prev);
  return { bars, kpi: d != null ? { pct: d, label: `${MONTHS_NL[Number(cm.slice(5)) - 1]} t.o.v. vorig jaar` } : null, text: `${MONTHS_NL[Number(cm.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase())} tot nu ${k0(cur)} kWh${d != null ? `, ${Math.abs(d)}% ${d >= 0 ? "meer" : "minder"} dan vorig jaar tot dezelfde dag` : ""}.` };
}

// Eén conclusiezin bovenaan Inzicht > Zon.
export function solarHeadline(s) {
  const d = pct(s.ytd, s.prevYtd);
  if (d == null) return `${s.year} tot nu ${k0(s.ytd)} kWh opgewekt.`;
  const lost = s.outages.reduce((t, o) => t + o.n, 0);
  let txt = `${s.year} ligt ${Math.abs(d)}% ${d >= 0 ? "voor op" : "achter op"} ${s.prevYear}`;
  if (d < 0 && lost) txt += `, vooral door ${lost} dagen zonder opbrengst`;
  if (s.value) txt += `. Waarde dit jaar ≈ €${Math.round(s.value.eur).toLocaleString("nl-NL")}`;
  return `${txt}.`;
}

// ---------------------------------------------------------------------------
// Slim laden: vol vóór vertrek, met zoveel mogelijk eigen zon.
// 1. Per uur tot vertrek: verwachte zon (uur-instraling × eigen ijkfactor)
//    min. huisverbruik = overschot.
// 2. "Zon eerst": laad in uren met overschot. De Alfen laadt 3-fase, minimaal
//    6 A = 4,1 kW. Is het overschot kleiner, dan vult het net aan tot 4,1 kW;
//    alleen uren met >= MIN_SUN_KW overschot tellen mee.
// 3. Rest: goedkoopste uren (EPEX) vóór vertrek.
// De laadsnelheid is wat de auto nu van het net trekt, anders die van de laatste laadbeurt
// (/api/thuis/laadsnelheid), anders 11 kW. Alle kWh zijn aan de meter, dus met laadverlies.
// Geldwaarde met jouw tarieven: elke kWh in de auto vergoedt de werkgever
// (laadtarief). Zon kost je wat hij anders had opgebracht (tot 2027 door salderen het
// stroomtarief, daarna de terugleververgoeding), net kost het stroomtarief.
// kWh aan de meter per % accu: de ADAC mat 87,8 kWh voor een volle lading van de 77 kWh in een Enyaq 85x
// (3-fase, 16 A), dus 14% meer dan er in de accu komt. Zachter laden kost waarschijnlijk iets meer; dat is niet gemeten.
export const CAR = { maxKw: 11, minKw: 4.14, kwhPerPct: 0.878 };
const MIN_SUN_KW = 2.5;
export const SPELING = 2; // zoveel % onder de limiet telt als vol: de auto stopt en meldt niet op de procent nauwkeurig
const HOUSE_KW = 0.4; // tot HomeWizard echt meet

function hourKey(ts) {
  return `${nlDate(ts)}T${String(nlHour(ts)).padStart(2, "0")}`;
}

export function chargePlanner(d, car, { departure, mode = "zon", houseKw }) {
  const now = Date.now();
  const factor = calibrate((d.history?.days || []).filter((x) => x.date < nlDate()), d.forecast?.days || [], nlDate()) ?? 1.4; // ~kWh per MJ/m² voor 6,48 kWp
  const rad = Object.fromEntries((d.forecast?.hours || []).map((h) => [h.t.slice(0, 13), h.w]));
  const priceBy = Object.fromEntries(priceHours(d).map((h) => [hourKey(h.t), h.price]));
  const t = tariffFor(d.settings?.tariffs, nlDate());
  const need = car.soc == null || car.target - car.soc <= SPELING ? 0 : Math.max(0, (car.target - car.soc) * CAR.kwhPerPct); // accu onbekend: geen advies
  const house = houseKw ?? HOUSE_KW;
  const maxKw = Math.min(CAR.maxKw, car.laadKw ?? car.vorigeKw ?? CAR.maxKw);

  // Uurslots van het huidige uur tot vertrek.
  const slots = [];
  const start = Math.floor(now / 3600000) * 3600000;
  for (let ts = start; ts < departure && slots.length < 72; ts += 3600000) {
    const key = hourKey(ts);
    const next = hourKey(ts + 3600000); // Open-Meteo: waarde = gemiddelde vorige uur
    const w = rad[next] ?? 0;
    const pv = ((w * 3600) / 1e6) * factor; // kWh in dit uur
    const frac = ts < now ? (ts + 3600000 - now) / 3600000 : Math.min(1, (departure - ts) / 3600000);
    slots.push({ ts, key, hour: nlHour(ts), date: nlDate(ts), pv, surplus: Math.max(0, pv - house) * frac, price: priceBy[key] ?? null, frac, sun: 0, grid: 0 });
  }

  let left = need;
  if (mode === "direct") {
    for (const s of slots) {
      if (left <= 0) break;
      const e = Math.min(left, maxKw * s.frac);
      s.sun = Math.min(e, s.surplus);
      s.grid = e - s.sun;
      left -= e;
    }
  } else {
    if (mode === "zon") {
      // Zonnigste uren eerst vullen.
      const sunny = slots.filter((s) => s.surplus >= MIN_SUN_KW * s.frac).sort((a, b) => b.surplus - a.surplus);
      for (const s of sunny) {
        if (left <= 0) break;
        const e = Math.min(left, Math.max(Math.min(CAR.minKw, maxKw) * s.frac, Math.min(maxKw * s.frac, s.surplus)));
        s.sun = Math.min(e, s.surplus);
        s.grid = e - s.sun;
        left -= e;
      }
    }
    // Rest in de goedkoopste uren (onbekende prijs = achteraan).
    const rest = slots.filter((s) => s.sun + s.grid === 0).sort((a, b) => (a.price ?? 9) - (b.price ?? 9) || a.ts - b.ts);
    for (const s of rest) {
      if (left <= 0) break;
      const e = Math.min(left, maxKw * s.frac);
      s.grid = e;
      left -= e;
    }
  }

  const sun = slots.reduce((a, s) => a + s.sun, 0);
  const grid = slots.reduce((a, s) => a + s.grid, 0);
  const charged = sun + grid;
  const active = slots.filter((s) => s.sun + s.grid > 0.01);
  const lastActive = active.reduce((m, s) => (!m || s.ts > m.ts ? s : m), null);
  const vergoeding = t?.laad ?? null;
  const zonPrijs = zonWaarde(t, nlDate()) ?? 0;
  const money =
    vergoeding != null && t?.stroom != null
      ? { vergoed: charged * vergoeding, zonKost: sun * zonPrijs, netKost: grid * t.stroom, netto: charged * vergoeding - sun * zonPrijs - grid * t.stroom }
      : null;
  const finalSoc = Math.min(car.target, car.soc + charged / CAR.kwhPerPct);
  const pvTotal = slots.reduce((a, s) => a + s.pv * s.frac, 0);
  return {
    maxKw, slots, need, sun, grid, charged, active, money, pvTotal,
    sunShare: charged > 0 ? Math.round((sun / charged) * 100) : 0,
    short: Math.max(0, left), finalSoc,
    first: active[0]?.ts ?? null,
    readyAt: lastActive ? Math.max(lastActive.ts, now) + Math.min(1, (lastActive.sun + lastActive.grid) / (lastActive.sun > 0 ? Math.max(Math.min(CAR.minKw, maxKw), lastActive.sun + lastActive.grid) : maxKw)) * 3600000 : now,
  };
}

// Volgende vertrekmoment: uit de agenda (start − reistijd − 5 min) of handmatig.
export function nextDeparture({ dayOffset, hhmm }) {
  const base = addDays(nlDate(), dayOffset);
  const [h, m] = hhmm.split(":").map(Number);
  // NL-tijd naar UTC: probeer +1 en +2 (winter/zomer).
  for (const off of [1, 2]) {
    const ts = Date.parse(`${base}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`) - off * 3600000;
    if (nlHour(ts) === h) return ts;
  }
  return Date.parse(`${base}T${hhmm}:00Z`);
}
