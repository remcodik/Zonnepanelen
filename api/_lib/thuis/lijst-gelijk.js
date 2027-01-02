// Twee lijsten gelijkzetten: Herinneringen op de iPhone en Boodschappen in Home Assistant.
// `samen` = wat de vorige keer op allebei stond. Alleen daarmee is te zien of iets nieuw is of juist weg.
//   wel op de ene, niet op de andere, niet in samen  -> nieuw: erbij op de andere
//   wel op de ene, niet op de andere, wel in samen   -> daar afgevinkt of weggehaald: hier ook
// Wat de iPhone nog moet doen telt pas mee als hij het de volgende ronde zelf meldt. Valt de verbinding
// halverwege weg, dan raakt er dus niets kwijt; de opdracht doet daarom altijd twee rondes.
export const sleutel = (t) => t.trim().replace(/\s+/g, ' ').toLowerCase();

// Opdrachten stuurt een lijst soms als lijst, soms als één tekst met regels, en laat een leeg veld weg.
export function regels(v) {
  const l = (Array.isArray(v) ? v : [v]).flatMap((x) => (typeof x === 'string' ? x.split(/\r?\n/) : []));
  return l.map((x) => x.trim().slice(0, 200)).filter(Boolean).slice(0, 300);
}

// iphone: open titels, klaar: kort geleden afgevinkte titels, ha: [{ uid, titel }] die open staan, samen: Set van id(sleutel)
export function vergelijk({ iphone, klaar, ha, samen, id = (k) => k }) {
  const P = new Map(iphone.map((t) => [sleutel(t), t]));
  const K = new Set(klaar.map(sleutel));
  const H = new Map();
  for (const x of ha) { const k = sleutel(x.titel); if (k) H.set(k, [...(H.get(k) || []), x]); }
  const uit = { erbij: [], af: [], haErbij: [], haKlaar: [], haWeg: [], samen: new Set() };
  // Niets gekregen terwijl er wel iets op stond: dan mocht de opdracht waarschijnlijk niet in Herinneringen kijken.
  uit.leeg = !P.size && !K.size && [...H.keys()].some((k) => samen.has(id(k)));
  if (uit.leeg) { uit.samen = new Set(samen); return uit; }
  for (const [k, titel] of P) {
    if (!H.has(k) && samen.has(id(k))) uit.af.push(titel);
    else if (!H.has(k)) uit.haErbij.push(titel);
    uit.samen.add(id(k));
  }
  for (const [k, l] of H) {
    if (P.has(k)) continue;
    if (!samen.has(id(k))) uit.erbij.push(l[0].titel);
    else (K.has(k) ? uit.haKlaar : uit.haWeg).push(...l.map((x) => x.uid));
  }
  return uit;
}
