// Recept uit losse tekst halen (onderschrift of schermafdruk). Vaste regels, geen AI-dienst nodig.
// Ingrediënt = { q: aantal of null, q2: bovengrens of null, u: eenheid, n: naam }.
export const TAGS = ["Voorgerecht", "Hoofdgerecht", "Nagerecht", "Vega", "Vis", "Vlees", "Kip", "Snel"];

const EENH = "kilogram|kilo|kg|gram|gr|g|milliliter|ml|cl|dl|liter|l|eetlepels?|el|theelepels?|tl|tbsp|tsp|tablespoons?|teaspoons?|cups?|teentjes?|tenen|teen|cloves?|blikjes?|blikken|blik|bosjes?|bos|zakjes?|zak|plakjes?|plakken|plak|stuks?|snufjes?|snuf|handjes?|handvol|pakjes?|pak|potjes?|pot|scheutjes?|scheut|takjes?|oz|lbs?";
const BREUK = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const AANTAL = "(\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s*[½¼¾⅓⅔]?|[½¼¾⅓⅔])";
const VOOR = new RegExp(`^(?:ca\\.?|circa|ongeveer|\\+/-|±)?\\s*${AANTAL}(?:\\s*(?:[-–]|tot|à)\\s*${AANTAL})?\\s*(?:(${EENH})(?![\\p{L}])\\.?)?\\s*(.+)$`, "iu");
const ACHTER = new RegExp(`^(\\p{L}.*?)[\\s:,(–-]+${AANTAL}\\s*(${EENH})(?![\\p{L}])\\.?\\)?$`, "iu");

function getal(s) {
  if (!s) return null;
  let t = 0;
  const rest = s.replace(/[½¼¾⅓⅔]/g, (c) => { t += BREUK[c]; return " "; }).trim();
  for (const p of rest.split(/\s+/).filter(Boolean)) {
    const [a, b] = p.split("/");
    t += b ? Number(a) / Number(b) : Number(p.replace(",", "."));
  }
  return Number.isFinite(t) && t > 0 ? t : null;
}

export function leesIngredient(s) {
  const r = String(s).trim();
  if (/\p{L}.*:$/u.test(r) && r.length < 60) return { q: null, q2: null, u: "", n: r.slice(0, -1).trim(), kop: true }; // "Voor de saus:"
  const v = r.match(VOOR);
  if (v && getal(v[1])) return { q: getal(v[1]), q2: getal(v[2]), u: (v[3] || "").toLowerCase(), n: v[4].trim() };
  const a = r.match(ACHTER);
  if (a && getal(a[2])) return { q: getal(a[2]), q2: null, u: a[3].toLowerCase(), n: a[1].trim() };
  return { q: null, q2: null, u: "", n: r };
}

function mooi(q) {
  const h = Math.floor(q + 0.02);
  const f = [[0.5, "½"], [0.25, "¼"], [0.75, "¾"], [1 / 3, "⅓"], [2 / 3, "⅔"]].find(([x]) => Math.abs(q - h - x) < 0.02);
  if (f) return `${h || ""}${f[1]}`;
  return String(Math.round(q * 100) / 100).replace(".", ",");
}
// Omgerekend naar meer of minder personen: afronden op wat je kunt afmeten.
const rond = (q) => (q >= 100 ? Math.round(q / 5) * 5 : q >= 20 ? Math.round(q) : Math.max(0.25, Math.round(q * 4) / 4));
export function toonIngredient(i, k = 1) {
  if (i.q == null) return i.n;
  const maat = (q) => mooi(k === 1 ? q : rond(q * k));
  const enkel = (i.q2 || i.q) * k <= 1;
  const u = enkel ? i.u.replace(/(je|cup|stuk|lepel|clove|spoon)s$/, "$1") : i.u;
  return [i.q2 ? `${maat(i.q)}-${maat(i.q2)}` : maat(i.q), u, i.n].filter(Boolean).join(" ");
}

