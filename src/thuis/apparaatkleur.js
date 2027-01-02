// Kleur per apparaat in huis: stroomtinten die ver uit elkaar liggen (grafiek.css, --ap1 t/m --ap8).
// Wat vaak tegelijk aan staat heeft een vaste kleur, ook als de meetstekker verhuist. De rest krijgt de eerste vrije.
const VAST = { "pompen vloerverwarming": 1, "vriezer garage": 2, "koelkast en vriezer": 3, "koelkast en vriezer keuken": 3, lampen: 4, "altijd aan, geschat": 7, "cv-ketel": 5 };
const AANTAL = 8;
export function kleuren(namen) {
  const l = namen.map((n) => String(n).replace(/ \(.*/, "").trim().toLowerCase()), bezet = new Set(l.map((n) => VAST[n]).filter(Boolean));
  const vrij = Array.from({ length: AANTAL }, (_, i) => i + 1).filter((i) => !bezet.has(i)).sort((a, b) => (a < 5) - (b < 5) || a - b);
  let k = 0;
  return l.map((n) => `var(--ap${VAST[n] ?? vrij[k++ % vrij.length]})`);
}
