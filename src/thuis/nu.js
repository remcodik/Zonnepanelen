// Wat het huis en de auto nu doen, uit de standen van Home Assistant. Puur rekenwerk, gedeeld door de app
// (useThuis.js) en de widgets, zodat overal hetzelfde getal staat.
import { POWER, DEVICES } from "../../api/_lib/thuis-config.js";
import { laadNu } from "../../api/_lib/verbruik.js";
import { leesBasis } from "./laatst.js";

export function num(states, id) {
  const s = states?.[id];
  if (!s || s.state === "unavailable" || s.state === "unknown") return null;
  const n = Number(s.state);
  return Number.isFinite(n) ? n : null;
}

// Laadschakelaar aan, of laadstatus "charging" (ook in het Nederlands: "laden", "aan het laden").
const laadtVolgensAuto = (states, k) => states[k.charging]?.state === "on" || /^(charging|laden|aan het laden|opladen)$/i.test(states[k.chargeState]?.state || "");
const laadStand = (states, totaal) => {
  const k = DEVICES.skoda, plek = states[k.position]?.state;
  return laadNu({
    totaal, laadW: num(states, k.power), meldt: laadtVolgensAuto(states, k), kabel: states[k.plug]?.state === "on",
    weg: plek != null && !["home", "unknown", "unavailable"].includes(plek),
  });
};
const LAAD_BRON = {
  auto: "laadvermogen dat de Škoda meldt, tot 5 min oud",
  verschil: "Škoda meldt laden zonder vermogen; huis op 350 W aangenomen",
  piek: "kabel zit erin en zon + net boven 9,5 kW: laden aangenomen",
  elders: "Škoda meldt laden, maar niet aan je eigen meter",
  achter: "Škoda meldt nog laden, maar je meter ziet geen laadstroom",
};

// De P1-meter ziet huis én laadpaal samen (de paal zit achter de meter). Dus:
//   woning = zon + net − auto      (net: + = afname, − = teruglevering)
// Elk getal krijgt een label: gemeten | berekend | geschat | demo | ontbreekt,
// plus de bron en het tijdstip. Balanscontrole: woning mag niet negatief uitkomen.
export function energieLive(states, summary) {
  const enphaseW = summary?.current_power_w ?? null;
  const enphaseAt = summary?.last_report_at ?? null;
  const at = (e) => (states?.[e]?.updated ? Date.parse(states[e].updated) : null);
  const q = {};
  const zonHa = num(states, POWER.zon);
  let zon = zonHa ?? enphaseW;
  q.zon = zonHa != null ? { q: "gemeten", src: "Envoy, lokaal", at: at(POWER.zon) }
    : enphaseW != null ? { q: "gemeten", src: "Enphase-cloud, tot 15 min oud", at: enphaseAt } : { q: "ontbreekt", src: "geen zonmeting" };
  const net = num(states, POWER.net);
  q.net = net != null ? { q: "gemeten", src: "HomeWizard P1", at: at(POWER.net) } : { q: "ontbreekt", src: "HomeWizard P1 geeft niets" };
  const k = DEVICES.skoda;
  const carLive = num(states, k.soc) != null;
  const laden = laadStand(states, net == null ? null : (zon ?? 0) + net);
  let auto = num(states, POWER.auto);
  if (auto != null) q.auto = { q: "gemeten", src: "Alfen laadpaal", at: at(POWER.auto) };
  else if (carLive && LAAD_BRON[laden.bron]) {
    auto = laden.w;
    q.auto = { q: "geschat", src: LAAD_BRON[laden.bron], at: at(laden.bron === "auto" ? k.power : k.charging) };
  } else if (!carLive && net == null) {
    q.auto = { q: "ontbreekt", src: "auto en meter geven niets" };
  } else {
    auto = 0;
    q.auto = carLive ? { q: "berekend", src: "Škoda meldt: laadt niet", at: at(k.charging) } : { q: "geschat", src: "paal en auto nog niet gekoppeld, 0 aangenomen" };
  }
  let huis = null, balans = null;
  if (zon != null && net != null) {
    const raw = zon + net - auto;
    huis = Math.max(0, Math.round(raw));
    // De Envoy geeft de zon trager door dan de meter het net. Trekt de zon ineens aan, dan lijkt het huis
    // minder te vragen dan wat altijd aanstaat. Dat kan niet: dan geldt het verbruik van vannacht,
    // en de zon wordt wat daar volgens de meter bij hoort, zodat zon + net = huis + auto. Beide zijn dan een schatting.
    const basis = zon > 20 && auto < 50 ? leesBasis() : null;
    const laag = basis != null && raw < basis * 0.6;
    const zonGemeten = zon;
    if (laag) { huis = basis; zon = huis + auto - net; }
    const exact = q.zon.q === "gemeten" && q.auto.q !== "geschat";
    q.huis = laag ? { q: "geschat", src: "verbruik van vannacht; de zonmeting loopt achter op de meter" } : { q: exact ? "berekend" : "geschat", src: "zon + net − auto" };
    const skew = q.zon.at && q.net.at ? Math.abs(q.zon.at - q.net.at) / 60000 : 0;
    if (laag) q.zon = { ...q.zon, q: "geschat", src: `berekend uit de meter; gemeten was ${Math.round(zonGemeten)} W, die meting loopt achter` };
    balans = { zon, net, auto, huis, raw, ok: raw >= -150, skew, laag };
    if (laag) balans.msg = `Zon + net komt uit op ${Math.round(raw)} W voor je woning, minder dan wat altijd aanstaat. De zonmeting loopt dan achter op de meter; de app rekent met het verbruik van vannacht (${basis} W) en schat de zon op ${Math.round(zon)} W (gemeten: ${Math.round(zonGemeten)} W).`;
    else if (raw < -150) balans.msg = `Balans klopt niet: zon + net is ${Math.round(-raw)} W minder dan de auto. ${skew > 5 ? `Zon en net zijn ${Math.round(skew)} min uit elkaar gemeten.` : "Waarschijnlijk is de laadschatting te hoog."}`;
    else if (skew > 10) balans.msg = `Zon en net zijn ${Math.round(skew)} min uit elkaar gemeten; het woningverbruik is dan minder precies.`;
  } else q.huis = { q: "ontbreekt", src: "zon of net ontbreekt" };
  return { zon, net, huis, auto, live: true, zonSource: q.zon.src, q, balans };
}

