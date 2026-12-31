// Wat een huishouden van één persoon gemiddeld gebruikt, naar soort woning en bouwjaar. Openbare cijfers:
// CBS StatLine 85140NED, 2025 (voorlopig), cv-ketel, zonder zonnepanelen: dan is geleverde stroom ook het verbruik.
// Per cel [kWh per jaar, m³ gas per jaar]; gas is door het CBS omgerekend naar normaal weer. Volgorde = BOUW.
// Welke woning je hebt staat niet hier, maar bij je doelen achter de inlog.
export const BOUW = { alle: 'alle bouwjaren', 1000: 'voor 1946', 1946: '1946 tot 1965', 1965: '1965 tot 1975', 1975: '1975 tot 1992', 1992: '1992 tot 2006', 2006: '2006 tot 2015', 2015: 'vanaf 2015' };
export const WONING = { alle: 'alle woningen', app: 'appartement', tussen: 'tussenwoning', hoek: 'hoekwoning', twee: '2-onder-1-kap', vrij: 'vrijstaand' };
const VOLGORDE = ['alle', '1000', '1946', '1965', '1975', '1992', '2006', '2015'];
const CBS = {
  alle: [[1590, 820], [1630, 950], [1570, 880], [1680, 920], [1540, 770], [1590, 680], [1560, 600], [1460, 490]],
  vrij: [[2410, 1710], [2340, 1720], [2280, 1740], [2330, 1830], [2450, 1750], [2640, 1480], [3200, 1490], [2790, 1120]],
  twee: [[1890, 1250], [1940, 1310], [1810, 1210], [1850, 1330], [1870, 1210], [2060, 1060], [2090, 950], [2050, 810]],
  hoek: [[1740, 1070], [1760, 1180], [1690, 1080], [1730, 1150], [1720, 1010], [1870, 890], [1910, 810], [1810, 700]],
  tussen: [[1660, 890], [1630, 970], [1590, 920], [1660, 990], [1670, 850], [1790, 750], [1810, 680], [1700, 600]],
  app: [[1470, 660], [1470, 760], [1440, 700], [1600, 730], [1420, 640], [1460, 600], [1480, 560], [1370, 440]],
};

// Stroom gaat mee met het seizoen: aandeel van het jaarverbruik per maand, januari tot en met december. Standaardprofiel E1A
// voor huishoudens zonder teruglevering (AZI) van de netbeheerders, 2025 (MFFBAS), zoals opgeteld per maand op
// selectra.nl/energie/energieverbruik/gemiddeld-stroomverbruik. Zonder teruglevering, net als de woningen in de tabel van het CBS.
const MAAND = [9.8, 8.5, 9.0, 8.1, 7.8, 7.5, 7.6, 7.5, 7.4, 8.1, 8.8, 10.0];
const HEEL = MAAND.reduce((a, b) => a + b, 0); // door het afronden net geen 100

// Stroom (kWh) die bij een dag hoort als je er kwhJaar per jaar gebruikt. Alle dagen van een jaar samen zijn precies kwhJaar.
export function stroomOpDag(kwhJaar, date) {
  const [y, m] = date.split('-').map(Number);
  return (kwhJaar * MAAND[m - 1]) / HEEL / new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// { huis: kWh per dag over het hele jaar, gas: m³ per jaar, kwh: per jaar, naam }. Zonder keuze: alle woningen.
export function gemiddelde(woning, bouw) {
  const w = CBS[woning] ? woning : 'alle', i = Math.max(0, VOLGORDE.indexOf(String(bouw ?? 'alle')));
  const [kwh, gas] = CBS[w][i];
  return { huis: kwh / 365, gas, kwh, naam: `${WONING[w]}${i ? `, ${BOUW[VOLGORDE[i]]}` : ''}` };
}
