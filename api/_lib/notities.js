// Notities bij de gasgrafiek: wat er veranderd is, en wanneer. Gedeeld door server en app, zonder I/O.
export const MAX_TEKST = 80, MAX_NOTITIES = 200;
const ID = /^[\w-]{1,40}$/;

// Geeft { ok, v } of { ok: false, fout }. vandaag = NL-datum: een notitie gaat over iets dat al gebeurd is.
export function leesNotitie(x, vandaag) {
  const nee = (fout) => ({ ok: false, fout });
  const date = String(x?.date ?? ''), tijd = String(x?.tijd ?? ''), tekst = String(x?.tekst ?? '').replace(/\s+/g, ' ').trim();
  const dag = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(+dag) || dag.toISOString().slice(0, 10) !== date) return nee('Kies een dag');
  if (date > vandaag) return nee('Kies een dag die al geweest is');
  if (tijd && !/^([01]\d|2[0-3]):[0-5]\d$/.test(tijd)) return nee('De tijd klopt niet');
  if (!tekst) return nee('Schrijf op wat je hebt veranderd');
  if (tekst.length > MAX_TEKST) return nee(`Houd het onder ${MAX_TEKST} tekens`);
  return { ok: true, v: { ...(ID.test(x.id || '') ? { id: x.id } : {}), date, tijd: tijd || null, tekst } };
}

export const zelfde = (a, b) => a.date === b.date && a.tekst === b.tekst;
export const opDatum = (l) => [...l].sort((a, b) => `${b.date}${b.tijd || ''}`.localeCompare(`${a.date}${a.tijd || ''}`));