const KOP_ING = /^(ingredi[eë]nten|ingredients|dit heb je nodig|wat heb je nodig|je hebt nodig|benodigdheden|boodschappen|you need|what you need)/i;
const KOP_STAP = /^(bereiding|bereiden|bereidingswijze|zo maak je|aan de slag|instructies|instructions|method|directions|preparation|steps|werkwijze|stappen)\b/i;
// Op een receptenpagina komt na het recept nog van alles mee. Dat hoort er niet bij.
const KOP_EIND = /^(voedingswaarden?|voedingsinformatie|keukenspullen|keukengerei|reviews?|beoordelingen|lees ook|ook lekker|meer recepten|andere recepten|gerelateerde?|vergelijkbare|nutrition|related)\b/i;
const LOS_AANTAL = new RegExp(`^${AANTAL}(?:\\s*[-–]\\s*${AANTAL})?\\s*(?:${EENH})?\\.?$`, "iu");
// Regels van Instagram zelf die op een schermafdruk meekomen.
const RUIS = /^(\d{1,2}[:.]\d{2}|volgen|volgend|follow(ing)?|berichten|reels?|posts|meer|more|minder|less|reageren|beantwoorden|antwoorden|reply|vertaling (bekijken|weergeven)|see translation|bewerkt|edited|origineel geluid.*|original audio.*|voeg een reactie toe.*|add a comment.*|(vind ik leuk|liked by|geliket door).*|[\d.,]+\s*(k|m|mln|d\.?)?\s*(likes?|vind-ik-leuks|reacties|comments|views|weergaven)?|(\d+\s*(uur|u|min|dagen|d|w|weken)\s*(geleden)?))$/i;
// Randen van het scherm op een schermafdruk: klok, batterij, netwerk en de knop terug naar de vorige app
// ("◀ WhatsApp", door tekstherkenning vaak gelezen als "4 WhatsApp").
const KLOK = /^\d{1,2}[:.]\d{2}(?![\d/])[^\p{L}]*((5G|4G|LTE|wifi)[^\p{L}]*)?$/iu;
const APPS = "whatsapp|instagram|safari|chrome|berichten|messages|mail|gmail|facebook|messenger|foto's|photos|notities|notes|telegram|signal|tiktok|pinterest|youtube|albert heijn|app store|opdrachten|shortcuts|google|outlook|teams|linkedin|snapchat|threads|thuis|zoek|search";
const TERUG_APP = new RegExp(`^(?:\\d{1,2}[:.]\\d{2}\\s*)?[^\\p{L}]{0,4}(?:${APPS})$`, "iu");
const NETWERK = /^(5G|4G|LTE|KPN|Vodafone|Odido|T-Mobile|Simyo|Ben|Lebara|Youfone)\+?[\s\d%]*$/;
const ACCOUNT = /^@?(?:_[a-z0-9._]+|[a-z][a-z0-9]*[._][a-z0-9._]*[a-z0-9_])$/;
const KNOP = /^(gevolgd|vind ik leuk|leuk|opslaan|opgeslagen|delen|deel|verzenden|stuur( een)? bericht|gesponsord|advertentie|suggesties voor jou|voor jou( .)?|vrienden|voor jou .? ?vrienden|gevolgd door .*|gif|.{0,8}door auteur|(alle|bekijk alle) ?[\d.,]* ?reacties( bekijken)?|bekijk vertaling|bekijk profiel|vastgemaakt|auteur|sponsored|share|save|send|for you|view (all )?[\d.,]* ?comments|\S+ en ([\d.,]+ )?anderen|geluid (aan|uit)|\d+ (seconden|minuten|uur|dagen?|weken|week) geleden)$/i;
const VOLG = /^@?[a-z0-9._]+\s*[•·.\-–]?\s*(volgen|gevolgd|volgend|follow|following)$/i;

