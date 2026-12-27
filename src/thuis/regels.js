// Slimme regels als kant-en-klare automatisering voor Home Assistant. De app vult de echte
// entity-namen in (die staan niet in deze openbare code). De alias bepaalt de entity-naam in HA
// (automation.<alias>) en moet dus passen bij RULES in api/_lib/thuis-config.js.
import { DEVICES, HELPERS, LAMPS } from "../../api/_lib/thuis-config.js";

const K = DEVICES.skoda;
const SPOTS = LAMPS.find((l) => l.id === "spots_c").entities.slice(0, 2);
const BUITEN = LAMPS.find((l) => l.id === "voordeur").entities;
const BINNEN = LAMPS.filter((l) => !["achter_l", "achter_r", "voordeur"].includes(l.id)).flatMap((l) => l.entities);
export const ROOD_VAN = "21:30", ROOD_TOT = "23:30";

const lijst = (ids, n) => ids.map((e) => `${" ".repeat(n)}- ${e}`).join("\n");

// n(entity) = echte naam in HA. Elke regel: welke entities nodig zijn, welk tekstveld, en de tekst.
export const YAML = {
  laden: {
    nodig: [K.soc, K.range, K.limit, K.charging, K.chargeState, DEVICES.presence, ...SPOTS],
    helper: { entity: HELPERS.autoMorgen, naam: "Auto morgen" },
    maak: (n) => `alias: Auto vergeten te laden
description: Spots en-suite 1 en 2 rood als de auto te weinig heeft voor morgen en niet laadt.
triggers:
  - trigger: time
    at: "${ROOD_VAN}:00"
  - trigger: state
    entity_id: ${n(DEVICES.presence)}
    to: home
conditions:
  - condition: time
    after: "${ROOD_VAN}:00"
    before: "${ROOD_TOT}:00"
  - condition: state
    entity_id: ${n(DEVICES.presence)}
    state: home
  - condition: template
    value_template: >-
      {% set m = states('${HELPERS.autoMorgen}').split(' ') %}
      {% set km = states('${n(K.range)}') | float(-1) %}
      {% set accu = states('${n(K.soc)}') | float(-1) %}
      {% set limiet = states('${n(K.limit)}') | float(80) %}
      {{ m | length == 2
         and m[0] == (now() + timedelta(days=1)).strftime('%Y-%m-%d')
         and 0 <= km < m[1] | float(0)
         and 0 <= accu < limiet - 2
         and not is_state('${n(K.charging)}', 'on')
         and not is_state('${n(K.chargeState)}', 'charging') }}
actions:
  - wait_template: >-
      {{ state_attr('automation.vaatwasser_klaar', 'current') | int(0) == 0
         and state_attr('automation.auto_vol_melding', 'current') | int(0) == 0 }}
    timeout: "00:02:00"
  - action: scene.create
    data:
      scene_id: spots_voor_rood
      snapshot_entities:
${lijst(SPOTS.map(n), 8)}
  - action: light.turn_on
    target:
      entity_id:
${lijst(SPOTS.map(n), 8)}
    data:
      rgb_color: [255, 0, 0]
      brightness_pct: 60
  - delay: "00:00:05"
  - wait_template: >-
      {{ is_state('${n(K.charging)}', 'on')
         or is_state('${n(K.chargeState)}', 'charging')
         or is_state('${n(SPOTS[0])}', 'off')
         or now().strftime('%H:%M') >= '${ROOD_TOT}' }}
    timeout: "02:05:00"
    continue_on_timeout: true
  - condition: state
    entity_id: ${n(SPOTS[0])}
    state: "on"
  - action: scene.turn_on
    target:
      entity_id: scene.spots_voor_rood
mode: single
max_exceeded: silent
`,
  },
  vol: {
    nodig: [K.soc, K.limit, K.chargeState, ...SPOTS],
    maak: (n) => `alias: Auto vol melding
description: Spots en-suite 1 en 2 tien seconden groen als de auto klaar is met laden.
triggers:
  - trigger: state
    entity_id: ${n(K.chargeState)}
    from: charging
conditions:
  - condition: time
    after: "07:00:00"
    before: "23:30:00"
  - condition: numeric_state
    entity_id: zone.home
    above: 0
actions:
  - delay: "00:00:05"
  - condition: template
    value_template: >-
      {{ states('${n(K.soc)}') | float(0) >= states('${n(K.limit)}') | float(80) - 1 }}
  - action: scene.create
    data:
      scene_id: spots_voor_groen
      snapshot_entities:
${lijst(SPOTS.map(n), 8)}
  - action: light.turn_on
    target:
      entity_id:
${lijst(SPOTS.map(n), 8)}
    data:
      rgb_color: [0, 255, 0]
      brightness_pct: 60
  - delay: "00:00:10"
  - action: scene.turn_on
    target:
      entity_id: scene.spots_voor_groen
mode: single
max_exceeded: silent
`,
  },
  klaar: {
    nodig: [DEVICES.vaat.state, ...SPOTS],
    maak: (n) => `alias: Vaatwasser klaar
description: Spots en-suite 1 en 2 een minuut blauw als de vaatwasser klaar is.
triggers:
  - trigger: state
    entity_id: ${n(DEVICES.vaat.state)}
    from: run
    to: finished
conditions:
  - condition: time
    after: "07:00:00"
    before: "23:30:00"
  - condition: numeric_state
    entity_id: zone.home
    above: 0
actions:
  - action: scene.create
    data:
      scene_id: spots_voor_blauw
      snapshot_entities:
${lijst(SPOTS.map(n), 8)}
  - action: light.turn_on
    target:
      entity_id:
${lijst(SPOTS.map(n), 8)}
    data:
      rgb_color: [0, 60, 255]
      brightness_pct: 60
  - delay: "00:01:00"
  - action: scene.turn_on
    target:
      entity_id: scene.spots_voor_blauw
mode: single
max_exceeded: silent
`,
  },
  weg: {
    nodig: [DEVICES.roomba.vacuum],
    helper: { entity: HELPERS.roombaDagen, naam: "Roomba dagen" },
    maak: (n) => `alias: Zuigen bij vertrek
description: Niemand thuis, dan zuigen. Hooguit ${DEVICES.roomba.maxPerWeek} dagen per week, vanaf maandag geteld.
triggers:
  - trigger: numeric_state
    entity_id: zone.home
    below: 1
    for: "00:10:00"
    id: weg
  - trigger: numeric_state
    entity_id: zone.home
    above: 0
    id: thuis
  - trigger: state
    entity_id: ${n(DEVICES.roomba.vacuum)}
    to: cleaning
    id: zuigt
variables:
  vandaag: "{{ now().strftime('%Y-%m-%d') }}"
  maandag: "{{ (now() - timedelta(days=now().weekday())).strftime('%Y-%m-%d') }}"
  dagen: "{{ states('${HELPERS.roombaDagen}').split(' ') | select('match', '^2[0-9]{3}-') | select('ge', maandag) | list }}"
actions:
  - choose:
      - conditions:
          - condition: trigger
            id: weg
          - condition: template
            value_template: "{{ vandaag not in dagen and dagen | length < ${DEVICES.roomba.maxPerWeek} }}"
          - condition: state
            entity_id: ${n(DEVICES.roomba.vacuum)}
            state: docked
        sequence:
          - action: vacuum.start
            target:
              entity_id: ${n(DEVICES.roomba.vacuum)}
      - conditions:
          - condition: trigger
            id: thuis
          - condition: state
            entity_id: ${n(DEVICES.roomba.vacuum)}
            state: cleaning
        sequence:
          - action: vacuum.return_to_base
            target:
              entity_id: ${n(DEVICES.roomba.vacuum)}
      - conditions:
          - condition: trigger
            id: zuigt
          - condition: template
            value_template: "{{ vandaag not in dagen }}"
        sequence:
          - action: input_text.set_value
            target:
              entity_id: ${HELPERS.roombaDagen}
            data:
              value: "{{ (dagen + [vandaag]) | join(' ') }}"
mode: queued
max: 5
`,
  },
  buiten: {
    nodig: [...BUITEN],
    maak: (n) => `alias: Buitenlampen aan zonsondergang
description: Voordeur aan bij zonsondergang, uit om 23:30.
triggers:
  - trigger: sun
    event: sunset
    id: aan
  - trigger: time
    at: "23:30:00"
    id: uit
actions:
  - action: "light.turn_{{ 'on' if trigger.id == 'aan' else 'off' }}"
    target:
      entity_id: ${n(BUITEN[0])}
mode: single
`,
  },
  uit: {
    nodig: [DEVICES.tv.player, ...BINNEN],
    maak: (n) => `alias: Alles uit bij vertrek
description: Niemand thuis, dan lampen binnen, tv en keukenstekker uit.
triggers:
  - trigger: numeric_state
    entity_id: zone.home
    below: 1
    for: "00:10:00"
actions:
  - action: light.turn_off
    target:
      entity_id:
${lijst(BINNEN.map(n), 8)}
  - condition: state
    entity_id: ${n(DEVICES.tv.player)}
    state: ["on", playing, paused, idle]
  - action: media_player.turn_off
    target:
      entity_id: ${n(DEVICES.tv.player)}
mode: single
`,
  },
};

// Wat er nog moet gebeuren om regel `id` aan te sluiten; null = daar is geen automatisering voor.
export function aansluiten(id, states) {
  const r = YAML[id];
  if (!r) return null;
  const mist = r.nodig.filter((e) => !states?.[e]);
  return {
    helper: r.helper ? { ...r.helper, ok: Boolean(states?.[r.helper.entity]) } : null,
    mist,
    yaml: mist.length ? null : r.maak((e) => states[e]?.echt || e),
  };
}
