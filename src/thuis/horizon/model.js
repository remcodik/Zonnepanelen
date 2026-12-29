// Rekenmodel achter het Dag-scherm: per moment van vandaag en morgen het vermogen van
// zon, huis en auto. Links van nu = gemeten (Home Assistant, per 5 min), op nu = live,
// rechts van nu = verwachting. Zonder Home Assistant is het verloop geschat of voorbeeld;
// `kind` zegt altijd welke van de vijf het is.
import { calibrate } from "../../calc.js";
import { nlDate, nlHour, addDays, nf, TZ } from "../format.js";
import { rainSummary } from "../rain.js";
import { fromMin, toMin, homeWakeOn } from "../werkweek.js";
import { CAR } from "../derive.js";

export const KM_PER_PCT = 3.25; // Enyaq 85, winter en snelweg: 325 km vol (ev-database.org)
// Waar is de Škoda? "thuis" | "weg" | "onbekend". Hij blijft altijd in beeld; ontbreken de
// gegevens, dan staat er onbekend. Laadt hij aan de eigen meter, dan staat hij thuis, wat HA ook zegt.
// Ook met de kabel er nog in, als hij vandaag aan de eigen meter laadde (`log.auto`).
export function plekAuto(d, log) {
  const c = d.car;
  if (d.live && c?.live && c.plugged && log?.auto?.some((w) => w > 1000)) return "thuis";
  if (d.live && !c?.live) return (d.energy?.auto ?? 0) > 50 ? "thuis" : "onbekend";
  if (c?.home === true || (d.live && (d.energy?.auto ?? 0) > 50)) return "thuis";
  if (c?.home === false) return "weg";
  return c?.plugged ? "thuis" : "onbekend";
}

const ENKEL_KM = 70; // terugval, tot Google de afstand van de bestemming van die dag geeft
// Kilometers voor de eerstvolgende werkdag, heen en terug, uit de werkweek.
export function ritVan(wk) {
  if (!wk) return null;
  return { km: Math.round((wk.km ?? ENKEL_KM) * 2), exact: wk.km != null, dag: wk.dayOffset === 0 ? "vandaag" : wk.dayOffset === 1 ? "morgen" : new Date(`${wk.date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" }) };
}

// Normaal verloop van een huishouden in kW per uur; schaalt mee met echte metingen.
const PROFIEL = [0.24, 0.21, 0.2, 0.2, 0.2, 0.22, 0.45, 0.6, 0.4, 0.3, 0.3, 0.3, 0.45, 0.35, 0.3, 0.35, 0.5, 0.9, 1.4, 0.85, 0.5, 0.41, 0.36, 0.3, 0.24];
const STAP = 0.1; // uur
const N = 24 / STAP;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function interp(a, x) {
  const q = clamp(x, 0, a.length - 1), i = Math.floor(q), f = q - i, s = f * f * (3 - 2 * f);
  return (a[i] ?? 0) + ((a[i + 1] ?? a[i] ?? 0) - (a[i] ?? 0)) * s;
}
const minFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, minute: "2-digit" });
export const nlUur = (ts) => nlHour(ts) + (Number(minFmt.format(ts)) + (ts % 60000) / 60000) / 60;
export const hm = (t) => fromMin(Math.round(t * 60));
export const kw = (v) => (Math.abs(v) < 0.995 ? `${Math.round(v * 1000)} W` : `${nf(v, 1)} kW`);
const uur = (s) => toMin(s) / 60;

// Zonnestand in graden op `t` uur NL-tijd, met de echte zonsop- en ondergang als middelpunt.
function zonnestand(date, place, sun) {
  const lat = ((place?.lat ?? 52) * Math.PI) / 180;
  const day = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T12:00:00Z`)) / 86400000 + 1;
  const dec = (-23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10)) * Math.PI) / 180;
  const noon = sun ? (sun.op + sun.onder) / 2 : 12.6;
  return (t) => (Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(((t - noon) * Math.PI) / 12)) * 180) / Math.PI;
}

// Gemeten 5-minutenwaarden naar het raster van dit model (kW), gaten blijven null.
function gemeten(arr, step) {
  if (!arr) return null;
  const per = (STAP * 60) / step;
  return (i) => {
    const part = arr.slice(Math.floor(i * per), Math.max(Math.floor(i * per) + 1, Math.floor((i + 1) * per))).filter((v) => v != null);
    return part.length ? part.reduce((a, b) => a + b, 0) / part.length / 1000 : null;
  };
}

