// Recept uit een link van een receptensite. Veel sites zetten het recept als schema.org-gegevens
// (JSON-LD, type Recipe) in de pagina; die leest dit bestand. Geen AI-dienst, geen gokwerk op de opmaak.
import dns from 'node:dns/promises';
import net from 'node:net';
import { HttpError } from '../enphase.js';

const MAX_BYTES = 4e6;
const PLAK = 'Kopieer op die pagina de ingrediënten en de bereiding en plak ze bij Tekst van het recept.';

// Alleen gewone openbare websites: nooit een adres in een intern netwerk.
const PRIVE = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) PRIVE.addSubnet(a, n, 'ipv4');
const openbaar = ({ address, family }) => (family === 4 ? !PRIVE.check(address, 'ipv4') : /^[23]/.test(address) && !/^2002:|^2001:0?:/i.test(address));

async function controleer(u) {
  const host = u.hostname;
  if (u.protocol !== 'https:' || u.port || u.username || !host.includes('.') || net.isIP(host.replace(/^\[|\]$/g, ''))) throw new HttpError(400, 'Dit is geen gewone weblink (https)');
  const adressen = await dns.lookup(host, { all: true }).catch(() => []);
  if (!adressen.length) throw new HttpError(400, `${host} bestaat niet of is niet bereikbaar`);
  if (!adressen.every(openbaar)) throw new HttpError(400, 'Deze link wijst niet naar een openbare website');
}

