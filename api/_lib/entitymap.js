// Koppeltabel: naam in de app (thuis-config.js) -> echte entity-naam in HA.
// Zo hoeven geraden namen niet in de code aangepast te worden: kies in de app de juiste.
import { getJson, setJson } from './enphase.js';

const KEY = 'thuis:entitymap';
let cache = null;

export async function getMap() {
  if (!cache) cache = (await getJson(KEY)) || {};
  return cache;
}
export async function setMappings(list) {
  const map = { ...((await getJson(KEY)) || {}) }; // vers lezen: een andere server kan net iets gekoppeld hebben
  for (const { canon, actual } of list) {
    if (actual && actual !== canon) map[canon] = actual;
    else delete map[canon];
  }
  await setJson(KEY, map);
  cache = map;
  return map;
}
export const toActual = (map, e) => map[e] || e;
export function reverse(map) {
  return Object.fromEntries(Object.entries(map).map(([c, a]) => [a, c]));
}
