// Slimme regels als kant-en-klare automatisering voor Home Assistant. De app vult de echte
// entity-namen in (die staan niet in deze openbare code). De alias bepaalt de entity-naam in HA
// (automation.<alias>) en moet dus passen bij RULES in api/_lib/thuis-config.js.
import { DEVICES, HELPERS, LAMPS } from "../../api/_lib/thuis-config.js";

const K = DEVICES.skoda;
const SPOTS = LAMPS.find((l) => l.id === "spots_c").entities.slice(0, 2);
const INFUSE = LAMPS.find((l) => l.id === "infuse").entities[0]; // midden in de woonkamer, alleen bij rood
const BUITEN = LAMPS.find((l) => l.id === "voordeur").entities;
const BINNEN = LAMPS.filter((l) => !["achter_l", "achter_r", "voordeur"].includes(l.id)).flatMap((l) => l.entities);
export const ROOD_VAN = "21:30", ROOD_TOT = "23:30";
// Hoe lang de spots rood, groen of blauw blijven (wens Remco, 28 dec).
const DUUR = "00:00:55"; // plus de 7 s waarin het sein wordt gezet

const lijst = (ids, n) => ids.map((e) => `${" ".repeat(n)}- ${e}`).join("\n");

// Vandaag afgevinkt in de app? Die zet dan achter de km de datum van vandaag en de regels (api/_lib/automorgen.js).
const TEKST = `states('${HELPERS.autoMorgen}').split(' ')`;
const over = (id) => `(${TEKST}[2:3] == [now().strftime('%Y-%m-%d')] and '${id}' in ${TEKST}[3:])`;
const nietOver = (id) => `  - condition: template
    value_template: "{{ not ${over(id)} }}"`;

// Signaal op de lampen, gedeeld door rood, groen en blauw. Een lamp die uit staat vertelt HA zijn kleur
// niet, en de Hue-bridge onthoudt de laatste kleur, dus ook die van het signaal. Daarom: lampen eerst
// kort aan in hun eigen kleur, die onthouden, dan pas het signaal. Aan het eind krijgt elke lamp zijn eigen
// kleur terug, en gaat daarna uit als hij uit stond of met de hand is uitgezet.
// Koos iemand intussen zelf een kleur, dan blijft die staan. Dat zien we aan de tint, niet aan de exacte
// waarde: de bridge geeft de kleur later of net iets anders door dan gevraagd (28 dec: spots bleven rood).
// Terugzetten gaat twee keer en rechtstreeks: een lamp kan een opdracht missen, en een scène slaat een lamp
// over die volgens HA al goed staat. scene.spots_bezet voorkomt dat twee signalen elkaars kleur bewaren.
// Een lamp die niet bereikbaar is doet niet mee; de rest gaat gewoon door.
const ANDERS = { laden: ["vaatwasser_klaar", "auto_vol_melding"], vol: ["auto_vergeten_te_laden", "vaatwasser_klaar"], klaar: ["auto_vergeten_te_laden", "auto_vol_melding"] };
// Tint (0-360) zoals een Hue-lamp hem teruggeeft, met speling. Rood smal: warm wit begint al bij 27.
const TINT = { laden: [10, 13], vol: [120, 60], klaar: [245, 35] };
const heeftSein = (id) => `is_state(l, 'on') and state_attr(l, 'hs_color')
             and state_attr(l, 'hs_color')[1] > 60 and (state_attr(l, 'hs_color')[0] - ${TINT[id][0]}) | abs <= ${TINT[id][1]}`;
const zet = (rgb, wie = "lampen") => `  - action: light.turn_on
    target:
      entity_id: "{{ ${wie} }}"
    data:
      rgb_color: [${rgb.join(", ")}]
      brightness_pct: 60`;
const herstel = `  - repeat:
      count: "{{ terug | length }}"
      sequence:
        - action: light.turn_on
          continue_on_error: true
          target:
            entity_id: "{{ terug[repeat.index - 1] }}"
          data: "{{ oud[lampen.index(terug[repeat.index - 1])] }}"`;
