// Routelinks naar een bestemming (Google Places-id + naam/adres uit de werkweek).
// Gedeeld door de app (knoppen) en de server (melding bij de wekker).
export function mapsLinks(dest) {
  if (!dest || dest.home) return null;
  const q = [dest.name, dest.sub].filter(Boolean).join(', ');
  if (!q) return null;
  const g = new URL('https://www.google.com/maps/dir/');
  g.searchParams.set('api', '1');
  g.searchParams.set('destination', q);
  if (dest.id && !String(dest.id).startsWith('home')) g.searchParams.set('destination_place_id', dest.id);
  g.searchParams.set('travelmode', 'driving');
  // Zelfde route, maar begint meteen met navigeren vanaf waar je bent.
  const nav = new URL(g);
  nav.searchParams.set('dir_action', 'navigate');
  const a = new URL('https://maps.apple.com/');
  a.searchParams.set('daddr', q);
  a.searchParams.set('dirflg', 'd');
  return { google: g.toString(), navigate: nav.toString(), apple: a.toString(), label: dest.name || q };
}
