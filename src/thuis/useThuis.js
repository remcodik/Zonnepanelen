// Eén datalaag voor de hele app.
// - Echt nu al: Enphase (zon), historie, prijzen (EPEX), zonverwachting, tarieven.
// - Via Home Assistant (/api/thuis/state): live W, lampen, apparaten, regels.
//   Zonder HA geeft die "demo" en vult de app voorbeelddata in.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getJson, haService } from "./api.js";
import { LAMPS, POWER, SCENES, RULES, DEVICES, DAILY, APPLIANCES, INVERTER_RE } from "../../api/_lib/thuis-config.js";
import { DEMO_LAMPS, DEMO_SCENES, DEMO_POWER, DEMO_CAR, DEMO_DAILY, DEMO_DEVICES } from "./demo.js";
import { rgbToHex, hexToRgb, kelvinToHex } from "./format.js";
import { useScenes } from "./scenes.js";
import { lampCaps } from "./caps.js";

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
  const [demoEnt, setDemoEnt] = useState(demoEntities);
  const [override, setOverride] = useState({}); // optimistisch, tot de volgende HA-poll
  const [demoRules, setDemoRules] = useState({});
  const { customScenes, saveScene, deleteScene } = useScenes();
  const [toast, setToast] = useState(null);
  const toastTimer = useRef();

  const say = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const loadCore = useCallback(async () => {
    setLoading(true);
    const names = ["summary", "history", "settings", "forecast", "prices", "rain"];
    const paths = ["/api/enphase/summary", "/api/enphase/history", "/api/settings", "/api/forecast", "/api/prices", "/api/rain"];
    const labels = ["Zon nu", "Historie", "Instellingen", "Zonverwachting", "Stroomprijzen", "Buienradar"];
    const res = await Promise.allSettled(paths.map(getJson));
    const next = {};
    const errs = [];
    res.forEach((r, i) => {
      if (r.status === "fulfilled") next[names[i]] = r.value;
      else errs.push(`${labels[i]}: ${r.reason.message}`);
    });
    if (next.history?.warning) errs.push(next.history.warning);
    setCore((c) => ({ ...c, ...next }));
    setErrors(errs);
    setLoading(false);
  }, []);

  const loadHa = useCallback(async () => {
    try {
      const r = await getJson("/api/thuis/state");
      setHa(r);
      setOverride({});
    } catch (e) {
      setHa({ mode: "fout", error: e.message });
    }
  }, []);

  useEffect(() => {
    loadCore();
    loadHa();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        loadCore();
        loadHa();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loadCore, loadHa]);

  useEffect(() => {
    if (ha.mode !== "live") return;
    const t = setInterval(() => document.visibilityState === "visible" && loadHa(), HA_POLL_MS);
    return () => clearInterval(t);
  }, [ha.mode, loadHa]);

  const live = ha.mode === "live";
  const states = live ? ha.states || {} : null;

  // ---- Energie nu ----
  const energy = useMemo(() => {
    const enphaseW = core.summary?.current_power_w ?? null;
    if (live) {
      const zon = num(states, POWER.zon) ?? enphaseW;
      const net = num(states, POWER.net);
      const huis = num(states, POWER.huis) ?? (zon != null && net != null ? Math.max(0, zon + net) : null);
      const auto = num(states, POWER.auto) ?? 0;
      return { zon, net, huis, auto, live: true, zonSource: num(states, POWER.zon) != null ? "Envoy" : "Enphase-cloud" };
    }
    const zon = enphaseW ?? 0;
    const huis = DEMO_POWER.huis;
    const auto = DEMO_POWER.auto;
    return { zon, huis, auto, net: huis + auto - zon, live: false, zonSource: "Enphase-cloud" };
  }, [live, states, core.summary]);

  // ---- Lampen (per entity; groepen zoals 4 spots ook per lamp) ----
  const ent = useMemo(() => {
    const base = live ? Object.fromEntries(LAMPS.flatMap((l) => l.entities.map((e) => [e, entFromHa(states[e])]))) : demoEnt;
    if (!Object.keys(override).length) return base;
    const out = { ...base };
    for (const [e, v] of Object.entries(override)) if (out[e]) out[e] = { ...out[e], ...v };
    return out;
  }, [live, states, demoEnt, override]);

  const lamps = useMemo(() => LAMPS.map((l) => ({ ...l, ...groupOf(l, ent) })), [ent]);

  // targets: { entity_id: {on, bri, c, kelvin} }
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
      setOverride((o) => {
        const n = { ...o };
        for (const [e, v] of Object.entries(norm)) n[e] = { ...(n[e] || {}), ...v };
        return n;
      });
      try {
        const fitted = Object.fromEntries(Object.entries(norm).map(([e, v]) => [e, fitCaps(e, v, ent[e])]));
        for (const [svc, ents, data] of batchCalls(fitted)) await haService("light", svc, ents, data);
      } catch (e) {
        say(`${label || "Lampen"}: ${e.message}`);
        loadHa();
      }
    },
    [live, say, loadHa, ent],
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

  // Vaste scènes (HA-scènes) en eigen scènes (opgeslagen per entity).
  const runScene = useCallback(
    async (sceneId) => {
      const custom = customScenes.find((x) => x.id === sceneId);
      if (custom) return applyTargets(custom.lights, custom.label);
      if (!live) {
        setDemoEnt((d) => {
          const n = { ...d };
          for (const l of LAMPS) for (const e of l.entities) n[e] = { ...n[e], kelvin: null, ...DEMO_SCENES[sceneId](l.id), off: n[e].off };
          return n;
        });
        return;
      }
      try {
        await haService("scene", "turn_on", SCENES.find((s) => s.id === sceneId).entity);
        setTimeout(loadHa, 800);
      } catch (e) {
        say(e.message);
      }
    },
    [live, say, loadHa, applyTargets, customScenes],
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
      if (!r.known) return say("Deze regel staat nog niet in Home Assistant");
      try {
        await haService("automation", r.on ? "turn_off" : "turn_on", r.entity);
        setTimeout(loadHa, 500);
      } catch (e) {
        say(e.message);
      }
    },
    [live, say, loadHa],
  );

  // ---- Skoda (officiële Škoda-integratie in HA: lezen én schakelen) ----
  const [demoCar, setDemoCar] = useState(DEMO_CAR);
  const car = useMemo(() => {
    if (!live) return { ...demoCar, live: false };
    const k = DEVICES.skoda;
    const soc = num(states, k.soc);
    if (soc == null) return { ...demoCar, live: false };
    return {
      live: true,
      soc,
      range: num(states, k.range),
      plugged: states[k.plug]?.state === "on",
      climate: states[k.climate] ? !["off", "unavailable"].includes(states[k.climate].state) : false,
      target: num(states, k.limit) ?? 80,
      charging: states[k.charging]?.state === "on",
      chargeState: states[k.chargeState]?.state,
      unlocked: states[k.lock]?.state === "on",
      doorsOpen: states[k.doors]?.state === "on",
      windowsOpen: states[k.windows]?.state === "on",
      mileage: num(states, k.mileage),
      home: states[k.position] ? states[k.position].state === "home" : null,
      kwhNeeded: soc != null ? Math.max(0, Math.round(((num(states, k.limit) ?? 80) - soc) * 0.77)) : demoCar.kwhNeeded,
    };
  }, [live, states, demoCar]);

  const carAction = useCallback(
    async (what, value) => {
      const k = DEVICES.skoda;
      if (!car.live) {
        setDemoCar((c) => (what === "climate" ? { ...c, climate: !c.climate } : what === "limit" ? { ...c, target: value } : { ...c, charging: !c.charging }));
        return;
      }
      try {
        if (what === "climate") await haService("climate", car.climate ? "turn_off" : "turn_on", k.climate);
        if (what === "limit") await haService("number", "set_value", k.limit, { value });
        if (what === "charging") await haService("switch", car.charging ? "turn_off" : "turn_on", k.charging);
        say(what === "climate" ? (car.climate ? "Voorverwarmen gestopt" : "Auto wordt voorverwarmd") : "Doorgegeven aan de Skoda");
        setTimeout(loadHa, 1500);
      } catch (e) {
        say(`Skoda: ${e.message}`);
      }
    },
    [car, say, loadHa],
  );

  // ---- Dag: agenda, reistijd, afval (HA) ----
  const daily = useMemo(() => {
    const out = { ...DEMO_DAILY, live: false };
    if (!live) return out;
    const a = states[DAILY.agenda], r = states[DAILY.reistijd], f = states[DAILY.afval];
    if (a?.message) out.agenda = { title: a.message, start: a.start_time, live: true };
    if (r && num(states, DAILY.reistijd) != null) out.reistijd = { min: Math.round(num(states, DAILY.reistijd)), live: true };
    if (f && f.state && f.state !== "unavailable") out.afval = { what: f.state, days: f.days ?? null, live: true };
    out.live = Boolean(out.agenda.live || out.reistijd.live || out.afval.live);
    return out;
  }, [live, states]);

  const devices = useMemo(() => {
    if (!live) return DEMO_DEVICES;
    const st = (e) => states[e]?.state;
    return {
      roomba: st(DEVICES.roomba.vacuum) ?? DEMO_DEVICES.roomba,
      tv: st(DEVICES.tv.player) ?? DEMO_DEVICES.tv,
      vaat: st(DEVICES.vaat.state) ?? DEMO_DEVICES.vaat,
      ipad: num(states, DEVICES.ipad.battery) ?? DEMO_DEVICES.ipad,
      presence: st(DEVICES.presence) ?? DEMO_DEVICES.presence,
    };
  }, [live, states]);

  // ---- Zon per omvormer (Envoy lokaal), meetstekkers, deurbelfoto's ----
  const extra = useMemo(() => {
    if (!live) return { inverters: null, meters: {}, doorbell: null };
    const inverters = Object.entries(states)
      .filter(([k]) => INVERTER_RE.test(k))
      .map(([k]) => ({ id: k.replace("sensor.inverter_", ""), w: num(states, k) }))
      .filter((x) => x.w != null);
    const meters = Object.fromEntries(APPLIANCES.map((a) => [a.id, num(states, a.meter)]));
    const fotos = states[DEVICES.deurbel.fotos];
    return { inverters: inverters.length ? inverters : null, meters, doorbell: fotos ? { files: fotos.files || [] } : null };
  }, [live, states]);

  return {
    ...core,
    ...extra,
    car,
    carAction,
    daily,
    devices,
    loading,
    errors,
    ha,
    live,
    states,
    energy,
    lamps,
    setLamp,
    allOff,
    runScene,
    snapshot,
    customScenes,
    saveScene,
    deleteScene,
    rules,
    toggleRule,
    reload: () => {
      loadCore();
      loadHa();
    },
    toast,
    say,
  };
}