const signaal = (n, id, { rgb, voor = "", stop = "", lampen = SPOTS }) => `actions:
${voor}  - wait_template: >-
      {{ states.scene.spots_bezet is none
         or (${ANDERS[id].map((x) => `state_attr('automation.${x}', 'current') | int(0)`).join("\n             + ")}) == 0 }}
    timeout: "00:05:00"
  - condition: template
    value_template: >-
      {{ trigger is not defined or trigger.platform is none
         or ('07:00' <= now().strftime('%H:%M') < '23:30'
             and not ${over(id)}) }}
  - action: scene.create
    data:
      scene_id: spots_bezet
      snapshot_entities:
        - ${n(SPOTS[0])}
  - variables:
      lampen: "{{ [${lampen.map((e) => `'${n(e)}'`).join(", ")}] | select('is_state', ['on', 'off']) | list }}"
      was_uit: "{{ lampen | select('is_state', 'off') | list }}"
  - action: light.turn_on
    target:
      entity_id: "{{ lampen }}"
  - wait_template: "{{ lampen | select('is_state', 'off') | list | length == 0 }}"
    timeout: "00:00:05"
  - delay: "00:00:02"
  - variables:
      oud: >-
        {% set ns = namespace(r=[]) %}
        {% for l in lampen %}
          {% set d = {'brightness': state_attr(l, 'brightness') | int(150)} %}
          {% if state_attr(l, 'color_mode') == 'color_temp' and state_attr(l, 'color_temp_kelvin') %}
            {% set d = dict(d, color_temp_kelvin=state_attr(l, 'color_temp_kelvin') | int) %}
          {% elif state_attr(l, 'xy_color') %}
            {% set d = dict(d, xy_color=state_attr(l, 'xy_color') | list) %}
          {% endif %}
          {% set ns.r = ns.r + [d] %}
        {% endfor %}
        {{ ns.r }}
${zet(rgb)}
  - delay: "00:00:04"
${zet(rgb, "lampen | select('is_state', 'on') | list")}
  - delay: "00:00:03"
  - variables:
      mee: >-
        {% set ns = namespace(r=[]) %}
        {% for l in lampen if ${heeftSein(id)} %}
          {% set ns.r = ns.r + [l] %}
        {% endfor %}
        {{ ns.r }}
  - wait_template: >-
      {% set ns = namespace(n=0) %}
      {% for l in mee if ${heeftSein(id)} %}
        {% set ns.n = ns.n + 1 %}
      {% endfor %}
      {{ ns.n < mee | length
         or ${over(id)}${stop} }}
    timeout: "${DUUR}"
  - delay: "00:00:02"
  - variables:
      terug: >-
        {% set ns = namespace(r=[]) %}
        {% for l in lampen if l not in mee or not is_state(l, 'on') or (${heeftSein(id)}) %}
          {% set ns.r = ns.r + [l] %}
        {% endfor %}
        {{ ns.r }}
      uit: "{{ terug | select('in', was_uit + (lampen | select('is_state', 'off') | list)) | list }}"
${herstel}
  - delay: "00:00:03"
${herstel}
  - delay: "00:00:02"
  - if:
      - condition: template
        value_template: "{{ uit | length > 0 }}"
    then:
      - action: light.turn_off
        target:
          entity_id: "{{ uit }}"
  - delay: "00:00:03"
  - action: scene.delete
    target:
      entity_id: scene.spots_bezet`;

// n(entity) = echte naam in HA. Elke regel: welke entities nodig zijn, welk tekstveld, en de tekst.
export const YAML = {
  laden: {
    nodig: [K.soc, K.range, K.limit, K.charging, K.chargeState, DEVICES.presence, ...SPOTS],
    helper: { entity: HELPERS.autoMorgen, naam: "Auto morgen" },
    maak: (n) => `alias: Auto vergeten te laden
description: Spots en-suite 1 en 2 en de lamp midden in de woonkamer een minuut rood als de auto te weinig heeft voor morgen en niet laadt.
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
      {{ m | length >= 2
         and m[0] == (now() + timedelta(days=1)).strftime('%Y-%m-%d')
         and 0 <= km < m[1] | float(0)
         and 0 <= accu < limiet - 2
         and not is_state('${n(K.charging)}', 'on')
         and not is_state('${n(K.chargeState)}', 'charging') }}
${nietOver("laden")}
${signaal(n, "laden", { rgb: [255, 0, 0], lampen: [...SPOTS, INFUSE], stop: `
         or is_state('${n(K.charging)}', 'on')
         or is_state('${n(K.chargeState)}', 'charging')` })}
mode: single
max_exceeded: silent
`,
  },
  vol: {
    nodig: [K.soc, K.limit, K.chargeState, ...SPOTS],
    maak: (n) => `alias: Auto vol melding
description: Spots en-suite 1 en 2 een minuut groen als de auto klaar is met laden.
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
${nietOver("vol")}
${signaal(n, "vol", { rgb: [0, 255, 0], voor: `  - delay: "00:00:05"
  - condition: template
    value_template: >-
      {{ trigger is not defined or trigger.platform is none
         or states('${n(K.soc)}') | float(0) >= states('${n(K.limit)}') | float(80) - 1 }}
` })}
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
${nietOver("klaar")}
${signaal(n, "klaar", { rgb: [0, 60, 255] })}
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
            value_template: "{{ not ${over("weg")} }}"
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
conditions:
  - condition: template
    value_template: "{{ trigger.id == 'uit' or not ${over("buiten")} }}"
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
conditions:
${nietOver("uit")}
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
