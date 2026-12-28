// Eén laadstatus voor alle schermen. De Škoda geeft hooguit elke 5 minuten iets door; laadNu (verbruik.js)
// legt dat naast de slimme meter. Nooit zelf car.chargeState tonen: die kan achterlopen.
//   kort = naast het percentage, lang = hele zin, bezig = er loopt nu stroom naar de auto
const RUST = { connect_cable: "Kabel is los", discharging: "Kabel is los", ready_for_charging: "Laadt niet, kabel zit erin", conserving: "Vol, houdt op peil", charging_interrupted: "Laden onderbroken" };

export function laadStatus(car, start = false) {
  if (car.laadBron === "elders") return { bezig: true, kort: "laadt elders", lang: "Laadt ergens anders, niet aan je eigen meter" };
  if (car.charging) return { bezig: true, kort: "laadt", lang: "Laadt nu" };
  if (start && !car.cableOut) return { bezig: false, kort: "start laden", lang: "Start doorgegeven, je meter ziet nog geen laadstroom" };
  // Net gestopt (of net begonnen): de meter is sneller dan de auto, dus die telt.
  if (car.laadBron === "achter") return { bezig: false, kort: "laadt niet", lang: "Laadt niet. De Škoda meldt nog van wel, maar je meter ziet geen laadstroom" };
  return { bezig: false, kort: "laadt niet", lang: RUST[car.chargeState] || (car.plugged ? "Laadt niet, kabel zit erin" : "Kabel is los") };
}
