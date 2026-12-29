// Euro's bij /api/thuis/dynamisch > batterij: wat een thuisbatterij en de alternatieven per jaar schelen na het salderen.
import { zonWaarde, SALDERING_END } from "../calc.js";
import { compare } from "./dynamisch.js";

// Richtprijzen december 2026, incl. btw. Bij een stekkerbatterij telt € 250 mee voor een eigen groep in de meterkast.
export const KOOP = {
  stek2: { naam: "Stekker, 2,5 kWh", prijs: 1345 },
  stek5: { naam: "Stekker, 5 kWh", prijs: 1400 },
  stek10: { naam: "Twee keer stekker, 10 kWh", prijs: 2800 },
  vast10: { naam: "Vast aan de muur, 10 kWh", prijs: 6000 },
};
const SLIJT = 0.02; // zoveel minder opslag per jaar
export const LEVENSDUUR = 15; // jaar, ruwe aanname

// Jaren tot de prijs terug is, met elk jaar 2% minder opbrengst. Infinity = nooit.
export const terugIn = (prijs, perJaar) => {
  const x = 1 - (prijs * SLIJT) / perJaar;
  return perJaar > 0 && x > 0 ? Math.log(x) / Math.log(1 - SLIJT) : Infinity;
};

const rond = (v) => Math.round(v / 10) * 10;
const paar = (a) => [rond(Math.min(...a)), rond(Math.max(...a))];

export function batterijKeuze(data) {
  const b = data?.batterij, t = data?.tariff2027;
  const terug = t?.from >= SALDERING_END ? zonWaarde(t, SALDERING_END) : null;
  if (!b || t?.stroom == null || terug == null) return null;
  const maten = b.maten.map((m) => {
    const perJaar = m.eruit.map((uit, i) => uit * t.stroom - m.erin[i] * terug);
    const jaren = perJaar.map((e) => terugIn(KOOP[m.id].prijs, e));
    return { ...m, ...KOOP[m.id], eur: paar(perJaar), jaren: [Math.min(...jaren), Math.max(...jaren)] };
  });
  const minder = (x) => paar(x.afname.map((a, i) => -(a * t.stroom + x.terug[i] * terug)));
  const d = compare(data, { scenario: "zonder" });
  return {
    maten,
    beste: [...maten].sort((p, q) => p.jaren[1] - q.jaren[1])[0],
    anders: {
      auto: paar(b.auto.map((k) => k * (t.stroom - terug))),
      half: minder(b.half),
      uit: minder(b.uit),
      dynamisch: d?.diff != null && d.n >= 12 ? rond(-d.diff) : null,
    },
    gemeten: b.gemeten, dagen: b.dagen, terug, stroom: t.stroom,
  };
}
