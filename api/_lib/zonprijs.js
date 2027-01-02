// Wat zonnestroom waard is. Gedeeld door de server en de app; alleen rekenwerk.
export const SALDERING_END = '2027-01-01';

// Deel van de zon dat een huis gemiddeld direct zelf gebruikt. Schatting: de Enphase meet alleen
// de opbrengst, niet hoeveel er het net op gaat.
export const EIGEN_DEEL = 0.3;

// Per teruggeleverde kWh, na aftrek van de terugleverkosten (kost). Die betaal je over elke
// teruggeleverde kWh, ook tijdens het salderen. Tot 2027 telt het stroomtarief (salderen), daarna
// de terugleververgoeding. null = onbekend: vanaf 2027 telt een oude tariefregel niet stil door.
export function zonWaarde(t, date) {
  const bruto = date < SALDERING_END ? t?.stroom : t?.from >= SALDERING_END ? t.terug : null;
  return bruto == null ? null : bruto - (t.kost ?? 0);
}

// Gemiddelde waarde van een opgewekte kWh: het eigen deel bespaart inkoop, de rest gaat terug.
export function opwekWaarde(t, date, deel = EIGEN_DEEL) {
  const terug = zonWaarde(t, date);
  return terug == null || t.stroom == null ? null : deel * t.stroom + (1 - deel) * terug;
}
