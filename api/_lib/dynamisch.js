// Schaduwberekening: wat had je betaald met een dynamisch contract?
// Puur rekenwerk (geen I/O), zodat het te testen is. Per maand komen er sommen
// uit; de app rekent daarmee de bedragen uit (opslag en scenario kies je in de app).
//
// Per uur: afname (imp) en teruglevering (exp) in kWh, EPEX excl. btw in €/kWh.
// - vast:      Σ imp·stroom, Σ exp·stroom (saldering), Σ exp·terug (zonder saldering)
// - dynamisch: Σ imp·epex, Σ exp·epex (×1,21, + opslag + energiebelasting in de app)
// - slim laden: laad-kWh van het net in de goedkoopste uren van dezelfde avond/nacht.
import { nlParts } from './nltime.js';

const HOUR = 3600000;

// Energiebelasting stroom per kWh, INCL. btw (schijf 1). Bron: Belastingdienst /
// Prinsjesdag 2026: 2026 € 0,1108, 2027 € 0,1065.
export const EB = { 2024: 0.13165, 2025: 0.12286, 2026: 0.1108, 2027: 0.1065 };
export const ebFor = (year) => EB[year] ?? (year > 2027 ? EB[2027] : EB[2024]);

export function tariffFor(tariffs, date) {
  let t = null;
  for (const x of tariffs || []) if (x.from <= date) t = x;
  return t;
}

// --- Laden ---------------------------------------------------------------
const KW = 11; // Alfen 3-fase, ~11 kW
const WINDOW_H = 14; // aangesloten tot de volgende ochtend

// Laadsessies -> kWh per uur (gelijkmatig over de sessie).
export function evPerHour(sessions) {
  const map = new Map();
  for (const s of sessions || []) {
    const end = s.end && s.end > s.start ? s.end : s.start + (s.kwh / KW) * HOUR;
    const span = end - s.start;
    for (let h = Math.floor(s.start / HOUR) * HOUR; h < end; h += HOUR) {
      const part = (Math.min(end, h + HOUR) - Math.max(s.start, h)) / span;
      if (part > 0) map.set(h, (map.get(h) || 0) + s.kwh * part);
    }
  }
  return map;
}

// Wat kost dezelfde sessie (alleen het net-deel) als je in de goedkoopste uren laadt?
// Geeft per maand van de sessie-start { grid, actual, cheap } (kWh, Σ kWh·epex).
export function shiftSessions(sessions, gridShare, epex) {
  const out = {};
  for (const s of sessions || []) {
    const end = s.end && s.end > s.start ? s.end : s.start + (s.kwh / KW) * HOUR;
    const span = end - s.start;
    let grid = 0, actual = 0, ok = true;
    for (let h = Math.floor(s.start / HOUR) * HOUR; h < end; h += HOUR) {
      const part = (Math.min(end, h + HOUR) - Math.max(s.start, h)) / span;
      if (part <= 0) continue;
      const p = epex[h];
      if (p == null) { ok = false; break; }
      const kwh = s.kwh * part * (gridShare(h) ?? 1);
      grid += kwh;
      actual += kwh * p;
    }
    if (!ok || grid < 0.1) continue;
    const slots = [];
    const first = Math.floor(s.start / HOUR) * HOUR;
    for (let h = first; h < first + WINDOW_H * HOUR; h += HOUR) if (epex[h] != null) slots.push(epex[h]);
    slots.sort((a, b) => a - b);
    let left = grid, cheap = 0;
    for (const p of slots) {
      const k = Math.min(KW, left);
      cheap += k * p;
      left -= k;
      if (left <= 1e-9) break;
    }
    if (left > 1e-9) continue; // venster te kort: niet meetellen
    const ym = nlParts(s.start).date.slice(0, 7);
    const m = (out[ym] ||= { grid: 0, actual: 0, cheap: 0 });
    m.grid += grid;
    m.actual += actual;
    m.cheap += Math.min(cheap, actual);
  }
  return out;
}

// --- Voorbeelddata ---------------------------------------------------------
// Zon op/onder (NL-kloktijd, ~52°N) per maand, voor het verdelen van de dagopbrengst.
const SUN = [[8.7, 16.8], [8, 17.8], [7, 18.7], [6.9, 20.4], [6, 21.3], [5.4, 22], [5.7, 21.8], [6.5, 21], [7.3, 19.9], [8.1, 18.7], [8, 17], [8.7, 16.5]];
// Typische dagopbrengst (kWh) van 6,48 kWp als er geen Enphase-dag is.
const SOLAR_DAY = [3, 7, 14, 22, 27, 29, 27, 23, 16, 10, 4, 2];
// Huisverbruik (W) per klokuur, zonder auto. Ongeveer 3.100 kWh per jaar.
const HOUSE_W = [210, 190, 185, 185, 185, 210, 335, 495, 415, 305, 280, 290, 320, 305, 290, 320, 415, 625, 655, 610, 545, 480, 385, 270];

function solarShare(month, hour) {
  const [rise, set] = SUN[month - 1];
  const x = (hour + 0.5 - rise) / (set - rise);
  return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x);
}
const SHARE_SUM = SUN.map((_, i) => Array.from({ length: 24 }, (__, h) => solarShare(i + 1, h)).reduce((a, b) => a + b, 0));

