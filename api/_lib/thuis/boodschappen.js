// /api/thuis/boodschappen — de takenlijst Boodschappen in Home Assistant (BOODSCHAPPEN), gelijk met de iPhone.
//   GET                    { items: [{ uid, titel, notitie }], eerder: [titel] } wat nog open staat, in de volgorde van
//                          de lijst, en wat eerder is afgevinkt (vaakst eerst) om snel opnieuw toe te voegen
//   POST { voeg: [tekst] } erbij zetten; wat al open staat komt er niet dubbel op. Geeft ook de nieuwe lijst terug.
//   POST { uid, klaar }    afvinken of weer openzetten
//   POST { uid, titel }    andere tekst
//   DELETE ?uid=           van de lijst halen
// Privé: alleen ingelogd. De app bewaart of logt niets, de lijst staat alleen in Home Assistant en op de iPhone.
import { sendError, HttpError } from '../enphase.js';
import { requireRead, requireControl, loginRequired } from '../auth.js';
import { haConfigured, haFetch } from '../ha.js';
import { BOODSCHAPPEN } from '../thuis-config.js';
import { getMap, toActual } from '../entitymap.js';

const MAX = 200, MAX_TITEL = 200, MAX_EERDER = 60;
const dienst = (naam, data, antwoord) => haFetch(`/api/services/todo/${naam}${antwoord ? '?return_response' : ''}`, { method: 'POST', body: JSON.stringify(data) });
const sleutel = (t) => t.trim().toLowerCase();

const status = (id) => haFetch(`/api/states/${id}`).catch((e) => {
  if (e.haStatus === 404) return null;
  throw e;
});

async function lijstId() {
  if (!haConfigured()) throw new HttpError(409, 'Home Assistant is nog niet gekoppeld');
  const id = toActual(await getMap(), BOODSCHAPPEN);
  const st = await status(id);
  if (!st || st.state === 'unavailable') throw new HttpError(409, 'De lijst Boodschappen is nog niet gekoppeld');
  return id;
}

async function haal(id, status) {
  const r = await dienst('get_items', { entity_id: id, status }, true);
  return r?.service_response?.[id]?.items || [];
}
async function open(id) {
  return netjes(await haal(id, ['needs_action']));
}
const netjes = (l) => l.map((x) => ({ uid: String(x.uid), titel: String(x.summary || ''), notitie: x.description ? String(x.description).slice(0, 1000) : null }));

// Afgevinkte boodschappen blijven in Home Assistant staan; dat is meteen de lijst van wat je vaker koopt.
export function vaker(alles) {
  const op = new Set(alles.filter((x) => x.status !== 'completed').map((x) => sleutel(String(x.summary || ''))));
  const tel = new Map();
  alles.forEach((x, i) => {
    const titel = String(x.summary || '').trim(), k = sleutel(titel);
    if (x.status !== 'completed' || !k || op.has(k)) return;
    tel.set(k, { titel, n: (tel.get(k)?.n || 0) + 1, i });
  });
  return [...tel.values()].sort((a, b) => b.n - a.n || b.i - a.i).slice(0, MAX_EERDER).map((x) => x.titel);
}

async function lijst(id) {
  const alles = await haal(id, ['needs_action', 'completed']);
  return { items: netjes(alles.filter((x) => x.status !== 'completed')).slice(0, MAX), eerder: vaker(alles) };
}

// Ook gebruikt door de knop bij een recept.
export async function voegBoodschappenToe(teksten) {
  const wil = new Map();
  for (const x of (Array.isArray(teksten) ? teksten : []).slice(0, 80)) {
    const t = String(x ?? '').trim().slice(0, MAX_TITEL);
    if (t && !wil.has(sleutel(t))) wil.set(sleutel(t), t);
  }
  if (!wil.size) throw new HttpError(400, 'Niets gekozen');
  const id = await lijstId();
  const er = new Set((await open(id)).map((x) => sleutel(x.titel)));
  const nieuw = [...wil].filter(([k]) => !er.has(k)).map(([, t]) => t);
  // Eén voor één: zo blijft de volgorde staan en klopt het aantal bij een storing.
  let n = 0;
  try {
    for (const item of nieuw) {
      await dienst('add_item', { entity_id: id, item });
      n++;
    }
  } catch (e) {
    throw new HttpError(502, n ? `${n} van ${nieuw.length} toegevoegd, daarna viel Home Assistant weg. Tik nog eens, dubbele worden overgeslagen.` : e.message);
  }
  return { id, toegevoegd: n, alOpLijst: wil.size - nieuw.length };
}

// De iPhone kan iets net al hebben weggehaald. Dan weigert Home Assistant, terwijl het doel bereikt is.
async function tenzijWeg(id, uid, werk) {
  try { await werk(); } catch (e) {
    if (![400, 500].includes(e.haStatus) || (await open(id)).some((x) => x.uid === uid)) throw e;
  }
}

export default async function boodschappen(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    // Zonder inlog zou de lijst openbaar zijn: dan liever niets.
    if (!loginRequired()) throw new HttpError(403, 'Boodschappen werken alleen met inlog (APP_PASSWORD)');
    if (req.method === 'GET') {
      if (!requireRead(req, res)) return;
      return res.status(200).json(await lijst(await lijstId()));
    }
    if (!['POST', 'DELETE'].includes(req.method)) throw new HttpError(405, 'Alleen GET, POST of DELETE');
    requireControl(req);
    const body = req.method === 'DELETE' ? { uid: req.query?.uid } : typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    if (req.method === 'POST' && body.voeg !== undefined) {
      const { id, ...uit } = await voegBoodschappenToe(body.voeg);
      return res.status(200).json({ ...uit, ...(await lijst(id)) });
    }
    const { uid, klaar } = body;
    const titel = typeof body.titel === 'string' ? body.titel.trim().slice(0, MAX_TITEL) : '';
    if (typeof uid !== 'string' || !uid || uid.length > 200 || (req.method === 'POST' && typeof klaar !== 'boolean' && !titel)) throw new HttpError(400, 'Onbekende boodschap');
    const id = await lijstId();
    if (req.method === 'DELETE') await tenzijWeg(id, uid, () => dienst('remove_item', { entity_id: id, item: [uid] }));
    else if (titel) await dienst('update_item', { entity_id: id, item: uid, rename: titel });
    else {
      const zet = () => dienst('update_item', { entity_id: id, item: uid, status: klaar ? 'completed' : 'needs_action' });
      await (klaar ? tenzijWeg(id, uid, zet) : zet());
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return sendError(res, err);
  }
}
