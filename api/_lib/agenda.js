// Google Agenda, alleen lezen, via het geheime iCal-adres (geen OAuth, geen Home Assistant nodig).
// Env AGENDA_ICAL_URL: één of meer adressen, gescheiden door een spatie, komma of nieuwe regel.
// Het adres is een geheim: het komt nooit in een antwoord, foutmelding of log.
import crypto from 'node:crypto';
import ICAL from 'ical.js';
import { getJson, setJson, nlDate, addDays, HttpError } from './enphase.js';
import { nlMidnightUtc } from './nltime.js';

const CACHE = 'agenda:v1';
const HIDDEN = 'agenda:verborgen';
const MAX_AGE = 2 * 60000; // kort, zodat een nieuwe afspraak er snel staat
export const DAGEN = 14;
const MAX_STAPPEN = 50000; // rem op een kapotte herhaling

const urls = () => String(process.env.AGENDA_ICAL_URL || '').split(/[\s,]+/).filter(Boolean).map((u) => u.replace(/^webcal:/i, 'https:'));
export const agendaConfigured = () => urls().length > 0;

const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (t) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

// Moment in ms. Een tijd zonder tijdzone is NL-tijd (de server zelf draait in UTC).
function ms(t) {
  if (t.isDate) return nlMidnightUtc(isoDate(t)).getTime();
  if (t.zone !== ICAL.Timezone.localTimezone) return t.toJSDate().getTime();
  const wall = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const doel = `${pad(t.hour)}:${pad(t.minute)}`;
  return [1, 2].map((o) => wall - o * 3600000).find((x) => hmFmt.format(x) === doel) ?? wall - 3600000;
}

// Het agenda-id staat in het adres; bij je hoofdagenda is dat je e-mailadres.
function eigenaar(url) {
  try { return decodeURIComponent(new URL(url).pathname.match(/\/ical\/([^/]+)\//)?.[1] || '').toLowerCase(); } catch { return ''; }
}

const afgewezen = (ve, mail) => Boolean(mail) && ve.getAllProperties('attendee').some((a) =>
  String(a.getFirstValue()).toLowerCase() === `mailto:${mail}` && String(a.getParameter('partstat')).toUpperCase() === 'DECLINED');

function item(ve, start, end) {
  const allDay = start.isDate;
  const s = ms(start), e = Math.max(s, ms(end));
  return {
    title: String(ve.getFirstPropertyValue('summary') || '').trim().slice(0, 120) || 'Bezet',
    place: String(ve.getFirstPropertyValue('location') || '').trim().slice(0, 160) || null,
    start: s, end: e, allDay,
    date: nlDate(s),
    lastDate: nlDate(allDay ? e - 1 : e),
    time: allDay ? null : hmFmt.format(s),
    endTime: allDay || e === s ? null : hmFmt.format(e),
  };
}

// Alle afspraken die [from, to) raken, herhalingen uitgeschreven.
export function parseIcs(text, { from, to, mail = '' }) {
  const root = new ICAL.Component(ICAL.parse(text));
  const events = root.getAllSubcomponents('vevent');
  const raakt = (x) => x.start < to && (x.end > from || x.start >= from);
  // Losse wijziging van één keer uit een reeks: vervangt die ene keer.
  const vervangen = new Set();
  for (const ve of events) {
    const r = ve.getFirstPropertyValue('recurrence-id');
    if (r) vervangen.add(`${ve.getFirstPropertyValue('uid')}|${ms(r)}`);
  }
  const out = [];
  for (const ve of events) {
    if (!ve.getFirstPropertyValue('dtstart')) continue;
    if (String(ve.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED' || afgewezen(ve, mail)) continue;
    const ev = new ICAL.Event(ve);
    const los = ve.hasProperty('recurrence-id') || !ev.isRecurring();
    if (los) {
      const x = item(ve, ev.startDate, ev.endDate);
      if (raakt(x)) out.push(x);
      continue;
    }
    const uid = ve.getFirstPropertyValue('uid');
    const it = ev.iterator();
    for (let n = 0, t; n < MAX_STAPPEN && (t = it.next()); n++) {
      const s = ms(t);
      if (s >= to) break;
      if (s < from - 62 * 86400000 || vervangen.has(`${uid}|${s}`)) continue;
      const x = item(ve, t, ev.getOccurrenceDetails(t).endDate);
      if (raakt(x)) out.push(x);
    }
  }
  return out;
}

async function haal(url, venster, fetchImpl) {
  if (!/^https:\/\//i.test(url)) throw new HttpError(500, 'AGENDA_ICAL_URL moet met https:// beginnen');
  let r;
  try { r = await fetchImpl(url, { signal: AbortSignal.timeout(8000) }); } catch { throw new HttpError(502, 'Google Agenda reageert niet'); }
  if (r.status === 404 || r.status === 403) throw new HttpError(502, 'Google kent dit agenda-adres niet. Kopieer het geheime adres opnieuw');
  if (!r.ok) throw new HttpError(502, `Google Agenda: ${r.status}`);
  try { return parseIcs(await r.text(), { ...venster, mail: eigenaar(url) }); } catch { throw new HttpError(502, 'Dit is geen iCal-adres (het moet eindigen op .ics)'); }
}

const volgorde = (a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay) || a.title.localeCompare(b.title);

export async function getAgenda({ fetchImpl = fetch, now = Date.now() } = {}) {
  const list = urls();
  const sig = crypto.createHash('sha256').update(list.join(' ')).digest('hex').slice(0, 16);
  const c = await getJson(CACHE).catch(() => null);
  const oud = c?.sig === sig ? c : null;
  if (oud && now - oud.at < MAX_AGE) return oud;
  const vandaag = nlDate(now);
  const venster = { from: nlMidnightUtc(vandaag).getTime(), to: nlMidnightUtc(addDays(vandaag, DAGEN)).getTime() };
  const res = await Promise.allSettled(list.map((u) => haal(u, venster, fetchImpl)));
  const fout = res.find((r) => r.status === 'rejected')?.reason;
  if (fout && oud) return { ...oud, stale: true, warning: fout.message };
  if (fout && res.every((r) => r.status === 'rejected')) throw fout;
  const gezien = new Set();
  const items = res.flatMap((r) => r.value || []).sort(volgorde).filter((x) => {
    const k = `${x.start}|${x.title.toLowerCase()}`;
    return !gezien.has(k) && gezien.add(k);
  }).slice(0, 200);
  const out = { sig, at: now, items, ...(fout ? { warning: fout.message } : {}) };
  // Een half gelukte ophaling niet bewaren: de volgende keer opnieuw proberen.
  if (!fout) await setJson(CACHE, out).catch(() => {});
  return out;
}

// Titels die Remco niet op het hoofdscherm wil (bijv. "Naar huis"); geldt voor alle toestellen.
export const sleutel = (t) => String(t || '').trim().toLowerCase().slice(0, 120);
export const getHidden = async () => (await getJson(HIDDEN)) || [];
export async function setHidden(title, hidden) {
  const k = sleutel(title);
  if (!k) throw new HttpError(400, 'Titel ontbreekt');
  const rest = (await getHidden()).filter((x) => x !== k);
  const next = hidden ? [...rest, k].slice(-100) : rest;
  await setJson(HIDDEN, next);
  return next;
}