// Uren [start, end) met afname/teruglevering: huis-profiel + echte zon (Enphase per dag) + laadsessies.
export function demoHours(start, end, solarWhByDate, ev) {
  const out = [];
  for (let t = start; t < end; t += HOUR) {
    const { date, hour } = nlParts(t);
    const month = Number(date.slice(5, 7));
    const dayKwh = solarWhByDate[date] != null ? solarWhByDate[date] / 1000 : SOLAR_DAY[month - 1];
    const solar = (dayKwh * solarShare(month, hour)) / SHARE_SUM[month - 1];
    const season = 1 + 0.18 * Math.cos((2 * Math.PI * (month - 1)) / 12);
    const house = (HOUSE_W[hour] * season) / 1000;
    const load = house + (ev.get(t) || 0);
    const self = Math.min(load, solar);
    out.push({ t, imp: load - self, exp: solar - self, zon: solar, huis: house });
  }
  return out;
}

// Zondeel per laadsessie. Per uur geldt: eerst het huis, dan de auto. Wat de meter in dat uur
// afnam, komt dus eerst voor rekening van de auto; de rest was eigen zon.
// imp: Map uur -> gemeten afname (kWh). Ontbreekt een uur, dan de schatting van demoHours.
export function sunSplit(all, list, imp, solarWhByDate) {
  const ev = evPerHour(all);
  const cache = new Map();
  const share = (h) => {
    if (!cache.has(h)) {
      const real = imp.get(h);
      const grid = real ?? demoHours(h, h + HOUR, solarWhByDate, ev)[0].imp;
      cache.set(h, { sun: Math.max(0, 1 - grid / ev.get(h)), real: real != null });
    }
    return cache.get(h);
  };
  return list.map((s) => {
    let sun = 0, real = true;
    for (const [h, kwh] of evPerHour([s])) {
      const x = share(h);
      sun += kwh * x.sun;
      real &&= x.real;
    }
    return { ...s, sun: Math.round(sun * 1000) / 1000, sunQ: real ? 'gemeten' : 'geschat' };
  });
}

// --- Einde salderen -----------------------------------------------------------
// Hoeveel kWh je over een heel jaar wegstreept (het kleinste van afname en teruglevering). Alleen dat deel
// verliest waarde als salderen stopt; wat je meer teruglevert dan afneemt, kreeg al de vergoeding.
// meter: Map uur -> { imp, exp }. Ontbrekende uren zijn geschat (demoHours). Hoeveel het huis en de auto dan
// vragen is onzeker, dus daar komt een bereik uit: huis ± 25%, auto ± 50% zolang er geen echte laadsessies zijn.
export function saldeerJaar(end, meter, solarWhByDate, sessions, echteSessies, dagen = 365) {
  const start = end - dagen * 24 * HOUR;
  const ev = evPerHour(sessions);
  const auto = echteSessies ? [1] : [0.5, 1.5];
  const cases = [0.75, 1.25].flatMap((h) => auto.map((a) => ({ h, a, imp: 0, exp: 0 })));
  let uren = 0;
  for (const u of demoHours(start, end, solarWhByDate, ev)) {
    const m = meter.get(u.t);
    if (m) uren += 1;
    for (const c of cases) {
      const net = u.huis * c.h + (ev.get(u.t) || 0) * c.a - u.zon;
      c.imp += m ? m.imp : Math.max(0, net);
      c.exp += m ? m.exp : Math.max(0, -net);
    }
  }
  const kwh = cases.map((c) => Math.round(Math.min(c.imp, c.exp)));
  return { laag: Math.min(...kwh), hoog: Math.max(...kwh), gemeten: Math.floor(uren / 24), dagen };
}

// --- Optellen per maand ------------------------------------------------------
export function monthSums(ym, hours, epex, tariffs) {
  const m = { month: ym, hours: 0, imp: 0, exp: 0, impEpex: 0, expEpex: 0, fixImp: 0, fixExpS: 0, fixExpT: 0, fixKost: 0, noTariff: 0, eb: ebFor(Number(ym.slice(0, 4))) };
  for (const h of hours) {
    const p = epex[h.t];
    if (p == null) continue; // zonder prijs niet vergelijkbaar
    const t = tariffFor(tariffs, nlParts(h.t).date);
    m.hours += 1;
    m.imp += h.imp;
    m.exp += h.exp;
    m.impEpex += h.imp * p;
    m.expEpex += h.exp * p;
    if (t?.stroom == null) { m.noTariff += 1; continue; }
    m.fixImp += h.imp * t.stroom;
    m.fixExpS += h.exp * t.stroom;
    m.fixExpT += h.exp * (t.terug ?? 0);
    m.fixKost += h.exp * (t.kost ?? 0);
  }
  for (const k of ['imp', 'exp', 'impEpex', 'expEpex', 'fixImp', 'fixExpS', 'fixExpT', 'fixKost']) m[k] = Math.round(m[k] * 1000) / 1000;
  return m;
}
