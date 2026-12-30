// Welke Home Assistant-entiteiten de Thuis-app gebruikt.
// Dit is het ENIGE bestand dat je hoeft aan te passen als een entity-naam in
// HA anders blijkt (Instellingen > Apparaten en diensten > Entiteiten).
// Ook de serverkant gebruikt deze lijst: alleen entiteiten die hier staan
// worden uitgelezen of geschakeld.
//
// Namen van lampen komen uit /plattegrond/lampen.json (Hue-namen).
// Sensoren volgen packages/bronnen.yaml (vaste namen zon/net/huis).
// Apparaten (Skoda, Roomba, TV, vaatwasser) zijn [Gok]: standaardnamen
// van de integraties, pas aan zodra ze in HA staan.

export const POWER = {
  zon: 'sensor.zon_vermogen',
  net: 'sensor.net_vermogen', // positief = afname, negatief = teruglevering
  huis: 'sensor.huis_verbruik',
  auto: 'sensor.laadpaal_vermogen', // komt pas met Alfen Modbus (fase 6)
  gasMeter: 'sensor.gas_vandaag', // totale meterstand in m³, geen dagverbruik; de oude naam blijft, want koppelingen zijn eronder bewaard
};

// Meterstanden (kWh-tellers van de HomeWizard P1) voor de vergelijking vast vs dynamisch.
// De app leest hier de uurstatistieken van (verbruik/teruglevering per uur). [Gok]: standaardnamen.
export const METER = {
  import: 'sensor.p1_meter_energy_import',
  export: 'sensor.p1_meter_energy_export',
};

// Herkenning van de echte sensoren in de aansluit-checklist (Engelse en Nederlandse namen van
// HomeWizard en Envoy). Getest op entity-id plus weergavenaam; een treffer staat bovenaan de keuzelijst.
export const HINTS = {
  [POWER.zon]: /current[ _]power[ _]production|huidige[ _](stroom|energie|vermogens)?productie/i,
  [POWER.net]: /p1[ _]meter[ _](active[ _])?(power|vermogen)$/i,
  [POWER.gasMeter]: /gas[ _]?meter/i,
  [METER.import]: /energy[ _]import$|energie[ _]?afname([ _]totaal)?$/i,
  [METER.export]: /energy[ _]export$|energie[ _]?teruglevering([ _]totaal)?$/i,
};