// Het invoerveld onder de reacties: hier houdt een schermafdruk op.
const INVOER = /^(voeg een (opmerking|reactie) t|add a comment)/i;
// Na de hashtags of de datum van de post komen alleen nog reacties van anderen.
const EINDE_POST = /^(#[\p{L}\d_]+[\s.…]*)+$|^\d{1,2} (januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)( \d{4})?$/iu;
// Tekstherkenning maakt van de pictogrammen bovenin soms losse vreemde tekens ("三の").
const VREEMD = /^(?!.*[\p{Script=Latin}\d#½¼¾⅓⅔]).*\p{L}/u;
const RECLAME = /^(volg |follow |bewaar (dit|deze|voor)|save (this|for)|tag |link in|sla (dit|deze)|deel (dit|deze)|reageer|comment )/i;
const TIJD = /^\d+(\s*[-–]\s*\d+)?\s*(min(uten|uut)?|uur|uren|hours?|mins?|graden|°|personen|persoon|pers\b|porties|servings|kcal|calorie)/i;

const schoon = (r) => r.replace(/#[\p{L}\d_]+/gu, "").replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|\u{20E3}/gu, "").replace(/^[\s•▪◦●○*·‣\-–—□☐✓✔]+/u, "").trim();

const VIS = /zalm|garna|tonijn|kabeljauw|\bvis(?!ite)|ansjovis|salmon|shrimp|prawn|\btuna|mossel|forel|makreel|haring|koolvis|pangasius|tilapia|scampi|gamba|inktvis|calamari|\bkrab/;
const KIP = /\bkip(?!ferl)|kipfilet|chicken/;
const VLEES = /gehakt|\bspek|\brund|biefstuk|\bbief|\bvarken|\bham\b|hamblok|\bbeef|\bpork|bacon|chorizo|worst(?!el)|salami|pancetta|prosciutto|\blams|\bkalf|kalkoen|\beend(en)?(borst|bout)|shoarma|carpaccio|slavink|\bvlees(?!toma)|entrecote|procureur/;

// Tags die er vanzelf bij komen. `ing` = naam en ingrediënten, `rond` = de tekst eromheen. Remco kan ze nog wijzigen.
function raadTags(ing, rond = "", aantal = 0) {
  const i = ing.toLowerCase(), t = `${i}\n${rond.toLowerCase()}`, uit = [];
  const vega = /\bvega\b|\bvegan|veganis|veggie|vegetari/.test(t);
  if (!vega) {
    if (VIS.test(i)) uit.push("Vis");
    if (KIP.test(i)) uit.push("Kip");
    if (VLEES.test(i)) uit.push("Vlees");
  }
  // Zonder vlees, kip of vis tussen de ingrediënten is het vega (pas bij een echte lijst, niet bij twee regels).
  if (vega || (aantal >= 3 && !uit.length && !/gelatine|visbouillon/.test(i))) uit.push("Vega");
  if (/toetje|dessert|nagerecht|taart(?!vorm)|\bcake|tiramisu|brownie|cheesecake|\bkoekjes|mousse/.test(t) && !/hartige taart/.test(t)) uit.push("Nagerecht");
  else if (/voorgerecht|starter\b|borrelhap/.test(t)) uit.push("Voorgerecht");
  else if (/hoofdgerecht|avondeten|\bdinner|main course/.test(t) || (aantal >= 3 && /pasta|spaghetti|tagliatelle|penne|macaroni|lasagne|noedels|\brijst|risotto|aardappel|krieltjes|couscous|curry|wraps?\b|pizza/.test(i))) uit.push("Hoofdgerecht");
  if (/(klaar in|ready in|binnen|slechts|bereidingstijd:?|total time:?)\s*(5|10|15|20)\s*min|\b(5|10|15|20)\s*min(uten|\.)?\s*(bereiden|bereidingstijd)/.test(t)) uit.push("Snel");
  return uit;
}

// Dezelfde regel, ook als de tekstherkenning een letter anders las. Getallen moeten precies gelijk zijn.
const kern = (r) => r.toLowerCase().replace(/[^\p{L}\d½¼¾⅓⅔]+/gu, "");
function zelfdeRegel(a, b) {
  if (a === b) return a !== "";
  const max = Math.floor(Math.min(a.length, b.length) / 10);
  if (!max || Math.abs(a.length - b.length) > max || a.replace(/\p{L}/gu, "") !== b.replace(/\p{L}/gu, "")) return false;
  let rij = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nu = [i];
    for (let j = 1; j <= b.length; j++) nu[j] = Math.min(nu[j - 1] + 1, rij[j] + 1, rij[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    rij = nu;
  }
  return rij[b.length] <= max;
}
// Schermafdrukken van een lange tekst overlappen: het eind van de ene is het begin van de volgende.
// Alleen zo'n aansluitend stuk gaat eruit; "1 ui" die verderop terugkomt (bij de saus) blijft staan.
export function zonderOverlap(regels) {
  const uit = [], k = [];
  for (let i = 0; i < regels.length;) {
    let weg = 0;
    for (let j = Math.max(0, uit.length - 60); j < uit.length && !weg; j++) {
      let n = 0;
      while (j + n < uit.length && i + n < regels.length && zelfdeRegel(k[j + n], kern(regels[i + n]))) n++;
      // Tussen de twee stukken mag hooguit wat rand van het scherm staan (naam van het account, een afgekapte regel).
      if (uit.length - (j + n) <= 2 && (n >= 2 || (n === 1 && kern(regels[i]).length >= 15))) weg = n;
    }
    if (weg) { i += weg; continue; }
    uit.push(regels[i]);
    k.push(kern(regels[i]));
    i++;
  }
  return uit;
}

// Waar gaat `scherm` verder op wat er al staat? Geeft het begin en einde van het gedeelde stuk.
function aansluiting(uit, scherm) {
  const k = uit.map((r) => kern(schoon(r))), s = scherm.map((r) => kern(schoon(r)));
  let best = null;
  for (let i = 0; i < Math.min(s.length, 8); i++) {
    for (let j = Math.max(0, k.length - 80); j < k.length; j++) {
      let n = 0, tekens = 0;
      while (j + n < k.length && i + n < s.length && zelfdeRegel(k[j + n], s[i + n])) tekens += s[i + n++].length;
      const over = k.length - (j + n); // wat er onderaan nog stond, hooguit een half afgekapte regel of twee
      const alles = i + n === s.length; // dezelfde schermafdruk nog eens
      if ((n >= 2 ? alles || over <= 3 : n === 1 && tekens >= 13 && over <= 2) && tekens > (best?.tekens || 0)) best = { i, n, tot: alles ? k.length : j + n, tekens };
    }
  }
  return best;
}

// Tekst zonder de randen van het scherm, reacties en dubbele stukken van overlappende schermafdrukken.
// Een regel als "4 uien" blijft staan: alleen bekende schermregels gaan weg.
export function zonderScherm(tekst, inRecept = false) {
  const schermen = [[]];
  let naKlok = 0;
  for (const r of String(tekst || "").split(/\r?\n/)) {
    const t = r.trim();
    if (KLOK.test(t) || TERUG_APP.test(t) || INVOER.test(t)) { schermen.push([]); naKlok = 3; continue; }
    // Vlak na de klok staat de batterij als kaal getal.
    if (naKlok > 0 && t && naKlok-- && /^[^\p{L}]{1,5}$/u.test(t)) continue;
    if (t && (NETWERK.test(t) || ACCOUNT.test(t) || KNOP.test(t) || VOLG.test(t) || VREEMD.test(t))) continue;
    if (t) naKlok = 0;
    schermen.at(-1).push(r);
  }
  const vol = schermen.filter((x) => x.some((r) => r.trim()));
  const isKop = (r) => KOP_ING.test(schoon(r)) || KOP_STAP.test(schoon(r));
  let uit = [], bezig = inRecept, klaar = false;
  for (const s of vol) {
    let regels = vol.length > 1 ? s.filter((r) => r.trim()) : s;
    const laatsteKop = regels.findLastIndex(isKop);
    const eind = regels.findIndex((r, i) => i > laatsteKop && (bezig || laatsteKop >= 0) && EINDE_POST.test(r.trim()));
    const heeftKop = laatsteKop >= 0;
    if (eind >= 0) regels = regels.slice(0, eind);
    const a = uit.length ? aansluiting(uit, regels) : null;
    // Wat boven de aansluiting staat, is tekst uit de video. Na het eind van de post volgen alleen reacties.
    if (a) uit = [...uit.slice(0, a.tot), ...regels.slice(a.i + a.n)];
    else if (uit.length && regels.length >= 4) {
      // Stond bijna alles er al, dan is dit dezelfde schermafdruk nog eens (met een leesfoutje).
      const k = uit.map((r) => kern(schoon(r)));
      const nieuw = regels.filter((r) => { const x = kern(schoon(r)); return x && !k.some((y) => zelfdeRegel(x, y)); });
      if (nieuw.length > regels.length * 0.3 && (!klaar || heeftKop)) uit.push(...regels);
    } else if (!klaar || heeftKop) uit.push(...regels);
    bezig ||= heeftKop;
    klaar ||= eind >= 0;
  }
  // De eerste schermafdruk toont vaak alleen het begin van de titel ("Zalmpasta met …"). Staat die verderop
  // helemaal, dan begint het recept daar.
  if (vol.length > 1) {
    const k = uit.map((r) => kern(schoon(r)));
    for (let i = 0; i < Math.min(k.length, 12); i++) {
      const j = k.findIndex((x, m) => m > i && m < i + 25 && k[i].length >= 10 && x.startsWith(k[i]));
      if (j > 0 && !uit.slice(0, j).some(isKop)) { uit = uit.slice(j); break; }
    }
  }
  return uit.join("\n").trim();
}

// Een al bewaard recept opschonen: schermregels, reacties en dubbele stukken eruit. Geeft null als er niets te doen is.
export function schoonOp(r) {
  const stap = zonderScherm(r.stap.join("\n"), true).split("\n").map((x) => x.trim()).filter((x) => x && !RUIS.test(x));
  const ing = [];
  const naam = (i) => (i ? toonIngredient(i) + (i.kop ? ":" : "") : "");
  const over = zonderOverlap(r.ing.map(naam));
  for (const t of over) {
    const vorige = ing.at(-1);
    if (vorige && /(^|\s)peper$/i.test(vorige.n) && /^zout$/i.test(t)) ing[ing.length - 1] = { ...vorige, n: `${vorige.n} en zout` };
    else if (vorige && /^(hoeveelheid )?naar (wens|smaak)$/i.test(t)) ing[ing.length - 1] = { ...vorige, n: `${vorige.n}, ${t}` };
    else if (!TERUG_APP.test(t) && !INVOER.test(t) && !KNOP.test(t) && !VREEMD.test(t)) ing.push(r.ing.find((i) => naam(i) === t));
  }
  const dubbel = zonderOverlap(ing.map(naam));
  const uit = dubbel.length === ing.length ? ing : dubbel.map((t) => ing.find((i) => naam(i) === t));
  return stap.length === r.stap.length && uit.length === r.ing.length ? null : { ing: uit, stap };
}

// "Peper en zout, naar wens" is één regel; "ui, knoflook en olie" zijn er drie.
function splits(r) {
  if (/^(snuf|scheut|handje|beetje|wat )/i.test(r) || /naar (wens|smaak)/i.test(r)) return [r];
  return r.replace(/peper en zout|zout en peper/gi, (m) => m.replace(/ /g, "\u00A0")).split(/,|\sen\s/).map((x) => x.replace(/\u00A0/g, " ").trim()).filter(Boolean);
}
const titel = (r) => {
  const t = r.split(/\s[|｜]\s/)[0].replace(/[!.:\s]+$/, "").slice(0, 80);
  return t.length > 8 && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t;
};

export function leesRecept(tekst) {
  const ruw = zonderScherm(tekst).split(/\r?\n/).map(schoon).filter(Boolean);
  // Kopieer je van een website, dan staat "300 g" vaak op een eigen regel boven "spaghetti".
  // Een kaal getal telt alleen onder het kopje Ingrediënten: op Instagram is dat het aantal likes.
  const kop = ruw.findIndex((r) => KOP_ING.test(r));
  for (let i = 0; i < ruw.length - 1; i++) {
    if (LOS_AANTAL.test(ruw[i]) && (/\p{L}/u.test(ruw[i]) || (kop >= 0 && i > kop)) && /^\p{L}/u.test(ruw[i + 1]) && !KOP_ING.test(ruw[i + 1]) && !KOP_STAP.test(ruw[i + 1])) ruw.splice(i, 2, `${ruw[i]} ${ruw[i + 1]}`);
  }
  let regels = ruw.filter((r) => !RUIS.test(r));
  // Schermafdruk begint vaak met de accountnaam: één woord zonder spaties.
  // Die naam staat dan ook boven elke volgende schermafdruk.
  const account = [];
  while (regels.length > 3 && /^@?[a-z0-9._]+$/.test(regels[0])) account.push(regels.shift());
  regels = zonderOverlap(regels.filter((r) => !account.includes(r)));
  let deel = "", naam = "", pers = 0;
  const ing = [], stap = [], rest = [];
  let genummerd = false;
  for (let nr = 0; nr < regels.length; nr++) {
    const r = regels[nr];
    const p = r.match(/(\d+)(?:\s*[-–]\s*\d+)?\s*(?:pers|porties|servings|people|glazen|glaasjes)/i) || r.match(/(?:serves|voor)\s*:?\s*(\d+)\s*(?:$|pers)/i);
    if (p && !pers) pers = Number(p[1]);
    if (KOP_ING.test(r)) {
      deel = "i";
      const achter = r.split(/:/).slice(1).join(":").trim(); // "Ingrediënten: ui, knoflook, 200 g rijst"
      if (achter && !/pers/i.test(achter)) achter.split(/,(?!\d)/).map((x) => x.trim()).filter(Boolean).forEach((x) => ing.push(leesIngredient(x)));
      continue;
    }
    if (KOP_STAP.test(r) && r.length < 40) { deel = "s"; continue; }
    if ((ing.length || stap.length) && KOP_EIND.test(r) && r.length < 40) { deel = "x"; continue; }
    if (deel === "x" || RECLAME.test(r)) continue;
    const i = leesIngredient(r);
    const isIng = i.q != null && !TIJD.test(r) && r.length < 90 && !/^\d+[.)]\s/.test(r);
    if (!naam && !isIng && !/^\d+[.)]\s/.test(r)) {
      // Een lange titel loopt door: na een koppelteken, of met een kleine letter.
      let t = r;
      while (nr + 1 < regels.length && !KOP_ING.test(regels[nr + 1]) && (/\p{L}-$/u.test(t) || (/\s[|｜]\s/.test(t) && /^\p{Ll}/u.test(regels[nr + 1]) && regels[nr + 1].length < 40))) t += (t.endsWith("-") ? "" : " ") + regels[++nr];
      naam = titel(t);
      continue;
    }
    if (p && r.length < 30) continue;
    if (deel === "s" || /^\d+[.)]\s/.test(r) || /^stap \d/i.test(r)) {
      deel = "s";
      const kaal = r.replace(/^(\d+[.)]|stap \d+[:.)]?)\s*/i, "");
      // Een schermafdruk breekt zinnen af: gaat de regel met een kleine letter verder, dan hoort hij bij de vorige.
      // In een genummerde lijst geldt dat voor elke regel zonder nummer.
      if (kaal !== r) genummerd = true;
      if (kaal === r && stap.length && (genummerd || /^\p{Ll}/u.test(r)) && !/[.!?]$/.test(stap.at(-1))) stap[stap.length - 1] += ` ${r}`;
      else if (kaal) stap.push(kaal);
    } else if (isIng) ing.push(i);
    // Een kopje binnen de ingrediënten ("Pistache-rucolapesto:", "Voor de saus") houdt de groepen uit elkaar.
    else if (deel === "i" && r.length < 50 && !/^(tip|let op|nb|ps)\b/i.test(r) && (i.kop || /^voor (de|het) /i.test(r))) ing.push({ ...i, n: r.replace(/:$/, "").trim(), kop: true });
    else if (deel === "i" && r.length < 70 && !/[.:!?]$/.test(r)) splits(r).forEach((x) => ing.push(leesIngredient(x)));
    else if (!TIJD.test(r) && r.length > 12) rest.push(r); // niet stil weggooien: de app laat ze zien
  }
  return { naam, pers: Math.min(50, pers) || 2, ing, stap, rest, tags: raadTags([naam, ...ing.map((i) => i.n)].join("\n") + (ing.length ? "" : `\n${tekst || ""}`), regels.filter((r) => !stap.includes(r)).join("\n"), ing.length), notitie: "", link: "" };
}

