// /api/thuis/recepten — recepten van Remco, privé (alleen ingelogd).
//   GET                      { recepten, nieuw, deelUrl }
//   POST ?t=<receptsleutel>  { link } of { tekst } vanaf de iPhone-opdracht: komt in `nieuw`, kan verder niets
//   POST { recept, nieuwId } opslaan (nieuwId = het binnengekomen stuk dat daarmee klaar is)
//   POST { haalLink }        recept ophalen van een website (bewaart nog niets)
//   POST { boodschappen: [tekst] } op de takenlijst Boodschappen in Home Assistant
//   GET ?foto=<id>           de foto van een recept (JPEG)
//   POST { haalFoto }        foto van een website doorgeven, zodat de app hem kan verkleinen
//   DELETE ?id= of ?nieuw=   verwijderen
// Opslag: Redis-hashes, één veld per recept. Blijft dus staan bij een nieuwe versie van de app.
import crypto from 'node:crypto';
import { redis, sendError, HttpError } from '../enphase.js';
import { loginRequired, isAuthed, requireRead, receptToken, receptTokenValid } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { BOODSCHAPPEN } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';
import { receptVanLink, fotoVanLink, fotoSoort } from './receptlink.js';

const KEY = 'thuis:recepten';
const NIEUW = 'thuis:recepten:nieuw';
const FOTO = 'thuis:receptfoto:'; // één sleutel per foto, base64-JPEG die de app al verkleind heeft
const MAX_FOTO = 400000; // tekens; de app stuurt er meestal rond de 100.000
const LAATST = 'thuis:recepten:laatst'; // wanneer de iPhone iets stuurde en hoe dat afliep (geen inhoud)
const MAX = 500, MAX_NIEUW = 20;
const SAMEN_MS = 30 * 60000; // tekst binnen een half uur na de link hoort bij die link

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const lijst = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const getal = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 1e5 ? Number(v) : null);
const ID = /^[\w-]{1,40}$/;

// Eerste https-link uit gedeelde tekst; bij Instagram zonder volgcode (?igsh=...).
export function schoneLink(tekst) {
  const m = String(tekst || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return '';
  try {
    const u = new URL(m[0]);
    if (/(^|\.)instagram\.com$/i.test(u.hostname)) return `https://www.instagram.com${u.pathname}`.slice(0, 500);
    return u.href.slice(0, 500);
  } catch {
    return '';
  }
}

export function cleanRecept(r) {
  const ing = lijst(r?.ing, 80).map((i) => ({ q: getal(i?.q), q2: getal(i?.q2), u: str(i?.u, 20), n: str(i?.n, 200) })).filter((i) => i.n);
  return {
    id: ID.test(r?.id || '') ? r.id : crypto.randomUUID(),
    naam: str(r?.naam, 120) || 'Recept zonder naam',
    tags: [...new Set(lijst(r?.tags, 20).map((t) => str(t, 24)).filter(Boolean))],
    pers: Math.min(50, Math.max(1, Math.round(Number(r?.pers)) || 2)),
    ing,
    stap: lijst(r?.stap, 60).map((s) => str(s, 1500)).filter(Boolean),
    notitie: str(r?.notitie, 4000),
    link: schoneLink(r?.link),
    foto: Math.max(0, Number(r?.foto) || 0), // moment van opslaan, 0 = geen foto
    gemaakt: Number(r?.gemaakt) || Date.now(),
  };
}

async function alles(key) {
  const flat = (await redis(['HGETALL', key])) || [];
  const out = [];
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])); } catch { /* kapotte regel overslaan */ }
  }
  return out;
}

// Link en tekst komen los binnen. Een link begint een nieuw stuk; tekst hoort bij de laatste link.
export function voegToe(stukken, { link, tekst }, now) {
  const laatste = stukken.reduce((a, b) => (!a || b.at > a.at ? b : a), null);
  const zelfde = link && stukken.find((s) => s.link === link);
  const bij = zelfde || (!link && laatste?.link && now - laatste.at < SAMEN_MS ? laatste : null);
  if (!bij) return { id: crypto.randomUUID(), link: link || '', tekst, at: now };
  // Twee keer dezelfde schermafdruk delen verdubbelt niets.
  const samen = !tekst || bij.tekst.includes(tekst) ? bij.tekst : [bij.tekst, tekst].filter(Boolean).join('\n');
  return { ...bij, tekst: samen.slice(0, 12000), at: now };
}