// x/y in % van de plattegrond (zelfde ontwerp als het designconcept).
// type: color (kleur + wittint) | ct (alleen wittint) | dim (alleen helderheid) | plug (aan/uit).
// Echte entity-namen uit laptop-HA (16 dec). Wat een lamp kan, leest de app live uit HA
// (supported_color_modes); type is alleen de terugval.
// Een lamp met meerdere entities is één knop
// (bijv. 4 spots), die schakelt de hele groep.
export const LAMPS = [
  { id: 'achter_l', name: 'Achter L', room: 'Tuin', x: 12.2, y: 8.5, type: 'dim', entities: ['light.achtertuin_achter_l'] },
  { id: 'achter_r', name: 'Achter R', room: 'Tuin', x: 41.7, y: 8.5, type: 'dim', entities: ['light.achtertuin_achter_r'] },
  { id: 'go', name: 'Hue Go', room: 'Eethoek', x: 44.8, y: 18.5, type: 'color', entities: ['light.eethoek_hue_go_1'] },
  { id: 'eettafel', name: 'Eettafel', room: 'Eethoek', x: 26.1, y: 24.5, type: 'dim', entities: ['light.eethoek_eettafel'] },
  { id: 'keuken', name: 'Keuken', room: 'Keuken · 4 lampen', x: 58.7, y: 38.3, type: 'plug', entities: ['light.keuken_hue_smart_plug_1'] },
  {
    id: 'spots_w', name: 'Eethoek spots', room: 'Keuken · 4 spots', x: 19.1, y: 41.4, type: 'dim', memberLabel: 'Spot',
    entities: ['light.eethoek_hue_white_spot_1', 'light.eethoek_hue_white_spot_2', 'light.eethoek_hue_white_spot_3', 'light.eethoek_hue_white_spot_4'],
  },
  {
    id: 'spots_c', name: 'Spots en-suite', room: 'Woonkamer · 4 spots', x: 25.0, y: 53.9, type: 'color', memberLabel: 'Spot',
    entities: ['light.spots_en_suite_hue_color_spot_1', 'light.spots_en_suite_hue_color_spot_2', 'light.spots_en_suite_hue_color_spot_3', 'light.spots_en_suite_hue_color_spot_4'],
  },
  { id: 'gang', name: 'Gang', room: 'Hal', x: 56.5, y: 63.8, type: 'dim', entities: ['light.gang_gang_2'] },
  { id: 'voordeur', name: 'Voordeur', room: 'Buiten', x: 66.1, y: 74.2, type: 'color', entities: ['light.voordeur_voordeur_2'] },
  { id: 'spot', name: 'Spot', room: 'Woonkamer', x: 49.1, y: 76.5, type: 'color', entities: ['light.woonkamer_spot'] },
  { id: 'bol', name: 'Bol', room: 'Woonkamer', x: 49.1, y: 86.6, type: 'color', entities: ['light.woonkamer_bol'] },
  { id: 'infuse', name: 'Infuse plafond', room: 'Woonkamer', x: 29.6, y: 74.2, type: 'color', entities: ['light.woonkamer_hue_infuse_ceiling_1'] },
  { id: 'boog', name: 'Booglamp', room: 'Woonkamer', x: 10.0, y: 69.1, type: 'dim', entities: ['light.woonkamer_booglamp'] },
  { id: 'staand', name: 'Staande lamp', room: 'Woonkamer', x: 10.0, y: 89.3, type: 'color', entities: ['light.woonkamer_staande_lamp'] },
];

// Vaste scènes: de app schakelt de lampen zelf, in HA is er niets voor nodig.
// lampen = stand per lamp-id, blijf = niet aanraken, alle andere lampen gaan naar `rest`.
// Kan een lamp geen kleur of wittint, dan gebruikt hij alleen de helderheid.
const BUITEN = ['achter_l', 'achter_r', 'voordeur'];
export const SCENES = [
  { id: 'avond', label: 'Avond', dot: '#FFB866', blijf: ['achter_l', 'achter_r'], rest: { on: false }, lampen: {
    eettafel: { on: true, bri: 70 }, boog: { on: true, bri: 70 }, keuken: { on: true }, spots_w: { on: true, bri: 35 },
    spots_c: { on: true, bri: 30, c: '#9B7BFF' }, voordeur: { on: true, bri: 50, kelvin: 2700 },
    go: { on: true, bri: 45, c: '#FF9A3D' }, bol: { on: true, bri: 45, c: '#FF9A3D' }, staand: { on: true, bri: 45, c: '#FF9A3D' } } },
  { id: 'film', label: 'Film', dot: '#9B7BFF', blijf: BUITEN, rest: { on: false }, lampen: {
    spots_c: { on: true, bri: 20, c: '#7C6BFF' }, staand: { on: true, bri: 25, c: '#FF9A3D' } } },
  { id: 'helder', label: 'Helder', dot: '#EAF2FF', blijf: BUITEN, rest: { on: true, bri: 100, kelvin: 4000 }, lampen: {} },
  { id: 'nacht', label: 'Nacht', dot: '#FF8A5C', blijf: [], rest: { on: false }, lampen: {
    gang: { on: true, bri: 8 }, voordeur: { on: true, bri: 30, kelvin: 2200 } } },
];