// Verschil tussen twee lezingen van de tekst toepassen op het recept zoals Remco het nu heeft.
// Wat hij zelf toevoegde, wijzigde of weghaalde blijft zo; alleen wat in de tekst veranderde, verandert mee.
function pasToe(mijn, oud, nieuw, sleutel) {
  const nummer = (l) => { const n = {}; return l.map((x) => { const k = sleutel(x); n[k] = (n[k] || 0) + 1; return `${k}#${n[k]}`; }); };
  const kOud = nummer(oud), kNieuw = nummer(nieuw), kMijn = nummer(mijn);
  const uit = mijn.map((x, i) => [kMijn[i], x]).filter(([k]) => !kOud.includes(k) || kNieuw.includes(k));
  nieuw.forEach((x, i) => {
    if (kOud.includes(kNieuw[i]) || uit.some(([k]) => k === kNieuw[i])) return;
    // Naast de dichtstbijzijnde regel die er nog staat: eerst erboven, anders eronder.
    const zoek = (l) => { for (const k of l) { const p = uit.findIndex(([x]) => x === k); if (p >= 0) return p; } return -1; };
    const boven = zoek(kNieuw.slice(0, i).reverse()), onder = zoek(kNieuw.slice(i + 1));
    const plek = boven >= 0 ? boven + 1 : onder >= 0 ? onder : uit.length;
    uit.splice(plek, 0, [kNieuw[i], x]);
  });
  return uit.map(([, x]) => x);
}
export function herlees(mijn, tekstOud, tekstNieuw) {
  const a = leesRecept(tekstOud), b = leesRecept(tekstNieuw), zelf = (x) => x;
  return {
    ...mijn,
    naam: !mijn.naam || mijn.naam === a.naam ? b.naam : mijn.naam,
    pers: mijn.pers === a.pers ? b.pers : mijn.pers,
    ing: pasToe(mijn.ing, a.ing, b.ing, (i) => JSON.stringify([i.q, i.q2 ?? null, i.u, i.n, Boolean(i.kop)])),
    stap: pasToe(mijn.stap, a.stap, b.stap, zelf),
    rest: pasToe(mijn.rest || [], a.rest, b.rest, zelf),
    tags: pasToe(mijn.tags, a.tags, b.tags, zelf),
  };
}

export const LINK = /https?:\/\/[^\s<>"']+/i;
export const isInsta = (link) => /^https?:\/\/([^/]*\.)?instagram\.com\//i.test(link);

// Wat de server uit een receptpagina haalde ({ naam, pers, ing: [tekst], stap, soort }) naar een recept voor het formulier.
export function vanPagina(p, link) {
  return { naam: p.naam, pers: Math.min(50, p.pers) || 2, ing: p.ing.map(leesIngredient), stap: p.stap, rest: [], tags: raadTags([p.naam, ...p.ing].join("\n"), `${p.soort}\n${p.min ? `klaar in ${Math.max(5, Math.ceil(p.min / 5) * 5)} min` : ""}`, p.ing.length), notitie: "", link, fotoAdres: p.foto || "" };
}