async function vanIphone(body) {
  // Een opdracht op de iPhone vult het veld soms onder een andere naam of als lijst in. Neem dan wat er wel staat.
  const vlak = (v) => (Array.isArray(v) ? v.map(vlak).filter(Boolean).join('\n') : v && typeof v === 'object' ? vlak(Object.values(v)) : typeof v === 'string' ? v : '');
  const rauw = vlak(body.tekst) || (body.link ? '' : Object.values(body).map(vlak).find(Boolean) || '');
  const alleenLink = /^\s*https?:\/\/\S+\s*$/i.test(rauw);
  const link = schoneLink(vlak(body.link) || (alleenLink ? rauw : ''));
  const tekst = alleenLink ? '' : str(rauw, 8000);
  if (!link && !tekst) throw new HttpError(400, 'Er kwam niets binnen. Kijk in de opdracht of het tekstveld bij Haal inhoud van gevuld is.');
  const stukken = await alles(NIEUW);
  const stuk = voegToe(stukken, { link, tekst }, Date.now());
  if (stukken.length >= MAX_NIEUW && !stukken.some((s) => s.id === stuk.id)) throw new HttpError(409, 'Er wachten al 20 recepten. Kijk die eerst na in de app.');
  await redis(['HSET', NIEUW, stuk.id, JSON.stringify(stuk)]);
  return { ok: true, melding: stuk.tekst ? 'Recept staat klaar in de Thuis-app' : /instagram\.com/.test(stuk.link) ? 'Link bewaard. Deel nu een schermafdruk van de tekst.' : 'Link bewaard. Open Recepten in de Thuis-app om het op te halen.' };
}

const status = (id) => haFetch(`/api/states/${id}`).catch((e) => {
  if (/status 404/.test(e.message)) return null;
  throw e;
});

async function boodschappen(items) {
  const wil = [...new Set(lijst(items, 80).map((x) => str(x, 200)).filter(Boolean))];
  if (!wil.length) throw new HttpError(400, 'Niets gekozen');
  if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
  const id = toActual(await getMap(), BOODSCHAPPEN);
  const st = await status(id);
  if (!st || st.state === 'unavailable') throw new HttpError(409, 'De lijst Boodschappen is nog niet gekoppeld');
  const r = await haFetch('/api/services/todo/get_items?return_response', { method: 'POST', body: JSON.stringify({ entity_id: id, status: ['needs_action'] }) });
  const er = new Set((r?.service_response?.[id]?.items || []).map((x) => x.summary));
  const nieuw = wil.filter((x) => !er.has(x));
  // Eén voor één: zo blijft de volgorde van het recept staan en klopt het aantal bij een storing.
  let n = 0;
  try {
    for (const item of nieuw) {
      await haFetch('/api/services/todo/add_item', { method: 'POST', body: JSON.stringify({ entity_id: id, item }) });
      n++;
    }
  } catch (e) {
    throw new HttpError(502, n ? `${n} van ${nieuw.length} toegevoegd, daarna viel Home Assistant weg. Tik nog eens, dubbele worden overgeslagen.` : e.message);
  }
  return { toegevoegd: n, alOpLijst: wil.length - nieuw.length };
}