export const DEVICES = {
  presence: 'person.remco',
  // Officiële Škoda-integratie (HA Core sinds 2026.11, API-sleutel uit de
  // MyŠkoda-app > Profiel > Smart Home). De oude HACS-integratie MySkoda werkt
  // sinds eind nov 2026 niet meer. Kan: airco/voorverwarmen aan/uit +
  // temperatuur, laden start/stop, laadlimiet. Kan NIET: slot open/dicht,
  // laden inplannen, standkachel. Entity-namen [Gok]: <auto>_<sleutel>.
  skoda: {
    soc: 'sensor.skoda_battery_state_of_charge', range: 'sensor.skoda_electric_range',
    plug: 'binary_sensor.skoda_charging_cable', chargeState: 'sensor.skoda_charging_state',
    power: 'sensor.skoda_charging_power', // laadvermogen in kW, elke 5 min
    climate: 'climate.skoda_air_conditioning', limit: 'number.skoda_charge_limit', charging: 'switch.skoda_charging',
    lock: 'binary_sensor.skoda_lock', doors: 'binary_sensor.skoda_doors', windows: 'binary_sensor.skoda_windows',
    mileage: 'sensor.skoda_mileage', position: 'device_tracker.skoda',
  },
  roomba: { vacuum: 'vacuum.roomba', maxPerWeek: 3 },
  tv: { player: 'media_player.samsung_tv' },
  vaat: { state: 'sensor.vaatwasser_operation_state', remote: 'binary_sensor.vaatwasser_remote_start', program: 'select.vaatwasser_selected_program', start: 'script.vaatwasser_start' }, // Siemens via Home Connect; script uit packages/vaatwasser.yaml
  // Ring-deurbel via de Ring-integratie. Heten ze in HA anders, dan vindt vindDeurbel ze.
  // Geen foto's: zonder Ring-abonnement geeft HA geen beeld door (docs/THUIS.md, Deurbel).
  deurbel: {
    ding: 'event.voordeur_ding', beweging: 'event.voordeur_beweging', activiteit: 'sensor.voordeur_laatste_activiteit',
    batterij: 'sensor.voordeur_batterij', gong: 'switch.voordeur_gong_voor_thuis', detectie: 'switch.voordeur_bewegingsdetectie',
  },
};

// De Škoda-integratie noemt entities naar de naam van de auto en in de taal van HA. Daarom
// herkennen op soort (device_class en mogelijke standen), met de naam alleen waar het moet.
const dc = (s) => s.attributes?.device_class;
const nm = (s) => `${s.entity_id} ${s.attributes?.friendly_name || ''}`;
const K = DEVICES.skoda;
export const isCarState = (s) => s.entity_id.startsWith('sensor.') && ['ready_for_charging', 'connect_cable'].every((o) => s.attributes?.options?.includes(o));
// Alle entities van de auto beginnen met dezelfde naam; de laadstatus verraadt welke dat is.
export const firstWord = (s) => s.entity_id.split('.')[1].split('_')[0];
export const carWord = (all) => { const s = all.find(isCarState); return s ? firstWord(s) : null; };
// Het laadvermogen van de auto, als er precies één vermogenssensor van de auto is.
export function vindLaadvermogen(all) {
  const car = carWord(all);
  const c = car ? all.filter((s) => s.entity_id.startsWith('sensor.') && firstWord(s) === car && dc(s) === 'power') : [];
  return c.length === 1 ? c[0].entity_id : null;
}
// De deurbel is het enige event met device_class doorbell; de rest van het apparaat begint met dezelfde naam.
const B = DEVICES.deurbel;
const DEURBEL_IS = {
  [B.beweging]: (s) => dc(s) === 'motion',
  [B.activiteit]: (s) => dc(s) === 'timestamp' && /activi/i.test(nm(s)),
  [B.batterij]: (s) => dc(s) === 'battery',
  [B.gong]: (s) => /gong|chime/i.test(nm(s)),
  [B.detectie]: (s) => /beweging|motion/i.test(nm(s)),
};
export function vindDeurbel(all) {
  const bel = all.filter((s) => s.entity_id.startsWith('event.') && dc(s) === 'doorbell');
  if (bel.length !== 1) return {};
  const uit = { [B.ding]: bel[0].entity_id };
  const naam = bel[0].entity_id.split('.')[1].replace(/_[^_]+$/, '');
  for (const [canon, is] of Object.entries(DEURBEL_IS)) {
    const c = all.filter((s) => s.entity_id.startsWith(`${canon.split('.')[0]}.${naam}_`) && is(s));
    if (c.length === 1) uit[canon] = c[0].entity_id;
  }
  return uit;
}
export const MATCH = {
  [K.soc]: (s) => dc(s) === 'battery' && s.attributes?.unit_of_measurement === '%',
  [K.range]: (s) => dc(s) === 'distance' && /electric|elektri/i.test(nm(s)),
  [K.plug]: (s) => dc(s) === 'plug',
  [K.chargeState]: isCarState,
  [K.power]: (s) => dc(s) === 'power',
  [K.climate]: () => true,
  [K.limit]: (s) => dc(s) === 'battery' || /limit|limiet/i.test(nm(s)),
  [K.charging]: (s) => /charging|laden/i.test(nm(s)) && !/reduced|verminder|beperk|verlaag|gereduceer/i.test(nm(s)),
  [K.lock]: (s) => dc(s) === 'lock' && !/cable|kabel/i.test(nm(s)),
  [K.doors]: (s) => dc(s) === 'door',
  [K.windows]: (s) => dc(s) === 'window' && !/sunroof|dak/i.test(nm(s)),
  [K.mileage]: (s) => dc(s) === 'distance' && /mileage|kilometer|odometer/i.test(nm(s)),
  [K.position]: () => true,
};
// Rekent de app zelf uit als HA hem niet heeft.
export const COMPUTED = { [POWER.huis]: 'rekent de app zelf uit' };

