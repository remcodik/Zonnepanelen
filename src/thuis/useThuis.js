// Eén datalaag voor de hele app.
// - Echt nu al: Enphase (zon), historie, prijzen (EPEX), zonverwachting, tarieven.
// - Via Home Assistant (/api/thuis/state): live W, lampen, apparaten, regels.
//   Zonder HA geeft die "demo" en vult de app voorbeelddata in.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getJson, haService } from "./api.js";
import { LAMPS, POWER, SCENES, RULES, DEVICES, DAILY } from "../../api/_lib/thuis-config.js";
import { DEMO_LAMPS, DEMO_SCENES, DEMO_POWER, DEMO_CAR, DEMO_DAILY, DEMO_DEVICES } from "./demo.js";
import { rgbToHex, hexToRgb, kelvinToHex } from "./format.js";

const HA_POLL_MS = 10000;

function num(states, id) {
  const s = states?.[id];
  if (!s || s.state === "unavailable" || s.state === "unknown") return null;
  const n = Number(s.state);
  return Number.isFinite(n) ? n : null;
}

// Lamp(groep) uit HA-states: aan als één entity aan is.
function lampFromHa(lamp, states) {
  const ss = lamp.entities.map((e) => states[e]).filter(Boolean);
  if (!ss.length || ss.every((s) => s.state === "unavailable")) return { on: false, bri: 50, c: "#FFC98A", off: true };
  const on = ss.filter((s) => s.state === "on");
  const ref = on[0] || ss[0];
  const c = ref.rgb ? rgbToHex(ref.rgb) : ref.color_temp_kelvin ? kelvinToHex(ref.color_temp_kelvin) : "#FFC98A";
  return { on: on.length > 0, bri: ref.brightness ? Math.max(1, Math.round((ref.brightness / 255) * 100)) : 100, c };
}

export function useThuis() {
  const [core, setCore] = useState({});
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ha, setHa] = useState({ mode: "laden" });
  const [demoLamps, setDemoLamps] = useState(DEMO_LAMPS);
  const [override, setOverride] = useState({}); // optimistisch, tot de volgende HA-poll
  const [demoRules, setDemoRules] = useState({});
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

  // ---- Lampen ----
  const lamps = useMemo(
    () =>
      LAMPS.map((l) => {
        const base = live ? lampFromHa(l, states) : demoLamps[l.id];
        return { ...l, ...base, ...(override[l.id] || {}) };
      }),
    [live, states, demoLamps, override],
  );

  const setLamp = useCallback(
    async (id, patch) => {
      const lamp = LAMPS.find((l) => l.id === id);
      if (!live) {
        setDemoLamps((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
        return;
      }
      setOverride((o) => ({ ...o, [id]: { ...(o[id] || {}), ...patch } }));
      try {
        if (patch.on === false) await haService("light", "turn_off", lamp.entities);
        else {
          const data = {};
          if (patch.bri != null) data.brightness_pct = patch.bri;
          if (patch.kelvin) data.color_temp_kelvin = patch.kelvin;
          else if (patch.c && lamp.type === "color") data.rgb_color = hexToRgb(patch.c);
          await haService("light", "turn_on", lamp.entities, data);
        }
      } catch (e) {
        say(`${lamp.name}: ${e.message}`);
        loadHa();
      }
    },
    [live, say, loadHa],
  );

  const allOff = useCallback(async () => {
    if (!live) {
      setDemoLamps((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { ...v, on: false }])));
      return;
    }
    setOverride(Object.fromEntries(LAMPS.map((l) => [l.id, { on: false }])));
    try {
      await haService("light", "turn_off", LAMPS.flatMap((l) => l.entities));
    } catch (e) {
      say(e.message);
      loadHa();
    }
  }, [live, say, loadHa]);

  const runScene = useCallback(
    async (sceneId) => {
      if (!live) {
        setDemoLamps((d) => Object.fromEntries(Object.keys(d).map((id) => [id, { ...d[id], ...DEMO_SCENES[sceneId](id), off: d[id].off }])));
        return;
      }
      try {
        await haService("scene", "turn_on", SCENES.find((s) => s.id === sceneId).entity);
        setTimeout(loadHa, 800);
      } catch (e) {
        say(e.message);
      }
    },
    [live, say, loadHa],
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

  return {
    ...core,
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
