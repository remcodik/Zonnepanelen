// Eén datalaag voor de hele app.
// - Echt nu al: Enphase (zon), historie, prijzen (EPEX), zonverwachting, tarieven.
// - Via Home Assistant (/api/thuis/state): live W, lampen, apparaten, regels.
//   Zonder HA geeft die "demo" en vult de app voorbeelddata in.
import { leesLaatst, bewaarLaatst, leesBasis } from "./laatst.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getJson, postJson, haService } from "./api.js";
import { LAMPS, POWER, SCENES, RULES, DEVICES, DAILY, APPLIANCES, INVERTER_RE } from "../../api/_lib/thuis-config.js";
import { DEMO_LAMPS, DEMO_POWER, DEMO_CAR, DEMO_DAILY, DEMO_DEVICES } from "./demo.js";
import { rgbToHex, hexToRgb, kelvinToHex } from "./format.js";
import { komende } from "./agenda.js";
import { useScenes, sceneTargets } from "./scenes.js";
import { deurbelStand } from "./deurbel.js";
import { bijTerugkomst } from "./terug.js";
import { lampCaps } from "./caps.js";
import { laadNu } from "../../api/_lib/verbruik.js";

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

// Per entity: wat de lamp kan (live modes, anders type van de lamp).
const LAMP_OF = Object.fromEntries(LAMPS.flatMap((l) => l.entities.map((e) => [e, l])));
function fitCaps(e, v, st) {
  if (v.on === false) return v;
  const c = lampCaps({ type: LAMP_OF[e]?.type, modes: st?.modes });
  const out = { ...v };
  if (!c.dim) delete out.bri;
  if (out.kelvin && !c.ct) delete out.kelvin;
  if (out.c && !out.kelvin && !c.color) delete out.c;
  if (out.kelvin) delete out.c;
  return out;
}

const HA_POLL_MS = 10000;
const LEEG = {}; // nog nooit iets gemeten: alles wordt een streepje
const PI_WEG = "De Pi is niet bereikbaar. Er is niets geschakeld.";
// Auto zonder gegevens: niets verzinnen. De laadlimiet is een aanname, zodat de schuif ergens staat.
const AUTO_LEEG = { live: false, soc: null, range: null, target: 80, temp: 20, plugged: false, climate: false, charging: false, home: null, mileage: null, kwhNeeded: 0 };

function num(states, id) {
  const s = states?.[id];
  if (!s || s.state === "unavailable" || s.state === "unknown") return null;
  const n = Number(s.state);
  return Number.isFinite(n) ? n : null;
}

// Eén lamp (entity) uit HA: aan/uit, helderheid, kleur of wittint.
function entFromHa(st) {
  if (!st || st.state === "unavailable") return { on: false, bri: 50, c: "#FFC98A", kelvin: 2700, off: true };
  const kelvin = st.color_temp_kelvin || null;
  const c = kelvin ? kelvinToHex(kelvin) : st.rgb ? rgbToHex(st.rgb) : "#FFC98A";
  return { on: st.state === "on", bri: st.brightness ? Math.max(1, Math.round((st.brightness / 255) * 100)) : 100, c, kelvin, modes: st.modes || null };
}

// Groep (bijv. 4 spots) = samenvatting van de leden: aan als één lid aan is.
function groupOf(lamp, ent) {
  const members = lamp.entities.map((e, i) => ({ id: e, name: lamp.names?.[i] || `${lamp.memberLabel || "Lamp"} ${i + 1}`, ...ent[e] }));
  const reach = members.filter((m) => !m.off);
  const on = reach.filter((m) => m.on);
  const ref = on[0] || reach[0] || members[0];
  const modes = members.flatMap((m) => m.modes || []);
  return { members, on: on.length > 0, onCount: on.length, bri: ref.bri, c: ref.c, kelvin: ref.kelvin, off: reach.length === 0, modes: modes.length ? [...new Set(modes)] : null };
}

