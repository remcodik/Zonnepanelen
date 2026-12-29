// Temperatuur, weersoort en neerslag per uur (Open-Meteo, /api/forecast) op één moment. Ook gebruikt door /api/thuis/widget.
// Open-Meteo zet neerslag en weercode bij het eind van het uur; de temperatuur geldt op het hele uur zelf.
const p2 = (n) => String(n).padStart(2, "0");
const volgende = (date) => new Date(Date.parse(`${date}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);
const sleutel = (date, h) => (h > 23 ? `${volgende(date)}T00:00` : `${date}T${p2(h)}:00`);
const uur = (hm) => Number(hm.slice(0, 2)) + Number(hm.slice(3, 5)) / 60;

// WMO-weercode naar een soort waar een icoon en een woord bij horen.
export function soortVan(code, nacht) {
  if (code == null) return null;
  if (code <= 1) return nacht ? "maan" : "zon";
  if (code === 2) return nacht ? "halfmaan" : "half";
  if (code === 3) return "wolk";
  if (code <= 48) return "mist";
  if (code >= 95) return "onweer";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "sneeuw";
  return "regen";
}
export const WOORD = { zon: "zonnig", maan: "helder", half: "half bewolkt", halfmaan: "half bewolkt", wolk: "bewolkt", mist: "mist", regen: "regen", sneeuw: "sneeuw", onweer: "onweer" };
const NAT = ["regen", "sneeuw", "onweer"];

// Het weer op een dag (NL-datum) en een uur met decimalen; null zonder temperatuur.
export function weerOp(fc, date, t) {
  const hours = fc?.hours || [], h = Math.floor(t), bij = (k) => hours.find((x) => x.t === k);
  const a = bij(sleutel(date, h)), b = bij(sleutel(date, h + 1));
  if (a?.c == null && b?.c == null) return null;
  const temp = a?.c == null ? b.c : b?.c == null ? a.c : a.c + (b.c - a.c) * (t - h);
  const zon = fc.days?.find((x) => x.date === date);
  const nacht = zon?.sunrise && zon?.sunset ? t < uur(zon.sunrise) || t > uur(zon.sunset) : t < 7 || t > 21;
  const u = b?.code != null ? b : a;
  return { temp: Math.round(temp) || 0, soort: soortVan(u?.code, nacht), mm: b?.mm ?? null, pp: b?.pp ?? null };
}

// Laagste en hoogste temperatuur van een dag.
export function minMax(fc, date) {
  const c = (fc?.hours || []).filter((x) => x.t.startsWith(date) && x.c != null).map((x) => x.c);
  return c.length ? { min: Math.round(Math.min(...c)) || 0, max: Math.round(Math.max(...c)) || 0 } : null;
}

// Per dag vanaf vandaag: laagste, hoogste, neerslag en één weersoort. Open-Meteo's eigen dagcode is de zwaarste van het etmaal
// (één spat = regendag); hier is het pas een regendag vanaf 1 mm, anders telt de bewolking overdag.
export function weerDagen(fc, vandaag, n = 7) {
  const uit = [];
  for (let date = vandaag; uit.length < n; date = volgende(date)) {
    const u = (fc?.hours || []).filter((x) => x.t > `${date}T00:00` && x.t <= sleutel(date, 24)), t = minMax(fc, date);
    if (!t || u.length < 20) break;
    const mm = u.reduce((a, x) => a + (x.mm || 0), 0), codes = u.map((x) => x.code).filter((x) => x != null);
    const nat = codes.map((x) => soortVan(x)).filter((x) => NAT.includes(x));
    const overdag = u.filter((x) => x.code != null && x.t.slice(11) >= "09:00" && x.t.slice(11) <= "18:00").map((x) => (x.code > 48 ? 3 : x.code)).sort((a, b) => a - b);
    const soort = mm >= 1 && nat.length ? (nat.includes("onweer") ? "onweer" : nat.filter((x) => x === "sneeuw").length * 2 > nat.length ? "sneeuw" : "regen") : soortVan(overdag[overdag.length >> 1]);
    uit.push({ date, ...t, mm: Math.round(mm * 10) / 10, soort });
  }
  return uit;
}

// Neerslag de komende 6 uur, voor waar Buienradar (2 uur vooruit) er niet is.
export function regenStraks(fc, date, t) {
  const h = Math.floor(t), rij = [];
  for (let i = 0; i < 6; i++) {
    const q = h + i, d = q > 23 ? volgende(date) : date, x = (fc?.hours || []).find((y) => y.t === sleutel(d, (q % 24) + 1));
    if (x?.mm != null) rij.push({ q: q % 24, nat: x.mm >= 0.2 || (x.mm > 0 && x.pp >= 50) });
  }
  if (!rij.length) return null;
  const i = rij.findIndex((x) => x.nat);
  if (i < 0) return "voorlopig droog";
  return i === 0 ? "kans op neerslag" : `neerslag rond ${p2(rij[i].q)}:00`;
}

// Nu telt de buienradar: die ziet beter of het echt regent dan de verwachting per uur.
export function metRadar(w, radar) {
  if (!w || !radar?.pts?.length) return w;
  const nat = radar.pts[0].mm > 0.1;
  if (nat && !NAT.includes(w.soort)) return { ...w, soort: w.temp < 0 ? "sneeuw" : "regen" };
  return !nat && ["regen", "sneeuw"].includes(w.soort) ? { ...w, soort: "wolk" } : w;
}

// Weer uit de widgetgegevens; die staan ook bewaard op het toestel, dus na 3 uur niet meer als "nu" tonen.
export const weerVers = (data, now = Date.now()) => (data?.weer && now - data.at < 3 * 36e5 ? data.weer : null);