export default async function recepten(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let body = {};
    if (req.method === 'POST') {
      try {
        body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      } catch {
        if (req.query?.t === undefined) throw new HttpError(400, 'Onleesbaar verzoek');
        body = { tekst: String(typeof req.body === 'string' ? req.body : '') }; // de opdracht stuurde kale tekst in plaats van JSON
      }
    }
    if (req.query?.t !== undefined) {
      // De opdracht toont alleen `melding`: zet daar ook in wat er misgaat, anders blijft de melding leeg.
      const klopt = receptTokenValid(req.query.t);
      const onthoud = (ok, melding) => klopt && redis(['SET', LAATST, JSON.stringify({ at: Date.now(), ok, melding })]).catch(() => {});
      try {
        if (!klopt) throw new HttpError(401, 'De sleutel klopt niet. Kopieer de prompt opnieuw uit de Thuis-app.');
        if (req.method !== 'POST') throw new HttpError(405, 'Zet in de opdracht de methode op POST.');
        const uit = await vanIphone(body && typeof body === 'object' ? body : {});
        await onthoud(true, uit.melding);
        return res.status(200).json(uit);
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        await onthoud(false, e.message);
        return res.status(e.status || 400).json({ error: e.message, melding: e.message });
      }
    }
    // Zonder inlog op de server zouden recepten openbaar zijn: dan liever niets.
    if (!loginRequired()) throw new HttpError(403, 'Recepten werken alleen met inlog (APP_PASSWORD)');
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      if (req.query?.foto !== undefined) {
        if (!ID.test(req.query.foto)) throw new HttpError(400, 'Onbekend recept');
        const b64 = await redis(['GET', FOTO + req.query.foto]);
        if (!b64) throw new HttpError(404, 'Geen foto');
        // Het adres bevat het moment van opslaan (v=): een nieuwe foto heeft dus een nieuw adres.
        res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.status(200).end(Buffer.from(b64, 'base64'));
      }
      const [r, n, l] = await Promise.all([alles(KEY), alles(NIEUW), redis(['GET', LAATST])]);
      let laatst = null;
      try { laatst = l ? JSON.parse(l) : null; } catch { /* onleesbaar: dan niets tonen */ }
      const host = req.headers?.['x-forwarded-host'] || req.headers?.host;
      return res.status(200).json({
        recepten: r.sort((a, b) => b.gemaakt - a.gemaakt),
        nieuw: n.sort((a, b) => b.at - a.at),
        laatst,
        deelUrl: `https://${host}/api/thuis/recepten?t=${receptToken()}`,
      });
    }
    if (!isAuthed(req)) throw new HttpError(401, 'Niet ingelogd');
    if (req.method === 'DELETE') {
      const { id, nieuw } = req.query || {};
      if (!ID.test(id || nieuw || '')) throw new HttpError(400, 'Onbekend recept');
      await redis(['HDEL', id ? KEY : NIEUW, id || nieuw]);
      if (id) await redis(['DEL', FOTO + id]);
      return res.status(200).json({ ok: true });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'Alleen GET, POST of DELETE');
    if (body.haalLink !== undefined) return res.status(200).json(await receptVanLink(schoneLink(body.haalLink)));
    if (body.haalFoto !== undefined) {
      const f = await fotoVanLink(schoneLink(body.haalFoto));
      res.setHeader('Content-Type', f.soort);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).end(f.buf);
    }
    if (body.boodschappen) return res.status(200).json(await boodschappen(body.boodschappen));
    if (!body.recept) throw new HttpError(400, 'Geen recept');
    const recept = cleanRecept(body.recept);
    if (!(await redis(['HEXISTS', KEY, recept.id])) && Number(await redis(['HLEN', KEY])) >= MAX) throw new HttpError(409, `Er passen ${MAX} recepten in de app`);
    // foto: base64 = nieuwe foto, null = foto weg, niet meegestuurd = laten zoals het is.
    if (typeof body.foto === 'string') {
      const buf = body.foto.length <= MAX_FOTO ? Buffer.from(body.foto, 'base64') : null;
      if (!buf || fotoSoort(buf) !== 'image/jpeg') throw new HttpError(400, 'De foto is te groot of onleesbaar');
      await redis(['SET', FOTO + recept.id, buf.toString('base64')]);
      recept.foto = Date.now();
    } else if (body.foto === null) {
      await redis(['DEL', FOTO + recept.id]);
      recept.foto = 0;
    }
    await redis(['HSET', KEY, recept.id, JSON.stringify(recept)]);
    if (ID.test(body.nieuwId || '')) await redis(['HDEL', NIEUW, body.nieuwId]);
    return res.status(200).json({ recept });
  } catch (err) {
    return sendError(res, err);
  }
}