// Verbruik per (soort) apparaat. Een slimme meter meet alleen het hele huis, dus:
// - meter: eigen meting (meetstekker, bv. HomeWizard Energy Socket) [Gok-namen]
// - est:   schatting in de app als er geen meter is (gemiddeld vermogen in W)
// Lampen worden in de app geschat uit helderheid × LAMP_W (of PowerCalc in HA).
export const APPLIANCES = [
  { id: 'koel', name: 'Koelkast en vriezer', meter: 'sensor.koelkast_vermogen', est: 45, c: '#2DD4BF' },
  { id: 'vaat', name: 'Vaatwasser', meter: 'sensor.vaatwasser_vermogen', est: null, c: '#5E9BFF' },
  { id: 'tv', name: 'TV-hoek', meter: 'sensor.tv_vermogen', est: null, c: '#A98CFF' },
];
// Eén meetstekker die van apparaat naar apparaat gaat (Huis > Meetstekker). Welk apparaat erin zit, kiest Remco in de app.
export const STEKKER = { kwh: 'sensor.meetstekker_energie', w: 'sensor.meetstekker_vermogen' };
// De stekker herkennen, van welk merk ook: een vermogenssensor met een kWh-teller van hetzelfde apparaat. Alleen bij precies één.
const GEEN_STEKKER = /envoy|inverter|omvormer|p1|zon_|net_|huis_|productie|production|opwek|grid|laadpaal|powercalc/i;
const GEEN_TELLER = /export|teruglever|today|vandaag|month|maand|week|year|jaar|dag/i;
export function vindStekker(all) {
  const auto = carWord(all), eigen = new Set(APPLIANCES.map((a) => a.meter));
  const mag = (s) => s.entity_id.startsWith('sensor.') && !GEEN_STEKKER.test(s.entity_id) && !s.attributes?.source_entity && !eigen.has(s.entity_id) && firstWord(s) !== auto;
  const tellers = all.filter((s) => mag(s) && dc(s) === 'energy' && /^total/.test(s.attributes?.state_class || '') && !GEEN_TELLER.test(nm(s)));
  const uit = [];
  for (const p of all.filter((s) => mag(s) && dc(s) === 'power')) {
    const w = p.entity_id.split('_');
    for (const n of [1, 2]) {
      const t = w.length > n ? tellers.filter((s) => s.entity_id.startsWith(`${w.slice(0, -n).join('_')}_`)) : [];
      if (t.length === 1 && !uit.some((x) => x[1] === t[0])) uit.push([p, t[0]]);
      if (t.length) break;
    }
  }
  return uit.length === 1 ? { [STEKKER.w]: uit[0][0].entity_id, [STEKKER.kwh]: uit[0][1].entity_id } : {};
}
// Maximaal vermogen per lamp(type) in W bij 100% helderheid (Hue-specificaties, afgerond).
export const LAMP_W = { color: 9.5, ct: 8.5, dim: 9, plug: 20, go: 6, spot: 5.5, infuse: 30 };
// Per-omvormer vermogen uit de lokale Envoy-integratie: sensor.inverter_<serienummer>.
export const INVERTER_RE = /^sensor\.inverter_\d+$/;

