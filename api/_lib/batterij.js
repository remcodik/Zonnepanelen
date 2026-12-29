// Wat zou een thuisbatterij doen met jouw stroom, en wat doen de alternatieven? Puur rekenwerk (geen I/O), alles in kWh;
// de app maakt er euro's van. Per uur over de afgelopen 365 dagen: gemeten afname en teruglevering waar die er zijn,
// anders de schatting van demoHours (echte zonopbrengst per dag, gemiddeld huis, laadbeurten).
import { nlParts } from './nltime.js';
import { demoHours, evPerHour } from './dynamisch.js';

const HOUR = 3600000;

// kwh = bruikbaar, kw = laden en ontladen, rend = wat er van een geladen kWh weer uitkomt.
export const MATEN = [
  { id: 'stek2', kwh: 2.5, kw: 0.8, rend: 0.75 },
  { id: 'stek5', kwh: 4.6, kw: 0.8, rend: 0.78 },
  { id: 'stek10', kwh: 9.2, kw: 1.6, rend: 0.78 },
  { id: 'vast10', kwh: 9.5, kw: 4.5, rend: 0.85 },
];

// Laadt met wat anders het net op gaat, ontlaadt zodra er stroom van het net nodig is.
export function batterij(uren, { kwh, kw, rend }) {
  const e = Math.sqrt(rend);
  let vol = 0, erin = 0, eruit = 0;
  for (const u of uren) {
    const op = Math.min(u.exp, kw, (kwh - vol) / e);
    vol += op * e;
    erin += op;
    const af = Math.min(u.imp, kw, vol * e);
    vol -= af / e;
    eruit += af;
  }
  return { erin, eruit };
}

// De auto in het weekend overdag laten laden op een laag vermogen, zolang het dak genoeg overhoudt.
// Geeft de kWh die dan van het dak komt in plaats van het net.
const AUTO_KW = 4.2; // laagste vermogen op 3 fasen
const AUTO_OVER = 2; // zoveel moet het dak in dat uur overhouden
export function autoOpZon(uren, ev) {
  const weken = new Map();
  for (const u of uren) {
    const w = Math.floor((u.t / HOUR / 24 + 3) / 7); // week begint op maandag
    const x = weken.get(w) || { nodig: 0, zon: [] };
    weken.set(w, x);
    x.nodig += Math.min(ev.get(u.t) || 0, u.imp);
    if ([0, 6].includes(new Date(`${nlParts(u.t).date}T12:00:00Z`).getUTCDay()) && u.exp >= AUTO_OVER) x.zon.push(Math.min(u.exp, AUTO_KW));
  }
  let som = 0;
  for (const { nodig, zon } of weken.values()) {
    let over = nodig;
    for (const z of zon.sort((a, b) => b - a)) {
      if (over <= 0) break;
      som += z * Math.min(1, over / AUTO_KW);
      over -= AUTO_KW;
    }
  }
  return som;
}

// meter: Map uur -> { imp, exp }. Het huisverbruik in geschatte uren is onzeker (± 25%), dus alles komt eruit als [laag, hoog].
export function batterijJaar(end, meter, solarWhByDate, sessions, dagen = 365) {
  const ev = evPerHour(sessions);
  const schat = demoHours(end - dagen * 24 * HOUR, end, solarWhByDate, ev);
  const cases = [0.75, 1.25].map((h) => {
    const uren = schat.map((u) => {
      const m = meter.get(u.t), net = m ? m.imp - m.exp : u.huis * h + (ev.get(u.t) || 0) - u.zon;
      return { t: u.t, zon: u.zon, net, imp: m ? m.imp : Math.max(0, net), exp: m ? m.exp : Math.max(0, -net) };
    });
    const tel = (f) => uren.reduce((n, u) => n + f(u), 0);
    const imp = tel((u) => u.imp), exp = tel((u) => u.exp);
    // Minder panelen: extra afname en gemiste teruglevering.
    const minder = (deel) => {
      const i = tel((u) => Math.max(u.imp, u.net + u.zon * deel)), e = tel((u) => Math.min(u.exp, Math.max(0, -(u.net + u.zon * deel))));
      return { afname: i - imp, terug: exp - e };
    };
    return { imp, exp, maten: MATEN.map((m) => batterij(uren, m)), auto: autoOpZon(uren, ev), half: minder(0.5), uit: minder(1) };
  });
  const paar = (f) => { const x = cases.map((c) => Math.round(f(c))); return [Math.min(...x), Math.max(...x)]; };
  const twee = (f, velden) => Object.fromEntries(velden.map((k) => [k, cases.map((c) => Math.round(f(c)[k]))]));
  return {
    dagen,
    gemeten: Math.floor(schat.filter((u) => meter.has(u.t)).length / 24),
    imp: paar((c) => c.imp),
    exp: paar((c) => c.exp),
    maten: MATEN.map((m, i) => ({ id: m.id, kwh: m.kwh, ...twee((c) => c.maten[i], ['erin', 'eruit']) })),
    auto: paar((c) => c.auto),
    half: twee((c) => c.half, ['afname', 'terug']),
    uit: twee((c) => c.uit, ['afname', 'terug']),
  };
}
