// Wat elke wijziging scheelt: je eigen notities naast je eigen metingen. Puur rekenwerk voor het blok "Wat je bespaart".
// Stroom gaat over wat altijd aan staat (laagste nachtuur): koken, bezoek en wassen zitten daar niet in. Gas rekent als Voor en na.
import { hoortBij } from "../../api/_lib/notities.js";
import { voorNa } from "../../api/_lib/voorna.js";
import { LIJST, sleutel } from "../../api/_lib/stekker.js";
import { tariffFor } from "../calc.js";
import { addDays, nlDate } from "./format.js";
import { som } from "./verbruik.js";

export const NACHT_MIN = 3; // zoveel nachten aan elke kant van een wijziging
const HOOGSTENS = 28;

// Notities van één dag horen bij elkaar: de meter ziet alleen hun som.
const perDag = (notities, soort) => {
  const by = new Map();
  for (const n of (notities || []).filter((x) => hoortBij(x, soort))) by.set(n.date, [...(by.get(n.date) || []), n]);
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, l]) => ({ van: date, tot: date, notities: l.sort((a, b) => ((a.tijd || "") < (b.tijd || "") ? -1 : 1)) }));
};
const dagenTussen = (a, b) => { const l = []; for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) l.push(d); return l; };
const gem = (l) => som(l, (x) => x) / l.length;
const spreiding = (l) => { const m = gem(l); return som(l, (x) => (x - m) ** 2) / (l.length - 1) / l.length; };

// Zit een gemeten apparaat in de notitie, dan is dat deel bekend en is de rest van de andere wijziging.
const noemt = (tekst, naam) => sleutel(naam).split(" ").every((w) => tekst.toLowerCase().includes(w));
const gaatUit = (n) => /\buit\b|\bweg\b|uitgezet|weggedaan/i.test(n.tekst);

export function stroomActies(dagen, notities, tariffs, gemeten = [], vandaag = nlDate()) {
  const nacht = dagen.filter((d) => d.sluip != null), prijs = tariffFor(tariffs, vandaag)?.stroom ?? null;
  // Volgt een wijziging te snel op de vorige, dan zijn ze alleen samen te zien.
  const blokken = [];
  for (const g of perDag(notities, "stroom")) {
    const b = blokken.at(-1);
    if (b && nacht.filter((d) => d.date > b.tot && d.date <= g.van).length < NACHT_MIN) { b.tot = g.tot; b.notities.push(...g.notities); } else blokken.push(g);
  }
  return blokken.map((b, i) => {
    const overdag = b.notities.filter((n) => n.date === b.van).every((n) => (n.tijd || "") >= "06:00"); // dan hoort die nacht nog bij ervoor
    const begin = blokken[i - 1]?.tot ?? "", eind = blokken[i + 1]?.van ?? "9";
    const voor = nacht.filter((d) => d.date > begin && (d.date < b.van || (overdag && d.date === b.van))).slice(-HOOGSTENS).map((d) => d.sluip);
    const na = nacht.filter((d) => d.date > b.tot && d.date <= eind).slice(-HOOGSTENS).map((d) => d.sluip);
    const uit = { soort: "stroom", van: b.van, tot: b.tot, notities: b.notities };
    if (voor.length < NACHT_MIN) return { ...uit, wacht: "te weinig nachten gemeten van ervoor" };
    if (na.length < NACHT_MIN) { const n = NACHT_MIN - na.length; return { ...uit, wacht: `nog ${n} ${n === 1 ? "nacht" : "nachten"} meten` }; }
    const w = gem(voor) - gem(na), zeker = Math.abs(w) > 2 * Math.sqrt(spreiding(voor) + spreiding(na)), sinds = dagenTussen(b.tot, addDays(vandaag, -1));
    const geld = (x) => (prijs == null ? {} : { jaar: x * 8.76 * prijs, totNu: som(sinds, (d) => ((x * 24) / 1000) * (tariffFor(tariffs, d)?.stroom ?? prijs)) });
    const deel = (w > 0 && b.notities.length > 1 ? b.notities : []).map((n) => ({ n, a: gaatUit(n) && gemeten.find((a) => a.genoeg && a.perDag > 0 && noemt(n.tekst, a.naam)) })).filter((x) => x.a)
      .map(({ n, a }) => ({ n, w: (a.perDag * 1000) / 24 }));
    const bekend = som(deel, (x) => x.w), rest = b.notities.filter((n) => !deel.some((x) => x.n === n));
    const delen = deel.length && rest.length && bekend < w ? [...deel.map((x) => ({ notities: [x.n], w: x.w, ...geld(x.w) })), { notities: rest, w: w - bekend, ...geld(w - bekend) }] : null;
    // Welk apparaat moet je meten om het te kunnen splitsen?
    const meet = !delen && b.notities.length > 1 ? LIJST.find((x) => b.notities.some((n) => gaatUit(n) && noemt(n.tekst, x.naam)))?.naam : null;
    return { ...uit, w, zeker, nachten: na.length, ...geld(w), delen, meet };
  });
}

export function gasActies(dagen, eerder, notities, ww, tariffs, vandaag = nlDate()) {
  const g = perDag(notities, "gas"), prijs = tariffFor(tariffs, vandaag)?.gas ?? null;
  let begin = ""; // na een wijziging met uitkomst telt alleen wat daarna komt als "ervoor"
  return g.map((b, i) => {
    const eind = g[i + 1]?.van, in_ = (d) => d > begin && (!eind || d < eind);
    const r = voorNa((dagen || []).filter((d) => in_(d.date)), (eerder || []).filter((p) => in_(p.van) && in_(p.tot)), b.van, ww), uit = { soort: "gas", van: b.van, tot: b.tot, notities: b.notities };
    if (r.pct == null) return { ...uit, wacht: r.nodig && eind ? "te kort op de volgende, niet apart te zien" : r.voorKort ? "te weinig gemeten van ervoor" : `nog ${r.nodig} ${r.nodig === 1 ? "dag" : "dagen"} meten` };
    begin = b.tot;
    const m3 = -r.perJaar * som(r.na.l, (x) => x.deel);
    return { ...uit, pct: r.pct, zeker: r.zeker, m3, ...(prijs != null && { jaar: -r.perJaar * prijs, totNu: m3 * prijs }) };
  });
}

// Alleen wat duidelijk is, telt mee in het totaal.
export function optellen(acties) {
  const l = acties.filter((a) => a.zeker && a.totNu != null);
  return l.length ? { totNu: som(l, (a) => a.totNu), jaar: som(l, (a) => a.jaar), sinds: l.map((a) => a.van).sort()[0], soorten: [...new Set(l.map((a) => a.soort))] } : null;
}