// Dagelijkse info. [Gok] namen tot HA draait:
// - agenda: Google Agenda-integratie (calendar.*, volgende afspraak)
// - reistijd: Waze Travel Time naar werk
// - afval: integratie Afvalbeheer (Lingewaard), volgende ophaaldag
// Regen komt niet uit HA maar rechtstreeks van Buienradar (/api/rain).
export const DAILY = {
  agenda: 'calendar.remco',
  reistijd: 'sensor.reistijd_werk',
  afval: 'sensor.afval_volgende',
};

// Herinneringen: een takenlijst in HA (integratie Lokale takenlijst, naam "Herinneringen") die de
// Home Assistant-app op de iPhone gelijk houdt met één lijst uit Herinneringen (Reminders Sync).
export const TAKEN = 'todo.herinneringen';
// Boodschappen uit een recept: tweede lokale takenlijst, op dezelfde manier gelijk met de iPhone.
export const BOODSCHAPPEN = 'todo.boodschappen';

// Tekstvelden (helpers) in HA die bij een slimme regel horen; Remco maakt ze één keer aan.
export const HELPERS = { autoMorgen: 'input_text.auto_morgen', roombaDagen: 'input_text.roomba_dagen' };

// Slimme regels = HA-automations (aan/uit te zetten vanuit de app). De automatisering zelf staat
// kant-en-klaar in src/thuis/regels.js. nog = waarom een regel nu niet aan te sluiten is.
export const RULES = [
  { id: 'laden', entity: 'automation.auto_vergeten_te_laden', t: 'Spots en-suite rood: auto moet nog laden', s: 'Vanaf 21:30: rit morgen, te weinig in de accu en hij laadt niet → kleurspot 1 en 2 en de lamp midden in de woonkamer een minuut rood. Kom je tussen 21:30 en 23:30 thuis, dan ook', c: 'var(--car)', def: true },
  { id: 'vol', entity: 'automation.auto_vol_melding', t: 'Spots en-suite groen: auto vol', s: 'Klaar met laden op de laadlimiet → kleurspot 1 en 2 een minuut groen, tussen 7:00 en 23:30', c: 'var(--car)', def: true },
  { id: 'klaar', entity: 'automation.vaatwasser_klaar', t: 'Spots en-suite blauw: vaatwasser klaar', s: 'Programma klaar en iemand thuis → kleurspot 1 en 2 een minuut blauw, tussen 7:00 en 23:30', c: 'var(--grid)', def: true },
  { id: 'weg', entity: 'automation.zuigen_bij_vertrek', t: 'Zuigen als je weg bent', s: '10 minuten niemand thuis → Roomba start, max. 3 dagen per week · thuiskomen → dock', c: 'var(--good)', def: true, let: 'Telt alleen mensen die als persoon in Home Assistant staan. Is er iemand anders thuis, dan start hij ook.' },
  { id: 'buiten', entity: 'automation.buitenlampen_aan_zonsondergang', t: 'Voordeurlamp bij zonsondergang', s: 'Voordeur aan bij zonsondergang, uit om 23:30', c: 'var(--sunf)', def: true },
  { id: 'uit', entity: 'automation.alles_uit_bij_vertrek', t: 'Alles uit bij vertrek', s: '10 minuten niemand thuis → lampen binnen, tv en keukenstekker uit', c: 'var(--grid)', def: false, let: 'Telt alleen mensen die als persoon in Home Assistant staan. Is er iemand anders thuis, dan gaat daar ook alles uit.' },
  { id: 'vaat', entity: 'automation.vaatwasser_op_zon', t: 'Vaatwasser draait op zon', s: 'Een uur lang meer dan 1,5 kW over → vaatwasser start', c: 'var(--sunf)', def: true, nog: 'Heeft pas zin in het voorjaar: in de winter is er bijna nooit 1,5 kW over.' },
  { id: 'storing', entity: 'automation.storing_zonnepanelen', t: 'Waarschuwing zonnepanelen', s: 'Daglicht maar 0 W → signaal', c: 'var(--sun)', def: true, nog: 'Niet nodig: de app stuurt al een melding als de opbrengst van gisteren niet klopt.' },
  { id: 'ipad', entity: 'automation.ipad_nacht_dimmen', t: 'iPad ’s nachts gedimd', s: '23:00–07:00 scherm op 10%', c: 'var(--mute)', def: true, nog: 'Kan niet vanuit Home Assistant. Op de iPad zelf: Instellingen, Beeldscherm en helderheid.' },
];

