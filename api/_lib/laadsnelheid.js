// Hoe snel de auto echt laadde bij de laatste laadbeurt thuis. Puur rekenwerk (geen I/O).
// De auto kan op verlaagde laadstroom staan (ongeveer 5 kW in plaats van 11); dat meldt hij niet, dus de
// app leest het af aan de vorige beurt. kW is aan de meter gemeten, dus met laadverlies.
const SLOT = 300000;
const MIN_W = 1300; // minder kan een auto niet laden (1 fase, 6 A)
const MIN_KWH = 3; // korter bijladen of voorverwarmen aan de kabel zegt niets over de laadsnelheid
const GAT = 2; // zoveel vakjes van 5 minuten mogen er in een beurt missen

// auto: W per 5 minuten vanaf `van`, onbekend = null. Geeft { kw, start, end } van de laatste beurt, of null.
export function laatsteSnelheid(auto, van) {
  const beurten = [];
  auto.forEach((w, i) => {
    if (!(w >= MIN_W)) return;
    const b = beurten.at(-1);
    if (b && i - b.at(-1) <= GAT + 1) b.push(i);
    else beurten.push([i]);
  });
  const b = beurten.findLast((x) => x.reduce((n, i) => n + auto[i], 0) / 12000 >= MIN_KWH);
  if (!b) return null;
  // Hoog in de reeks: aan het begin, bij een volle accu of op weinig zon laadt hij langzamer dan hij kan.
  const w = b.map((i) => auto[i]).sort((x, y) => x - y);
  return { kw: Math.round(w[Math.floor((w.length - 1) * 0.8)] / 100) / 10, start: van + b[0] * SLOT, end: van + (b.at(-1) + 1) * SLOT };
}
