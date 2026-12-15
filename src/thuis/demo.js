// Voorbeelddata voor alles wat Home Assistant nog moet leveren.
// Zodra /api/thuis/state "live" teruggeeft, vervangt de app dit per onderdeel.

// Avondsituatie uit het ontwerp: huis 373 W, auto wacht.
export const DEMO_POWER = { huis: 373, auto: 0 };

// Begintoestand lampen (zelfde als het ontwerp). off = niet bereikbaar.
export const DEMO_LAMPS = {
  achter_l: { on: false, bri: 60, c: "#FFC98A" },
  achter_r: { on: false, bri: 60, c: "#FFC98A" },
  go: { on: true, bri: 40, c: "#FF8A5C" },
  eettafel: { on: true, bri: 75, c: "#FFC98A" },
  keuken: { on: true, bri: 100, c: "#FFE2B8" },
  spots_w: { on: true, bri: 35, c: "#FFE6C4" },
  spots_c: { on: true, bri: 30, c: "#9B7BFF" },
  gang: { on: false, bri: 40, c: "#FFC98A" },
  voordeur: { on: true, bri: 50, c: "#FFC98A" },
  spot: { on: false, bri: 50, c: "#FFC98A", off: true },
  bol: { on: true, bri: 55, c: "#FFB866" },
  infuse: { on: false, bri: 50, c: "#FFC98A", off: true },
  boog: { on: true, bri: 65, c: "#FFC98A" },
  staand: { on: true, bri: 45, c: "#FF9A3D" },
};

// Wat een scène doet in demo-modus (live gaat dit via HA-scènes).
export const DEMO_SCENES = {
  avond: (id) => ({ ...DEMO_LAMPS[id] }),
  film: (id) => ({ on: id === "spots_c" || id === "staand", bri: id === "spots_c" ? 20 : 25, c: id === "spots_c" ? "#7C6BFF" : "#FF9A3D" }),
  helder: () => ({ on: true, bri: 100, c: "#FFF1DE" }),
  nacht: (id) => ({ on: id === "gang" || id === "voordeur", bri: id === "gang" ? 8 : 30, c: "#FF9A5C" }),
};

export const DEMO_CAR = { soc: 38, target: 80, range: 150, plugged: true, climate: false, charging: false, chargeState: "ready_for_charging", unlocked: false, doorsOpen: false, windowsOpen: false, mileage: 18420, home: true, kwhNeeded: 32 };

export const DEMO_DAILY = {
  agenda: { title: "Overleg op kantoor", start: "08:30", live: false },
  reistijd: { min: 34, live: false },
  afval: { what: "GFT", days: 1, live: false },
};

export const DEMO_DEVICES = { roomba: "docked", tv: "off", vaat: "ready", ipad: 63, presence: "home" };

export const DEMO_SESSIONS = [
  { d: "Zo 13 dec", t: "01:00 – 04:10 · slim", kwh: "34,2 kWh", zon: "0% zon" },
  { d: "Do 10 dec", t: "23:00 – 01:30 · slim", kwh: "27,5 kWh", zon: "0% zon" },
  { d: "Ma 7 dec", t: "12:40 – 15:10 · zon", kwh: "6,1 kWh", zon: "64% zon" },
];