// Acties die de app via HA mag uitvoeren (domein -> toegestane services).
export const ALLOWED_SERVICES = {
  light: ['turn_on', 'turn_off', 'toggle'],
  automation: ['turn_on', 'turn_off'],
  vacuum: ['start', 'return_to_base', 'stop', 'pause'],
  media_player: ['turn_on', 'turn_off', 'volume_up', 'volume_down', 'volume_mute'],
  climate: ['turn_on', 'turn_off', 'set_temperature'],
  number: ['set_value'],
  switch: ['turn_on', 'turn_off'],
  script: ['turn_on'],
};

export function allEntities() {
  const out = new Set([...Object.values(POWER), ...Object.values(METER)]);
  for (const l of LAMPS) l.entities.forEach((e) => out.add(e));
  out.add(DEVICES.presence);
  for (const k of ['skoda', 'roomba', 'tv', 'vaat', 'deurbel']) Object.values(DEVICES[k]).forEach((e) => typeof e === 'string' && out.add(e));
  for (const a of APPLIANCES) if (a.meter) out.add(a.meter);
  Object.values(STEKKER).forEach((e) => out.add(e));
  for (const r of RULES) out.add(r.entity);
  Object.values(HELPERS).forEach((e) => out.add(e));
  Object.values(DAILY).forEach((e) => out.add(e));
  out.add(TAKEN);
  out.add(BOODSCHAPPEN);
  return out;
}