export function buildDay(d, ctx, log, offset, now) {
  const today = nlDate(now), date = addDays(today, offset);
  const nu = offset === 0 ? nlUur(now) : null;
  const e = d.energy, live = e.live;
  const fday = (d.forecast?.days || []).find((x) => x.date === date);
  const sun = fday?.sunrise && fday?.sunset ? { op: uur(fday.sunrise), onder: uur(fday.sunset) } : null;
  const alt = zonnestand(date, d.forecast?.place, sun);

  // Zon: instraling per uur × eigen ijkfactor. Open-Meteo zet het gemiddelde bij het eind van het uur.
  const factor = calibrate((d.history?.days || []).filter((x) => x.date < today), d.forecast?.days || [], today) ?? 1.4;
  const rad = Object.fromEntries((d.forecast?.hours || []).map((h) => [h.t.slice(0, 13), h.w || 0]));
  const perUur = Array.from({ length: 24 }, (_, h) => (rad[h === 23 ? `${addDays(date, 1)}T00` : `${date}T${String(h + 1).padStart(2, "0")}`] ?? 0) * 0.0036 * factor);
  const verwacht = (t) => Math.max(0, interp([0, ...perUur, 0], t + 0.5));

  // Vandaag zonder uurmetingen: vorm uit de verwachting, hoogte uit de echte dagopbrengst.
  let schaal = 1;
  const dagKwh = d.summary?.energy_today_wh != null ? d.summary.energy_today_wh / 1000 : null;
  if (nu != null && dagKwh != null) {
    let som = 0;
    for (let i = 0; i * STAP < nu; i++) som += verwacht(i * STAP) * STAP;
    if (som > 0.05) schaal = clamp(dagKwh / som, 0, 6);
  }

  const lg = offset === 0 && log?.mode === "live" && nlDate(log.start) === today && log.net?.some((v) => v != null) ? log : null;
  const mZon = gemeten(lg?.zon, lg?.step), mNet = gemeten(lg?.net, lg?.step), mAuto = gemeten(lg?.auto, lg?.step);
  // Huisprofiel op maat: verhouding tussen wat vandaag gemeten is en het standaardverloop.
  let hs = 1;
  if (lg) {
    let a = 0, b = 0;
    for (let i = 0; i * STAP < nu; i++) {
      const z = mZon(i), n = mNet(i);
      if (z == null || n == null) continue;
      a += Math.max(0, z + n - (mAuto(i) ?? 0)); b += interp(PROFIEL, i * STAP);
    }
    if (b > 1) hs = clamp(a / b, 0.3, 4);
  } else if (live && e.huis != null && nu != null) hs = clamp(e.huis / 1000 / interp(PROFIEL, nu), 0.5, 2.5);

  // Laadplan: per uurslot het vermogen en hoe lang.
  const laad = (ctx?.plan?.active || []).filter((s) => s.date === date).map((s) => {
    const p = s.sun > 0 ? Math.max(Math.min(CAR.minKw, ctx.plan.maxKw), (s.sun + s.grid) / s.frac) : ctx.plan.maxKw;
    const van = s.hour + (1 - s.frac) * (s.ts <= now ? 1 : 0);
    return { van, tot: Math.min(s.hour + 1, van + (s.sun + s.grid) / p), p };
  });
  const plan = (t) => laad.find((s) => t >= s.van && t < s.tot)?.p ?? 0;

  const pv = new Float32Array(N + 1), hu = new Float32Array(N + 1), car = new Float32Array(N + 1);
  const echt = new Uint8Array(N + 1); // 1 = zon en net zijn op dat moment gemeten
  const gat = new Uint8Array(N + 1); // 1 = toen is niets gemeten (Pi weg of stil): leeg laten, niet schatten
  for (let i = 0; i <= N; i++) {
    const t = i * STAP, past = nu != null && t < nu;
    pv[i] = verwacht(t) * (past ? schaal : 1);
    hu[i] = interp(PROFIEL, t) * hs;
    car[i] = past ? 0 : plan(t);
    if (past && lg) {
      const n = mNet(i), c = mAuto(i), z = mZon(i) ?? (n != null && alt(t) < -1 ? 0 : null); // in het donker meldt de omvormer soms niets
      if (z != null) pv[i] = z;
      if (c != null) car[i] = c;
      if (z != null && n != null) { hu[i] = Math.max(0, z + n - (c ?? 0)); echt[i] = 1; }
    }
    // De statistiek loopt een paar minuten achter: het laatste stukje is wat er nu gemeten wordt.
    if (past && lg && !echt[i] && !d.stil && nu - t < 0.35 && e.net != null) { pv[i] = Math.max(0, e.zon ?? 0) / 1000; hu[i] = Math.max(0, e.huis ?? 0) / 1000; car[i] = Math.max(0, e.auto ?? 0) / 1000; echt[i] = 1; }
    if (past && !echt[i] && (lg || d.stil)) { gat[i] = 1; pv[i] = d.stil && !lg ? pv[i] : 0; hu[i] = 0; car[i] = 0; }
  }
  const lees = (a, t) => { const x = clamp(t / STAP, 0, N), i = Math.floor(x); return a[i] + ((a[i + 1] ?? a[i]) - a[i]) * (x - i); };

  const isNu = (t) => nu != null && Math.abs(t - nu) < 0.02;
  const at = (t) => {
    if (isNu(t)) return { pv: Math.max(0, e.zon ?? 0) / 1000, hu: Math.max(0, e.huis ?? 0) / 1000, car: Math.max(0, e.auto ?? 0) / 1000, net: e.balans?.laag ? e.net / 1000 : null, kind: live ? "live" : "voorbeeld" };
    return { pv: lees(pv, t), hu: lees(hu, t), car: car[clamp(Math.floor(t / STAP), 0, N)], kind: nu != null && t < nu ? (echt[clamp(Math.floor(t / STAP), 0, N)] ? "gemeten" : gat[clamp(Math.floor(t / STAP), 0, N)] ? "niets" : "geschat") : "verwacht" };
  };

  // Bewolking voor de luchtkleur: verwachte instraling tegenover een heldere dag.
  let helder = 0;
  for (let t = 0; t < 24; t += 0.25) helder += Math.pow(Math.max(0, Math.sin((alt(t) * Math.PI) / 180)), 1.15) * 0.25 * 1000 * 0.0036;
  const cloud = fday?.rad_mj != null && helder > 0 ? clamp(1 - fday.rad_mj / helder, 0, 0.9) : 0.4;


  const autoPlek = plekAuto(d, lg);
  // Aantal lampen dat nu brandt (echt of voorbeeld); voor de ramen van het huisje.
  const lampenAan = Array.isArray(d.lamps) ? d.lamps.reduce((n, l) => n + (l.off ? 0 : l.onCount || 0), 0) : null;
  return { offset, date, nu, alt, sun, pv, hu, car, echt, gat, at, autoPlek, lampenAan, cloud, laad, events: events(d, ctx, { date, offset, sun, laad, perUur }) };
}
export { STAP, N };