async function haal(link, accept, max) {
  let u = new URL(link);
  const signal = AbortSignal.timeout(9000);
  for (let i = 0; i < 5; i++) {
    await controleer(u);
    const r = await fetch(u, { redirect: 'manual', signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ThuisApp/1.0)', Accept: accept, 'Accept-Language': 'nl,en;q=0.8' } });
    const naar = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (naar) { u = new URL(naar, u); continue; }
    if (r.status === 404 || r.status === 410) throw new HttpError(404, 'Deze pagina bestaat niet (meer). Kijk de link na.');
    if (!r.ok) throw new HttpError(422, `${u.hostname.replace(/^www\./, '')} laat de app het recept niet ophalen. ${PLAK}`);
    const delen = [];
    let n = 0;
    for await (const d of r.body || []) {
      delen.push(d);
      n += d.length;
      if (n > max) break;
    }
    return { buf: Buffer.concat(delen), url: u.href, teGroot: n > max };
  }
  throw new HttpError(422, `De link blijft doorverwijzen. ${PLAK}`);
}

const TEKENS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', deg: '°', frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', hellip: '…' };
const ACCENT = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303', cedil: '\u0327' };
const teken = (c, heel) => { try { return String.fromCodePoint(c); } catch { return heel; } };
const ontcijfer = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (h, c) => teken(parseInt(c, 16), h))
  .replace(/&#(\d+);/g, (h, c) => teken(Number(c), h))
  .replace(/&([a-z])(acute|grave|circ|uml|tilde|cedil);/gi, (_, l, a) => (l + ACCENT[a]).normalize('NFC'))
  .replace(/&(\w+);/g, (h, c) => TEKENS[c] ?? h);
// Naar regels platte tekst; <br>, </p> en </li> beginnen een nieuwe regel.
const regels = (v) => ontcijfer(ontcijfer(String(v ?? '')).replace(/<br\s*\/?>|<\/(p|li|div)>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .split(/\r?\n/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
const plat = (v) => regels(v).join(' ');
const rij = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const isType = (o, t) => rij(o['@type']).some((x) => String(x).replace(/^.*[/:]/, '') === t);

function zoekRecept(o, diep = 0) {
  if (!o || typeof o !== 'object' || diep > 8) return null;
  if (!Array.isArray(o) && isType(o, 'Recipe') && (o.recipeIngredient || o.ingredients || o.recipeInstructions)) return o;
  for (const v of Object.values(o)) {
    const r = zoekRecept(v, diep + 1);
    if (r) return r;
  }
  return null;
}

// Stappen staan er als tekst, als lijst, of als HowToStep binnen HowToSection.
function stappen(v) {
  return rij(v).flatMap((s) => {
    if (typeof s === 'string') return regels(s);
    if (!s || typeof s !== 'object') return [];
    if (s.itemListElement && !s.text) return stappen(s.itemListElement);
    return regels(s.text || s.name);
  }).map((s) => s.replace(/^(\d+[.)]|stap \d+[:.)]?)\s+/i, '')).filter(Boolean);
}

// { foto, naam, pers, ing: [tekst], stap: [tekst], soort, min } of null als er geen recept in de pagina staat.
export function leesPagina(html) {
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    // Sommige sites zetten echte regeleinden in hun JSON; dat mag niet, maar is wel te lezen.
    // eslint-disable-next-line no-control-regex
    try { data = JSON.parse(m[1].replace(/^\s*<!--|-->\s*$/g, '').replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    const r = zoekRecept(data);
    if (!r) continue;
    const ing = rij(r.recipeIngredient || r.ingredients).flatMap((x) => (typeof x === 'string' ? regels(x) : []));
    const stap = stappen(r.recipeInstructions);
    if (!ing.length && !stap.length) continue;
    const pers = rij(r.recipeYield).map((y) => Number(String(y?.value ?? y).match(/\d+/)?.[0])).find((x) => x > 0) || 0;
    const soort = [r.name, r.recipeCategory, r.keywords, r.suitableForDiet].flatMap(rij).filter((x) => typeof x === 'string').map(plat).join(' ');
    const duur = String(r.totalTime || '').match(/^P(?:T|0D)?T?(?:(\d+)H)?(?:(\d+)M)?/);
    const min = duur ? Number(duur[1] || 0) * 60 + Number(duur[2] || 0) : 0;
    const beeld = rij(r.image)[0];
    const foto = String((typeof beeld === 'object' ? beeld?.url || beeld?.contentUrl : beeld) || '');
    return { foto, naam: plat(r.name).slice(0, 120), pers, ing: ing.slice(0, 80), stap: stap.slice(0, 60), soort: soort.slice(0, 1000), min };
  }
  return null;
}

export async function receptVanLink(link) {
  if (!link) throw new HttpError(400, 'Dit is geen link. Plak een adres dat met https:// begint.');
  if (/(^|\.)(instagram|facebook|tiktok)\.com$/i.test(new URL(link).hostname)) throw new HttpError(422, 'Van deze site krijgt de app alleen de link, niet de tekst. Plak de tekst onder de post hieronder, of deel een schermafdruk.');
  let html, url;
  try {
    const p = await haal(link, 'text/html', MAX_BYTES);
    html = p.buf.toString('utf8');
    url = p.url;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(422, `De website gaf geen antwoord. Probeer het nog eens. Lukt het weer niet? ${PLAK}`);
  }
  const r = leesPagina(html);
  if (!r) throw new HttpError(422, `Op deze pagina staat geen recept dat de app kan lezen. ${PLAK}`);
  return { ...r, foto: fotoAdres(r.foto || ogFoto(html), url) };
}

const fotoAdres = (f, basis) => { try { const u = new URL(f, basis); return f && u.protocol === 'https:' ? u.href.slice(0, 1000) : ''; } catch { return ''; } };
// De deelfoto van de pagina, als er in de receptgegevens geen foto staat.
function ogFoto(html) {
  const m = html.match(/<meta\b[^>]*\bproperty\s*=\s*["']og:image(?::secure_url)?["'][^>]*>/i)?.[0].match(/\bcontent\s*=\s*["']([^"']+)/i);
  return m ? ontcijfer(m[1]).trim() : '';
}

// Soort foto aan de eerste bytes, niet aan wat de site beweert.
export function fotoSoort(b) {
  if (b.length < 100) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// Foto ophalen voor de app, die hem daarna zelf verkleint. Max 4 MB: meer kan Vercel niet teruggeven.
export async function fotoVanLink(link) {
  if (!link) throw new HttpError(400, 'Geen adres van een foto');
  let r;
  try {
    r = await haal(link, 'image/jpeg,image/png,image/webp', 4e6);
  } catch {
    throw new HttpError(422, 'De foto is niet op te halen');
  }
  const soort = !r.teGroot && fotoSoort(r.buf);
  if (!soort) throw new HttpError(422, 'De foto is te groot of heeft een onbekend formaat');
  return { soort, buf: r.buf };
}