// Instellingen per entity naar zo min mogelijk HA-calls (gelijke instellingen samen).
export function batchCalls(targets) {
  const groups = new Map();
  for (const [e, v] of Object.entries(targets)) {
    const key = JSON.stringify(v.on === false ? { off: 1 } : { bri: v.bri, kelvin: v.kelvin || null, c: v.kelvin ? null : v.c || null });
    groups.set(key, [...(groups.get(key) || []), e]);
  }
  return [...groups].map(([k, ents]) => {
    const v = JSON.parse(k);
    if (v.off) return ["turn_off", ents, {}];
    const data = {};
    if (v.bri != null) data.brightness_pct = v.bri;
    if (v.kelvin) data.color_temp_kelvin = v.kelvin;
    else if (v.c) data.rgb_color = hexToRgb(v.c);
    return ["turn_on", ents, data];
  });
}

const demoEntities = () =>
  Object.fromEntries(LAMPS.flatMap((l) => l.entities.map((e) => [e, { kelvin: null, ...DEMO_LAMPS[l.id] }])));

export function useThuis() {
  const [core, setCore] = useState({});
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ha, setHa] = useState({ mode: "laden" });
  const [laatst, setLaatst] = useState(leesLaatst); // laatst gemeten stand, voor als de Pi (nog) niet antwoordt
  const [demoEnt, setDemoEnt] = useState(demoEntities);
  const [override, setOverride] = useState({}); // optimistisch, tot de volgende HA-poll
  const [demoRules, setDemoRules] = useState({});
  const sc = useScenes();
  const { customScenes } = sc;
  const [toast, setToast] = useState(null);
  const [errMap, setErrMap] = useState({});
  const toastTimer = useRef();

  const say = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // Google Agenda. Mislukt het, dan blijft de vorige lijst staan met een melding erbij.
  const loadAgenda = useCallback(async () => {
    const a = await getJson("/api/thuis/agenda").catch((e) => ({ error: e.message }));
    setCore((c) => ({ ...c, agenda: a.error && c.agenda?.items ? { ...c.agenda, stale: true, warning: a.error } : a }));
  }, []);

  const loadCore = useCallback(async () => {
    setLoading(true);
    loadAgenda();
    const names = ["summary", "history", "settings", "forecast", "prices", "rain"];
    const paths = ["/api/enphase/summary", "/api/enphase/history", "/api/settings", "/api/forecast", "/api/prices", "/api/rain"];
    const labels = ["Zon nu", "Historie", "Instellingen", "Zonverwachting", "Stroomprijzen", "Buienradar"];
    const res = await Promise.allSettled(paths.map(getJson));
    const next = {};
    const errs = [];
    const em = {};
    res.forEach((r, i) => {
      if (r.status === "fulfilled") next[names[i]] = r.value;
      else { errs.push(`${labels[i]}: ${r.reason.message}`); em[names[i]] = r.reason.message; }
    });
    setErrMap(em);
    if (next.history?.warning) errs.push(next.history.warning);
    // Afvalkalender (Lingewaard): stil mislukken, de app valt terug op HA of voorbeeld.
    next.afval = await getJson("/api/thuis/afval").catch((e) => ({ none: true, reason: e.message }));
    setCore((c) => ({ ...c, ...next }));
    setErrors(errs);
    setLoading(false);
  }, [loadAgenda]);

  // Weer, prijzen of regen even weg: na een minuut opnieuw, hooguit 3 keer. Niet bij een
  // Enphase-fout, want die heeft een maandlimiet op het aantal verzoeken.
  const pogingen = useRef(0);
  useEffect(() => {
    const fout = errMap.forecast || errMap.prices || errMap.rain;
    if (!fout) { pogingen.current = 0; return; }
    if (errMap.summary || errMap.history || pogingen.current >= 3) return;
    const t = setTimeout(() => { pogingen.current += 1; loadCore(); }, 60000);
    return () => clearTimeout(t);
  }, [errMap, loadCore]);

  // Eén verzoek tegelijk. Een hapering laat de laatste echte cijfers nog 5 minuten staan.
  // Terug uit de achtergrond (opnieuw = true) telt een oud verzoek niet meer mee: dat kan voorgoed blijven hangen.
  const haBusy = useRef(null);
  const loadHa = useCallback(async (opnieuw) => {
    if (haBusy.current && !opnieuw) return;
    const ik = {};
    haBusy.current = ik;
    try {
      const r = await getJson("/api/thuis/state");
      if (haBusy.current !== ik) return;
      setHa(r);
      if (r.mode === "live") { setLaatst(r); bewaarLaatst(r); }
      setOverride({});
    } catch (e) {
      if (haBusy.current !== ik) return;
      // fetch zelf mislukt (TypeError) = deze telefoon kwam niet bij de app; anders gaf de server een fout.
      const net = e instanceof TypeError;
      setHa((h) => (h.mode === "live" && Date.now() - h.fetched_at < 5 * 60000 ? { ...h, hapert: { net } } : { mode: "fout", net, error: net ? "geen internet" : e.message }));
    } finally {
      if (haBusy.current === ik) haBusy.current = null;
    }
  }, []);

  useEffect(() => {
    loadCore();
    loadHa();
    return bijTerugkomst(() => { loadCore(); loadHa(true); });
  }, [loadCore, loadHa]);

  // Een scherm dat altijd aan staat (iPad): zon, prijzen, verwachting en regen elk kwartier verversen.
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && loadCore(), 15 * 60000);
    return () => clearInterval(t);
  }, [loadCore]);

  useEffect(() => {
    if (ha.mode !== "live" && ha.mode !== "fout") return;
    const t = setInterval(() => document.visibilityState === "visible" && loadHa(), ha.mode === "live" ? HA_POLL_MS : 30000);
    return () => clearInterval(t);
  }, [ha.mode, loadHa]);

  // Pi zoeken duurt soms lang (tot ~25 s): na 4 s zeggen de andere tabs dat ook.
  useEffect(() => {
    if (ha.mode !== "laden") return;
    const t = setTimeout(() => setHa((h) => (h.mode === "laden" ? { ...h, traag: true } : h)), 4000);
    return () => clearTimeout(t);
  }, [ha.mode]);

  // live = het echte huis, ook als de Pi even weg is: dan de laatst gemeten stand, of niets.
  // Voorbeelden alleen als de server zegt dat er geen Home Assistant gekoppeld is.
  const live = ha.mode !== "demo";
  const weg = ha.mode === "fout";
  const bron = ha.mode === "live" ? ha : laatst;
  const states = live ? bron?.states || LEEG : null;
  const stil = live && ha.mode !== "live" ? { at: laatst?.fetched_at ?? null } : null;

  // ---- Energie nu ----
  // De P1-meter ziet huis én laadpaal samen (de paal zit achter de meter). Dus:
  //   woning = zon + net − auto      (net: + = afname, − = teruglevering)
  // Elk getal krijgt een label: gemeten | berekend | geschat | demo | ontbreekt,
  // plus de bron en het tijdstip. Balanscontrole: woning mag niet negatief uitkomen.
  const energy = useMemo(() => {
    const enphaseW = core.summary?.current_power_w ?? null;
    const enphaseAt = core.summary?.last_report_at ?? null;
    const at = (e) => (states?.[e]?.updated ? Date.parse(states[e].updated) : null);
    const q = {};
    if (live) {
      const zonHa = num(states, POWER.zon);
      const zon = zonHa ?? enphaseW;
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
        // minder te vragen dan wat altijd aanstaat. Dat kan niet: dan geldt het verbruik van vannacht.
        const basis = zon > 20 && auto < 50 ? leesBasis() : null;
        const laag = basis != null && raw < basis * 0.6;
        if (laag) huis = basis;
        const exact = q.zon.q === "gemeten" && q.auto.q !== "geschat";
        q.huis = laag ? { q: "geschat", src: "verbruik van vannacht; de zonmeting loopt achter op de meter" } : { q: exact ? "berekend" : "geschat", src: "zon + net − auto" };
        const skew = q.zon.at && q.net.at ? Math.abs(q.zon.at - q.net.at) / 60000 : 0;
        balans = { zon, net, auto, huis, raw, ok: raw >= -150, skew, laag };
        if (laag) balans.msg = `Zon + net komt uit op ${Math.round(raw)} W voor je woning, minder dan wat altijd aanstaat. De zonmeting loopt dan achter op de meter; de app toont het verbruik van vannacht (${basis} W).`;
        else if (raw < -150) balans.msg = `Balans klopt niet: zon + net is ${Math.round(-raw)} W minder dan de auto. ${skew > 5 ? `Zon en net zijn ${Math.round(skew)} min uit elkaar gemeten.` : "Waarschijnlijk is de laadschatting te hoog."}`;
        else if (skew > 10) balans.msg = `Zon en net zijn ${Math.round(skew)} min uit elkaar gemeten; het woningverbruik is dan minder precies.`;
      } else q.huis = { q: "ontbreekt", src: "zon of net ontbreekt" };
      return { zon, net, huis, auto, live: true, zonSource: q.zon.src, q, balans };
    }
    const zon = enphaseW ?? 0;
    const huis = DEMO_POWER.huis;
    const auto = DEMO_POWER.auto;
    q.zon = enphaseW != null ? { q: "gemeten", src: "Enphase-cloud, tot 15 min oud", at: enphaseAt } : { q: "ontbreekt", src: "Enphase gaf niets" };
    q.net = { q: "demo", src: "voorbeeld tot Home Assistant" };
    q.huis = { q: "demo", src: "voorbeeld tot Home Assistant" };
    q.auto = { q: "demo", src: "voorbeeld tot Home Assistant" };
    return { zon, huis, auto, net: huis + auto - zon, live: false, zonSource: "Enphase-cloud", q, balans: null };
  }, [live, states, core.summary]);

  // ---- Bronnen: wanneer kwam er voor het laatst iets binnen, en is er een storing? ----
  const sources = useMemo(() => {
    const ago = (t) => (t ? (Date.now() - t) / 60000 : null);
    const mk = (key, label, at, maxMin, extra = {}) => {
      const age = ago(at);
      const status = extra.err ? "storing" : extra.demo ? "demo" : at == null ? (extra.has ? "ok" : "ontbreekt") : age > maxMin ? "oud" : "ok";
      return { key, label, at, age, maxMin, status, ...extra };
    };
    const haAt = (e) => (states?.[e]?.updated ? Date.parse(states[e].updated) : null);
    // HA-bron: niet in HA = nog niet gekoppeld; "unavailable" = storing; anders op tijd beoordelen.
    const haSrc = (key, label, e, maxMin, note) => {
      const st = states?.[e];
      if (!st && states === LEEG) return mk(key, label, null, maxMin, { note });
      if (!st) return mk(key, label, null, maxMin, { demo: true, note: note || "Nog niet gekoppeld in Home Assistant." });
      if (["unavailable", "unknown"].includes(st.state)) return mk(key, label, haAt(e), maxMin, { err: "Home Assistant meldt: niet bereikbaar", note });
      return mk(key, label, haAt(e), maxMin, { has: true, note });
    };
    const out = [
      mk("enphase", "Zon · Enphase-cloud", core.summary?.last_report_at, 90, { err: errMap.summary, has: core.summary?.current_power_w != null, note: "Enphase meldt elke 15 min; 's nachts staat hij stil." }),
    ];
    if (live) {
      out.push(mk("ha", "Home Assistant", bron?.fetched_at, 5, { err: weg ? ha.error : null }));
      out.push(haSrc("p1", "Net · HomeWizard P1", POWER.net, 5));
      out.push(haSrc("envoy", "Zon · Envoy lokaal", POWER.zon, 10));
      out.push(haSrc("skoda", "Škoda", DEVICES.skoda.soc, 90, "Škoda geeft max. ~20 updates per uur."));
      out.push(haSrc("alfen", "Laadpaal · Alfen", POWER.auto, 10, "Komt pas na Modbus via E-Flux; tot dan wordt laden geschat."));
    } else {
      out.push(mk("ha", "Home Assistant", null, 5, { demo: true, note: ha.reason || "Nog niet gekoppeld: huis, net, auto en lampen zijn een voorbeeld." }));
    }
    out.push(mk("prijzen", "Stroomprijzen · EnergyZero", core.prices?.fetched_at, 26 * 60, { err: errMap.prices, has: Boolean(core.prices) }));
    out.push(mk("verwachting", "Zonverwachting · Open-Meteo", core.forecast?.fetched_at, 12 * 60, { err: errMap.forecast, has: Boolean(core.forecast) }));
    if (core.agenda && !core.agenda.none) out.push(mk("agenda", "Agenda · Google", core.agenda.at, 60, { err: core.agenda.error || core.agenda.warning, has: Boolean(core.agenda.items) }));
    out.push(mk("regen", "Regen · Buienradar", core.rain?.fetched_at, 30, { err: errMap.rain, has: Boolean(core.rain) }));
    return out;
  }, [core, errMap, ha, bron, weg, live, states]);

  // ---- Lampen (per entity; groepen zoals 4 spots ook per lamp) ----
  const ent = useMemo(() => {
    const base = live ? Object.fromEntries(LAMPS.flatMap((l) => l.entities.map((e) => [e, entFromHa(states[e])]))) : demoEnt;
    if (!Object.keys(override).length) return base;
    const out = { ...base };
    for (const [e, v] of Object.entries(override)) if (out[e]) out[e] = { ...out[e], ...v };
    return out;
  }, [live, states, demoEnt, override]);

  const lamps = useMemo(() => LAMPS.map((l) => ({ ...l, ...groupOf(l, ent) })), [ent]);

  // targets: { entity_id: {on, bri, c, kelvin} }. Geeft false terug als het niet lukte (de melding staat er dan al).
  const applyTargets = useCallback(
    async (targets, label) => {
      const norm = Object.fromEntries(
        Object.entries(targets).map(([e, v]) => [e, v.kelvin ? { ...v, c: kelvinToHex(v.kelvin) } : v.c ? { ...v, kelvin: null } : v]),
      );
      if (!live) {
        setDemoEnt((d) => {
          const n = { ...d };
          for (const [e, v] of Object.entries(norm)) n[e] = { ...n[e], ...v };
          return n;
        });
        return;
      }
      if (weg) { loadHa(); say(PI_WEG); return false; }
      setOverride((o) => {
        const n = { ...o };
        for (const [e, v] of Object.entries(norm)) n[e] = { ...(n[e] || {}), ...v };
        return n;
      });
      try {
        const fitted = Object.fromEntries(Object.entries(norm).map(([e, v]) => [e, fitCaps(e, v, ent[e])]));
        await Promise.all(batchCalls(fitted).map(([svc, ents, data]) => haService("light", svc, ents, data)));
      } catch (e) {
        setOverride({});
        say(`${label || "Lampen"}: ${e.message}`);
        loadHa();
        return false;
      }
    },
    [live, weg, say, loadHa, ent],
  );

  // patch op een lamp(groep) of alleen op `only` (subset van de entities).
  const setLamp = useCallback(
    (id, patch, only) => {
      const lamp = LAMPS.find((l) => l.id === id);
      const ents = only?.length ? only : lamp.entities;
      const targets = {};
      for (const e of ents) {
        const cur = ent[e] || {};
        if (patch.on === false) targets[e] = { on: false };
        else targets[e] = { on: true, bri: patch.bri ?? cur.bri, ...(patch.kelvin ? { kelvin: patch.kelvin } : patch.c ? { c: patch.c } : cur.kelvin ? { kelvin: cur.kelvin } : { c: cur.c }) };
      }
      return applyTargets(targets, lamp.name);
    },
    [ent, applyTargets],
  );

  const allOff = useCallback(
    () => applyTargets(Object.fromEntries(LAMPS.flatMap((l) => l.entities.map((e) => [e, { on: false }]))), "Alles uit"),
    [applyTargets],
  );

  // Vaste scènes (thuis-config.js) en eigen scènes (opgeslagen per entity): de app zet zelf de lampen.
  const runScene = useCallback(
    (sceneId) => {
      // Eigen scène of vaste scène met vastgelegde lampen: precies die stand. Anders de standaard.
      const custom = customScenes.find((x) => x.id === sceneId);
      if (custom && Object.keys(custom.lights || {}).length) return applyTargets(custom.lights, custom.label);
      const scene = SCENES.find((s) => s.id === sceneId);
      if (!scene) return say("Deze scène bestaat niet meer");
      return applyTargets(sceneTargets(scene, ent), custom?.label || scene.label);
    },
    [applyTargets, customScenes, ent, say],
  );

  // Huidige stand vastleggen als eigen scène.
  const snapshot = useCallback(
    () => Object.fromEntries(Object.entries(ent).filter(([, v]) => !v.off).map(([e, v]) => [e, v.on ? { on: true, bri: v.bri, ...(v.kelvin ? { kelvin: v.kelvin } : { c: v.c }) } : { on: false }])),
    [ent],
  );

  // ---- Regels (HA-automations) ----
  const rules = useMemo(
    () =>
      RULES.map((r) => {
        if (live && states[r.entity]) return { ...r, on: states[r.entity].state === "on", known: true };
        return { ...r, on: demoRules[r.id] ?? r.def, known: !live };
      }),
    [live, states, demoRules],
  );
  const toggleRule = useCallback(
    async (r) => {
      if (!live) return setDemoRules((d) => ({ ...d, [r.id]: !r.on }));
      if (weg) return say(PI_WEG);
      if (!r.known) return say("Deze regel staat nog niet in Home Assistant");
      try {
        await haService("automation", r.on ? "turn_off" : "turn_on", r.entity);
        setTimeout(loadHa, 500);
      } catch (e) {
        say(e.message);
      }
    },
    [live, weg, say, loadHa],
  );

  // Een regel alleen vandaag overslaan (Sein.jsx op Dag, en Slimme regels). true = gelukt.
  const slaOver = useCallback(
    async (id, over) => {
      if (!live) return true;
      if (weg) { say(PI_WEG); return false; }
      try {
        await postJson("/api/thuis/regels", { id, over });
        await loadHa();
        return true;
      } catch (e) {
        say(e.message);
        return false;
      }
    },
    [live, weg, say, loadHa],
  );

  // ---- Skoda (officiële Škoda-integratie in HA: lezen én schakelen) ----
  const [demoCar, setDemoCar] = useState(DEMO_CAR);
  const car = useMemo(() => {
    if (!live) return { ...demoCar, live: false };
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
      kwhNeeded: soc != null ? Math.max(0, Math.round(((num(states, k.limit) ?? 80) - soc) * 0.77)) : demoCar.kwhNeeded,
    };
  }, [live, states, demoCar]);

  // Controle achteraf: de Škoda past een opdracht met vertraging toe, en HA toont tot de volgende
  // ophaalronde (elke 5 min) de gevraagde waarde. Na 7 min kijken we of de auto hem echt overnam.
  const carRef = useRef(car);
  carRef.current = car;
  const limietAt = useRef(0);
  const controleer = useCallback((wat, ok, mis) => {
    setTimeout(async () => {
      await loadHa();
      setTimeout(() => say(wat(carRef.current) ? ok : mis(carRef.current)), 500);
    }, 7 * 60000);
  }, [loadHa, say]);

  const carAction = useCallback(
    async (what, value) => {
      const k = DEVICES.skoda;
      if (weg) return say(PI_WEG);
      if (live && !car.live) return say("De Škoda geeft nu geen gegevens. Er is niets veranderd.");
      if (!car.live) {
        setDemoCar((c) => (what === "climate" ? { ...c, climate: !c.climate } : what === "temp" ? { ...c, temp: value } : { ...c, target: value }));
        return;
      }
      try {
        if (what === "climate") await haService("climate", car.climate ? "turn_off" : "turn_on", k.climate);
        if (what === "limit") {
          await haService("number", "set_value", k.limit, { value });
          limietAt.current = Date.now();
          controleer((c) => c.target === value, `De Škoda heeft de laadlimiet overgenomen: ${value}%.`,
            (c) => `De Škoda heeft de laadlimiet niet overgenomen: hij staat nog op ${c.target}%. Probeer het in de MyŠkoda-app; lukt het daar wel, laat het me weten.`);
        }
        if (what === "temp") await haService("climate", "set_temperature", k.climate, { temperature: value });
        say(what === "climate" ? (car.climate ? "Voorverwarmen gestopt" : "Auto wordt voorverwarmd") : what === "temp" ? `Škoda verwarmt naar ${value}°` : what === "limit" ? `Laadlimiet ${value}% doorgegeven. De Škoda past hem binnen een paar minuten toe.` : "Doorgegeven aan de Skoda");
        setTimeout(loadHa, 1500);
      } catch (e) {
        say(`Skoda: ${e.message}`);
      }
    },
    [car, live, weg, say, loadHa, controleer],
  );

  // Laden starten of stoppen. Geeft null als het gelukt is, anders de reden.
  const setCharging = useCallback(
    async (on) => {
      if (weg) return "de Pi is niet bereikbaar";
      if (!car.live) {
        if (live) return "de Škoda geeft nu geen gegevens";
        setDemoCar((c) => ({ ...c, charging: on }));
        return null;
      }
      try {
        // Net een nieuwe laadlimiet gestuurd? Dan eerst de auto even de tijd geven, anders weigert hij
        // het starten omdat hij nog op de oude limiet zit.
        const wacht = on ? 45000 - (Date.now() - limietAt.current) : 0;
        if (wacht > 0) { say(`Even wachten tot de Škoda de nieuwe limiet heeft (${Math.ceil(wacht / 1000)} s)…`); await new Promise((r) => setTimeout(r, wacht)); }
        await haService("switch", on ? "turn_on" : "turn_off", DEVICES.skoda.charging);
        setTimeout(loadHa, 1500);
        if (on) controleer((c) => c.charging, "De auto laadt.", (c) =>
          c.cableOut ? "De auto laadt niet: de kabel is los."
          : c.soc >= c.target ? `De auto laadt niet: de accu (${c.soc}%) zit op de laadlimiet (${c.target}%). Zet de limiet hoger.`
          : `De auto laadt niet (status: ${c.chargeState || "onbekend"}). Kijk in de MyŠkoda-app of de paal stroom geeft.`);
        return null;
      } catch (e) {
        return e.message;
      }
    },
    [car.live, live, weg, loadHa, say, controleer],
  );

  // ---- Dag: agenda, reistijd, afval (HA) ----
  const daily = useMemo(() => {
    const out = live ? { agenda: { title: "Onbekend", start: null, live: false }, reistijd: DEMO_DAILY.reistijd, afval: { what: "Onbekend", days: null, live: false }, live: false } : { ...DEMO_DAILY, live: false };
    const ak = core.afval?.next;
    if (core.afval?.none) out.afval = { ...out.afval, reason: core.afval.reason };
    if (ak) out.afval = { what: ak.text, days: ak.days, when: ak.when, date: ak.date, soorten: ak.soorten, upcoming: core.afval.upcoming || [], live: true, src: "Afvalwijzer Lingewaard" };
    // Google Agenda rechtstreeks: de eerstvolgende afspraak met een tijd die nog moet beginnen.
    const ga = core.agenda?.items;
    if (ga) {
      const x = komende(ga, Date.now()).find((q) => q.time && q.start > Date.now());
      out.agenda = { title: x?.title ?? "Geen afspraken", start: x ? `${x.date}T${x.time}` : null, live: true };
    }
    if (!live) return { ...out, live: Boolean(ak || ga) };
    const a = states[DAILY.agenda], r = states[DAILY.reistijd], f = states[DAILY.afval];
    if (!ga && a?.message) out.agenda = { title: a.message, start: a.start_time, live: true };
    if (r && num(states, DAILY.reistijd) != null) out.reistijd = { min: Math.round(num(states, DAILY.reistijd)), live: true };
    if (!ak && f && f.state && f.state !== "unavailable") out.afval = { what: f.state, days: f.days ?? null, live: true };
    out.live = Boolean(out.agenda.live || out.reistijd.live || out.afval.live);
    return out;
  }, [live, states, core.afval, core.agenda]);

  const devices = useMemo(() => {
    if (!live) return DEMO_DEVICES;
    const st = (e) => states[e]?.state;
    return {
      roomba: st(DEVICES.roomba.vacuum) ?? null,
      tv: st(DEVICES.tv.player) ?? null,
      vaat: st(DEVICES.vaat.state) ?? null,
      presence: st(DEVICES.presence) ?? null, // geen persoon in HA = onbekend, niet "thuis" uit het voorbeeld
    };
  }, [live, states]);

  // ---- Zon per omvormer (Envoy lokaal), meetstekkers, deurbel ----
  const extra = useMemo(() => {
    // Voorbeeld van wat HA straks automatisch vindt (apparaten uit je laptop-HA, 18 dec).
    const DEMO_APP = [
      { id: "sensor.vaatwasser_operation_state", name: "Vaatwasser (Siemens)", w: 1210, how: "afgeleid", kind: "vaatwasser", demoSub: "geleerd uit 6× aan · ~1.210 W, 1,8 kWh per keer", demoKwh: 1.8 },
      { id: "sensor.kookplaat_operation_state", name: "Kookplaat (Siemens)", w: 0, how: "geschat", kind: "kookplaat" },
      { id: "media_player.samsung_tv", name: "Samsung TV", w: 80, how: "geschat", kind: "tv" },
      { id: "vacuum.roomba", name: "Roomba", w: 3, how: "geschat", kind: "stofzuiger" },
    ];
    if (!live) return { inverters: null, meters: {}, doorbell: null, verbruikers: DEMO_APP };
    const inverters = Object.entries(states)
      .filter(([k]) => INVERTER_RE.test(k))
      .map(([k]) => ({ id: k.replace("sensor.inverter_", ""), w: num(states, k) }))
      .filter((x) => x.w != null);
    const meters = Object.fromEntries(APPLIANCES.map((a) => [a.id, num(states, a.meter)]));
    return { inverters: inverters.length ? inverters : null, meters, doorbell: deurbelStand(states), verbruikers: bron?.devices || [] };
  }, [live, states, bron]);

  return {
    ...core,
    loadAgenda,
    loadHa,
    ...extra,
    sources,
    car,
    carAction,
    setCharging,
    daily,
    devices,
    loading,
    errors,
    ha,
    live, // het echte huis (geen voorbeeld); of de cijfers van nu zijn zegt `stil`
    stil, // Pi weg of nog aan het zoeken: { at } = tijd van de getoonde stand, null = nog niets gemeten
    weg,
    states,
    energy,
    lamps,
    setLamp,
    allOff,
    runScene,
    snapshot,
    customScenes,
    scenes: sc.scenes,
    saveScene: sc.saveScene,
    deleteScene: sc.deleteScene,
    patchScene: sc.patchScene,
    resetScene: sc.resetScene,
    moveScene: sc.moveScene,
    rules,
    haUrl: bron?.haUrl,
    toggleRule,
    slaOver,
    reload: () => {
      loadCore();
      loadHa();
    },
    toast,
    say,
  };
}