// Bronnen voor de aansluit-checklist: welke entiteiten bij welke stap horen,
// met een leesbaar label. Volgorde = volgorde van koppelen.
const SKODA_NL = { soc: 'Accu %', range: 'Bereik', plug: 'Laadkabel', chargeState: 'Laadstatus', power: 'Laadvermogen', climate: 'Airco/voorverwarmen', limit: 'Laadlimiet', charging: 'Laden aan/uit', lock: 'Slot', doors: 'Deuren', windows: 'Ramen', mileage: 'Kilometerstand', position: 'Locatie' };
export function sourceGroups() {
  return [
    { key: 'energie', label: 'Energie (HomeWizard P1 + Envoy)', how: 'In HA: HomeWizard- en Enphase Envoy-integratie.', items: [
      { e: POWER.zon, t: 'Zon vermogen' }, { e: POWER.net, t: 'Net vermogen' }, { e: POWER.huis, t: 'Huis verbruik' }, { e: POWER.gasMeter, t: 'Gasmeter, totale stand (m³)' },
      { e: METER.import, t: 'Teller afname (kWh)' }, { e: METER.export, t: 'Teller teruglevering (kWh)' }] },
    { key: 'lampen', label: 'Lampen (Hue)', how: 'In HA: Philips Hue-integratie, knop op de Bridge indrukken.', items: [
      ...LAMPS.flatMap((l) => l.entities.map((e, i) => ({ e, t: l.entities.length > 1 ? `${l.name} ${i + 1}` : l.name })))] },
    { key: 'skoda', label: 'Škoda', how: 'In HA: integratie "Škoda" (HA 2026.11+), API-sleutel uit MyŠkoda > Profiel > Smart Home + VIN.', items: Object.entries(DEVICES.skoda).map(([k, e]) => ({ e, t: SKODA_NL[k] || k })) },
    { key: 'laadpaal', label: 'Laadpaal (Alfen via Modbus)', how: 'Modbus TCP op de Alfen aan (installateur/E-Flux), dan Modbus-config in HA. Pas daarna stuurt het laadplan de paal echt.', items: [{ e: POWER.auto, t: 'Laadpaal vermogen' }] },
    { key: 'apparaten', label: 'Huis en apparaten', how: 'In HA: Companion-app op iPhone (aanwezigheid), iRobot, Samsung Smart TV, Home Connect (Siemens vaatwasser en kookplaat).', items: [
      { e: DEVICES.presence, t: 'Aanwezigheid' }, { e: DEVICES.roomba.vacuum, t: 'Roomba' }, { e: DEVICES.tv.player, t: 'Samsung TV' },
      { e: DEVICES.vaat.state, t: 'Vaatwasser status' }, { e: DEVICES.vaat.remote, t: 'Vaatwasser op afstand' }, { e: DEVICES.vaat.program, t: 'Vaatwasser programma' }, { e: DEVICES.vaat.start, t: 'Vaatwasser start-script' }] },
    { key: 'deurbel', label: 'Ring-deurbel', how: 'In HA: Ring-integratie. De app koppelt de onderdelen daarna zelf.', items: [
      { e: B.ding, t: 'Bel ingedrukt' }, { e: B.beweging, t: 'Beweging' }, { e: B.activiteit, t: 'Laatste activiteit' },
      { e: B.batterij, t: 'Batterij' }, { e: B.gong, t: 'Gong in huis' }, { e: B.detectie, t: 'Bewegingsdetectie' }] },
    { key: 'meters', label: 'Meetstekkers (verbruik per apparaat)', how: 'Optioneel: HomeWizard Energy Socket per apparaat, in HA via de HomeWizard-integratie. Zonder meter schat de app.', items: [
      { e: STEKKER.kwh, t: 'Meetstekker die rondgaat: teller (kWh)' }, { e: STEKKER.w, t: 'Meetstekker die rondgaat: vermogen' }, ...APPLIANCES.map((a) => ({ e: a.meter, t: a.name }))] },
    { key: 'dag', label: 'Agenda, reistijd, afval', how: 'In HA: Google Agenda, Waze Travel Time, Afvalbeheer (Lingewaard).', items: [
      { e: DAILY.agenda, t: 'Agenda' }, { e: DAILY.reistijd, t: 'Reistijd (Waze)' }, { e: DAILY.afval, t: 'Afval' }] },
    { key: 'herinneringen', label: 'Herinneringen (iPhone)', how: 'Stappen staan in Instellingen > Herinneringen.', items: [{ e: TAKEN, t: 'Takenlijst' }] },
    { key: 'boodschappen', label: 'Boodschappen (iPhone)', how: 'Stappen staan in Huis > Recepten > iPhone instellen.', items: [{ e: BOODSCHAPPEN, t: 'Boodschappenlijst' }] },
    { key: 'regels', label: 'Slimme regels', how: 'In de app: Instellingen > Slimme regels, tik bij een regel op Aansluiten.', items: RULES.filter((r) => !r.nog).map((r) => ({ e: r.entity, t: r.t })) },
  ];
}