// Auto zonder gegevens: niets verzinnen. De laadlimiet is een aanname, zodat de schuif ergens staat.
const AUTO_LEEG = { live: false, soc: null, range: null, target: 80, temp: 20, plugged: false, climate: false, charging: false, home: null, mileage: null, kwhNeeded: 0 };
export function autoLive(states) {
  const k = DEVICES.skoda;
  const soc = num(states, k.soc);
  if (soc == null) return AUTO_LEEG;
  const zonW = num(states, POWER.zon), netW = num(states, POWER.net);
  const laden = laadStand(states, netW == null ? null : (zonW ?? 0) + netW);
  return {
    live: true,
    soc,
    range: num(states, k.range),
    plugged: states[k.plug]?.state === "on",
    cableOut: states[k.plug]?.state === "off",
    climate: states[k.climate] ? !["off", "unavailable"].includes(states[k.climate].state) : false,
    target: num(states, k.limit) ?? 80,
    temp: Number(states[k.climate]?.attributes?.temperature) || 20,
    charging: laden.laadt,
    laadBron: laden.bron, // hoe zeker dat is; tonen via laadStatus (laadstatus.js)
    meldtLaden: laadtVolgensAuto(states, k),
    // Laadvermogen voor het laadadvies. Alleen van het net: op zon wisselt het de hele dag.
    laadKw: laden.bron === "auto" && laden.w > 1000 && !(zonW > 500) ? laden.w / 1000 : null,
    chargeState: states[k.chargeState]?.state,
    unlocked: states[k.lock]?.state === "on",
    doorsOpen: states[k.doors]?.state === "on",
    windowsOpen: states[k.windows]?.state === "on",
    mileage: num(states, k.mileage),
    // true = thuis, false = zeker ergens anders, null = onbekend (rijdt, geen bereik of niet gekoppeld).
    home: [undefined, "unknown", "unavailable"].includes(states[k.position]?.state) ? null : states[k.position].state === "home",
    kwhNeeded: Math.max(0, Math.round(((num(states, k.limit) ?? 80) - soc) * 0.77)),
  };
}