// Begin van de twee uur met de meeste zon, of null als er gemiddeld minder dan 1 kW komt.
export function besteZon(perUur) {
  let t = null, top = 2; // kWh in twee uur
  for (let h = 0; h < 23; h++) if (perUur[h] + perUur[h + 1] >= top) { top = perUur[h] + perUur[h + 1] + 1e-6; t = h; }
  return t;
}

// Het uur waarop het op deze dag gaat vriezen, met de laagste temperatuur van de 12 uur erna. Alleen de overgang telt:
// vriest het al, dan staat dat bij het weer bovenaan.
export function vorst(fc, date) {
  const u = (fc?.hours || []).filter((x) => x.c != null);
  for (let i = 1; i < u.length; i++) {
    if (!u[i].t.startsWith(date) || u[i].c > 0 || u.slice(Math.max(0, i - 6), i).some((x) => x.c <= 0)) continue;
    const min = Math.round(Math.min(...u.slice(i, i + 12).map((x) => x.c)));
    if (min <= -1) return { t: Number(u[i].t.slice(11, 13)), min };
  }
  return null;
}

// Wat er die dag gebeurt, als stippen op de horizon en als lijstje "Hierna".
function events(d, ctx, { date, offset, sun, laad, perUur }) {
  const ev = [];
  const add = (t, kort, zin, go) => t != null && t >= 0 && t < 24 && ev.push({ t, kort, zin: zin || `${kort}.`, go });
  if (sun) {
    const m = Math.round((sun.onder - sun.op) * 60);
    add(sun.op, "Zon op", `Zon op. Vandaag ${Math.floor(m / 60)} uur en ${m % 60} minuten daglicht.`, ["inzicht", "zon"]);
    add(sun.onder, "Zon onder", null, ["inzicht", "zon"]);
  }
  const plan = ctx?.plan;
  if (laad.length && plan?.charged > 0.5) {
    if (nlDate(plan.first) === date) add(laad[0].van, "Laden (advies)", `Advies: laat de auto dan laden, ${plan.sunShare > 50 ? "vooral op je eigen zon" : "van het net"}. De app start dit niet zelf.`, ["laden"]);
    if (nlDate(plan.readyAt) === date) add(laad.at(-1).tot, `Op ${Math.round(plan.finalSoc)}% (advies)`, `Volg je het laadadvies, dan zit de auto nu op ${Math.round(plan.finalSoc)}%.`, ["laden"]);
  }
  // "Wekker" alleen als hij echt aan staat in Klok; anders heet het berekende moment "Opstaan".
  const echt = ["ok", "laat"].includes(ctx?.klok?.verdict) ? ctx.klok.next : null;
  if (echt?.date === date) add(uur(echt.hm), "Wekker", `Je wekker gaat om ${echt.hm}.`, ["instellingen", "werk"]);
  const w = ctx?.wk;
  if (w && w.date === date) {
    if (echt?.date !== date) add(uur(w.depart) - (ctx.wakeMin ?? 30) / 60, "Opstaan", null, ["laden", "week"]);
    add(uur(w.depart), "Vertrek", `Tijd om te gaan, dan ben je om ${w.arrive} bij ${w.dest?.name || "je werk"}.`, ["laden", "week"]);
  }
  // Thuiswerken: wel opstaan, geen vertrek.
  const thuis = ctx?.week ? homeWakeOn(ctx.week, date) : null;
  if (thuis && echt?.date !== date) add(uur(thuis), "Opstaan", "Opstaan, je werkt vandaag thuis.", ["instellingen", "werk"]);
  const a = d.daily?.afval;
  if (a?.live && a.days === offset) add(7.5, a.what, `${a.what} wordt opgehaald. Zet de bak voor 7:30 aan straat.`, ["huis", "rond"]);
  if (a?.live && a.days === offset + 1) add(19, `${a.what} buiten`, `Zet ${a.what} vanavond aan straat, morgen wordt het opgehaald.`, ["huis", "rond"]);
  if (offset === 0) {
    const r = rainSummary(d.rain);
    if (r?.start) add(uur(r.start), "Regen", r.text, ["nu", "alles"]);
  }
  // Goedkoopste stroom: bij een vast tarief is dat je eigen zon, want terugleveren kost geld. Alleen als er genoeg zon is
  // voor een apparaat, en niet als het laadadvies die zon al gebruikt.
  const van = besteZon(perUur);
  if (van != null && !(laad.length && plan?.sunShare > 50)) add(van, "Meeste zon", `Van ${hm(van)} tot ${hm(van + 2)} de meeste eigen zon, dus de goedkoopste stroom: goed moment voor de vaatwasser of de was.`, ["inzicht", "zon"]);
  const v = vorst(d.forecast, date);
  if (v) add(v.t, `Vorst, ${v.min}°`, `Vanaf ${hm(v.t)} vriest het, tot ${v.min}°. Denk aan de ruiten van de auto.`, ["nu", "alles"]);
  // Afspraken: stip op de horizon en een zin bij het slepen. De lijst zelf staat onder "Agenda".
  for (const x of d.agenda?.items || []) if (x.time && x.date === date && !x.hidden) ev.push({ t: uur(x.time), kort: x.title, zin: `${x.title} om ${x.time}${x.place ? `, ${x.place.split(",")[0]}` : ""}.`, go: ["nu", "agenda"], agenda: true });
  return ev.sort((x, y) => x.t - y.t);
}

// Verdeling: zon gaat eerst naar het huis, dan naar de auto, de rest terug naar het net.
// Zonder netmeting (leeg) is niet te zeggen waar de zon heen gaat: dan geen stromen.
// net = wat de meter zegt (+ af, − terug), als de zonmeting achterloopt: dan telt de meter en niet de zon.
export function verdeling({ pv, hu, car, leeg, net }) {
  if (leeg) return { zh: 0, za: 0, zn: 0, nh: 0, na: 0 };
  if (net != null) { const nh = Math.min(hu, Math.max(0, net)); return { zh: hu - nh, za: 0, zn: Math.max(0, -net), nh, na: 0 }; }
  const zh = Math.min(pv, hu), za = Math.min(pv - zh, car);
  return { zh, za, zn: pv - zh - za, nh: hu - zh, na: car - za };
}

export const dichtbij = (ev, t, marge) => ev.filter((x) => Math.abs(x.t - t) < marge).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
