# Thuis-app (`/thuis/`)

Voor iPhone en iPad. Het eerdere zonnedashboard op `/` is op 22 december opgegaan in deze app; `/` stuurt door naar `/thuis/`.
De API's (`/api/enphase`, `/api/settings`, ...), de cron en de ntfy-melding zijn gebleven.

## Ontwerp: de horizon (21 dec)
- Tabs Dag, Licht, Auto, Inzicht, Huis; de schil staat in `src/thuis/horizon/`. Adressen: `#nu`, `#lampen`, `#laden`,
  `#inzicht`, `#huis`, `#instellingen` en `#wand`; `#acties/indelen-…` is Knoppen indelen en elk ander `#acties`-adres opent Huis. Het eerdere ontwerp met tegels is op 22 december verwijderd (zie git).
- Rechtsboven op elk scherm: het tandwiel (instellingen); op de iPad ook de wandstand. Op Dag staat daar ook verversen, met een bolletje: groen is live gemeten, rood is niet live, met de reden ernaast (`horizon/stand.js`: geen internet, Pi niet bereikbaar, Pi start op?, stroommeter oud of weg, zon ontbreekt, voorbeeld; bij het openen, tot de Pi antwoordt, "Pi zoeken, stand 21:10" met een open bolletje); tik daarop voor Bronnen en status. Verversen kan ook bij Instellingen > App. De wandstand (`#wand`) is Dag schermvullend: geen menu, een grotere klok en rechtsboven alleen Sluit; na 90 s zonder tik keert de app vanaf elk scherm daarheen terug.
- Inzicht > Zon, "Per dag" (27 dec, in plaats van de jaarringen): de lijn is het opgetelde verschil in kWh met het gekozen jaar (boven "gelijk" voor, eronder achter) en eindigt op hetzelfde verschil als de kop. De langste periode zonder opbrengst staat erbij met wat die scheelde. Daaronder de dagen van de aangetikte maand, beide jaren naast elkaar. Code: `horizon/Vergelijk.jsx`.
- Licht: de kwast "Kies" selecteert een lamp zonder te schakelen; daarna stel je hem eronder precies in. Het cijfer bij de tab is het aantal lampen dat aan is.
- Dag: boven de lijn wat het dak levert, eronder wat huis en auto vragen. Links van nu is gemeten zodra HA draait
  (`/api/thuis/dag`, 5-minutenstatistiek), rechts is verwachting. Even vasthouden (350 ms) en dan slepen kijkt terug of vooruit; een losse tik doet niets.
  De gele knop, 25 s niets doen of de app opnieuw openen brengt je terug naar nu.
- Inzicht, Zon: alle jaren tot en met vandaag naast elkaar, euro per maand, en een waarschuwing als gisteren veel te laag was
  (zelfde regel als de ntfy-melding, `api/_lib/anomaly.js`). De waarschuwing staat ook op Dag.
- `#nu/alles`: kerncijfers, stroomkaart met cirkels, ring van vandaag, weer, regen, afval, agenda en reistijd.
- Auto rekent met de Google-afstand van de bestemming op die dag (heen en terug) en de bereiklijn van "Bereik en temperatuur" (terugval: wat de auto meldt, anders 3,25 km per procent).
- Roomba: "Ik ga weg" slaat hem over na 3 dagen per week of als hij vandaag al zoog (`/api/thuis/roomba`, HA-historie).
  De regel in Home Assistant heeft dezelfde grens (zie Slimme regels).

## Op het beginscherm zetten (iPhone)
Safari > `https://<jouw-domein>/thuis/` > Deel > "Zet op beginscherm".

Randen: iOS legt zelf een waas achter de statusbalk en laat de app soms één statusbalk te kort starten. Beide kleurt het met de achtergrond van de pagina. Dag zet die op de kleur van de lucht (`--lucht`, `--schema`); vanaf het beginscherm is de pagina minstens zo hoog als het hele scherm, waarna iOS de app oprekt. De waas zelf is met `black-translucent` niet uit te zetten.

## Inloggen
Zet in Vercel (Production) `APP_PASSWORD` (lang, uniek) en deploy opnieuw. Vanaf dan:
- vraagt de app om het wachtwoord (iPhone bewaart het in de sleutelhanger, Face ID vult in);
- blijft een toestel 180 dagen ingelogd (HttpOnly-cookie, HMAC);
- zijn HA-toestand, bediening, rijtijd en zoeken alleen ingelogd bereikbaar;
- logt wachtwoord wijzigen iedereen uit. Max 10 foute pogingen per kwartier per IP.
Zonder `APP_PASSWORD` werkt de app open in demo-modus en staat bediening uit.
Ook tarieven, woonplaats, energie-, prijs- en weerdata (`/api/settings`, `/api/enphase`, `/api/forecast`, `/api/rain`, `/api/prices`) en de
testmelding (`/api/notify-test`) vragen de inlog. Zonder inlog geeft alleen `/api/thuis/zon` cijfers: zonopbrengst voor de iPhone-widget.
Leest iets anders mee (zoals een rest-sensor in Home Assistant), zet dan `APP_ACCESS_KEY` en stuur die mee als header `x-app-key`.

## Wat is echt, wat is voorbeeld
| Onderdeel | Bron | Nu |
|---|---|---|
| Zon nu, vandaag, historie, heatmap, jaar-tegen-jaar | Enphase (bestaande API) | echt |
| Stroomprijs per uur, goedkoopste uren | EPEX via EnergyZero | echt |
| Zonverwachting per dag en per uur | Open-Meteo, geijkt op eigen opbrengst | echt |
| Regen komende 2 uur | Buienradar (`/api/rain`) | echt |
| Temperatuur en weer | Open-Meteo per uur (`/api/forecast`: `c`, `code`), 7 dagen vooruit, rekenwerk in `src/thuis/weer.js`; tegel `#weer`; pas vanaf 1 mm een regendag | echt |
| Agenda, komende 14 dagen | Google Agenda, geheim iCal-adres (`/api/thuis/agenda`) | echt zodra `AGENDA_ICAL_URL` in Vercel staat |
| Tarieven, waarde in euro, vergoeding | `/api/settings` | echt |
| Slim laden (plan) | zonverwachting + EPEX + tarieven | echt plan, accu % voorbeeld |
| Huis/net-vermogen, lampen, Skoda, Roomba, TV, vaatwasser, reistijd, afval, regels | Home Assistant | voorbeeld tot HA gekoppeld is |
| Verbruik van het huis en de auto apart (Inzicht > Stroom) | HA-uurstatistieken (`/api/thuis/verbruik`) | echt met HA; auto geschat uit het vermogen tot de paal of laadsessies gemeten zijn |
| Gas per uur, dag, week en maand (Inzicht > Gas) | HA-uurstatistieken van de gasmeter achter de P1 + Open-Meteo | echt zodra HA een gasmeter doorgeeft; anders staat er dat hij ontbreekt |
| Verbanden (eigen verbruik, laden op zon, kosten) | HA-uurstatistieken + Open-Meteo | per kaart echt zodra er genoeg dagen zijn, tot dan voorbeeld |
| Vast vs dynamisch (Inzicht > Prijzen) | EPEX per uur + tarieven + verbruik per uur (HA-uurstatistieken HomeWizard) | prijzen/tarieven echt, verbruik voorbeeld tot HA |
| Thuisbatterij en alternatieven (Inzicht > Prijzen) | `api/_lib/batterij.js`: gemeten uren, anders zon per dag + geschat huis + laadbeurten; richtprijzen in `src/thuis/batterij.js` | schatting tot er 360 dagen gemeten zijn |

## Home Assistant koppelen
1. HA draait op de Pi, met Nabu Casa (of Tailscale Funnel) zodat HA van buitenaf bereikbaar is.
2. In HA: profiel > Beveiliging > Long-lived access token maken.
3. In Vercel (alleen Production): `HA_URL`, `HA_TOKEN` en `APP_PASSWORD` (als dat er nog niet staat).
4. Entity-namen controleren in `api/_lib/thuis-config.js`. Dat is het enige
   bestand met HA-namen; de server leest en schakelt alleen wat daar staat.

Zon en net mogen rechtstreeks aan de Envoy- en HomeWizard-sensor gekoppeld worden (Huis > Aansluiten); `packages/bronnen.yaml`
is daarvoor niet nodig. kW wordt omgerekend naar W, en de app rekent het huisverbruik zelf uit (zon + net - auto).
Gebruik voor `HA_TOKEN` een aparte HA-gebruiker zonder beheerdersrechten.

Verbinden loopt via `api/_lib/ha-net.js`: maximaal 25 s, bij lezen na 5 s een tweede poging ernaast, schakelen altijd precies
één keer. De melding in de app noemt de oorzaak (te traag, adres niet gevonden, geweigerd, certificaat, token).
Hapert het even, dan blijven de laatste echte cijfers 5 minuten staan.

`GET /api/thuis/state` geeft `{mode:"demo"}` zolang HA niet gekoppeld is.
`POST /api/thuis/service` schakelt alleen ingelogd, en alleen toegestane acties op
entiteiten uit de config. Alle Thuis-endpoints zitten in één functie
`api/thuis/[fn].js` (Vercel Hobby: max 12 functies).

## Skoda
Officiële HA-integratie "Škoda" (HA 2026.11+, API-sleutel uit de MyŠkoda-app
> Profiel > Smart Home). De HACS-integratie MySkoda werkt niet meer.
Kan: accu, bereik, km, laadstatus, slot/deuren/ramen, locatie lezen;
airco/voorverwarmen, laden start/stop, laadlimiet. Kan niet: slot bedienen,
laden inplannen, standkachel. Limiet ~20 opvragingen per uur.

## Slim laden
Vol (tot laadlimiet) vóór vertrek, zoveel mogelijk zon:
1. Per uur tot vertrek: zonverwachting (uur-instraling × eigen ijkfactor) min huisverbruik.
2. "Zon eerst": laden in uren met ≥ 2,5 kW overschot. De Alfen laadt 3-fase,
   minimaal 4,1 kW; het net vult aan.
3. Rest in de goedkoopste EPEX-uren vóór vertrek.
Het plan is een advies: niets start of stopt het laden vanzelf. Alleen "Nu vol" stuurt de auto echt (switch van de
Škoda-integratie), met een melding als de kabel los is of het starten mislukt.
Vertrek komt uit de werkweek (standaard), de agenda (start − reistijd − 5 min) of handmatig.

## Werkweek en rijtijd
- Rooster per weekdag (aan/uit, "op werk om", marges, vrij nemen, vakantie t/m) staat
  lokaal op het toestel (`localStorage` `thuis:werkweek`). Logica: `api/_lib/week.js`.
- Terugrekenen: vertrek = aankomst − rijtijd − marge; voorverwarmen en "laden klaar" daarvoor.
  De laadplanner plant laden klaar vóór het voorverwarmen.
- Bestemming per dag (of elke week op die weekdag): typ een bedrijfsnaam, kies een suggestie
  (`/api/thuis/places`, Google Places Autocomplete New). Gekozen plekken worden favorieten.
- Rijtijd: `/api/thuis/travel` (Google Routes API, `TRAFFIC_AWARE`, vertrektijd = die dag op dat tijdstip).
  Thuisadres staat alleen op de server (Redis `settings:route`, invullen op `/thuis/#instellingen`),
  een GET geeft het nooit terug. Cache per dag: 12 u (later), 3 u (komende 30 u), 15 min (laatste 2 u).
  Harde limiet 3.000 calls/maand per soort (gratis: 5.000 Routes Pro, 10.000 Autocomplete).

### Google-sleutel (eenmalig)
1. console.cloud.google.com → nieuw project "Thuis".
2. Facturering koppelen (verplicht, ook binnen de gratis aantallen).
3. API's inschakelen: **Routes API** en **Places API (New)**.
4. Inloggegevens → API-sleutel maken → Sleutel beperken: API-beperking op alleen die twee API's.
5. In Vercel (Production): `GOOGLE_MAPS_API_KEY`. Daarna opnieuw deployen.
6. Optioneel: budgetmelding van €1 in Facturering.
Geld: werkgever vergoedt elke kWh (laadtarief); zon kost wat hij anders had opgebracht
(tot 2027 het stroomtarief door salderen, daarna de terugleververgoeding), net het stroomtarief.
De paal volgt het plan pas als HA de Alfen via Modbus aanstuurt (fase 6).
Per % accu rekent het laadadvies met 0,878 kWh aan de meter (`CAR.kwhPerPct` in `src/thuis/derive.js`): de ADAC mat 87,8 kWh voor een volle lading van de 77 kWh in een Enyaq 85x, dus 14% meer dan er in de accu komt.

## Aansluiten (checklist per bron)

Huis > Aansluiten (`#huis/koppelen`) laat per bron zien wat al werkt: inloggen, Home Assistant,
Google, zon/prijzen, meldingen, en per groep (energie, lampen, Škoda, laadpaal, apparaten, regels)
elke entity die de app verwacht. De entity-namen in `api/_lib/thuis-config.js` zijn geraden. Vindt
HA een naam niet, kies dan in het scherm de juiste uit de voorgestelde HA-entities. De koppeling
staat in Redis (`thuis:entitymap`); de app blijft intern de vaste namen gebruiken en vertaalt bij
lezen (`/api/thuis/state`) en bedienen (`/api/thuis/service`). Koppelen kan alleen ingelogd.

## Google Agenda
Rechtstreeks via het geheime iCal-adres, alleen lezen, zonder Home Assistant of OAuth.
1. Google Agenda op de laptop > tandwiel > Instellingen > je agenda > Agenda integreren > "Geheim adres in iCal-indeling".
2. Vercel (Production): `AGENDA_ICAL_URL`. Meerdere agenda's: adressen met een spatie ertussen. Daarna opnieuw deployen.
- Het adres is een geheim en komt nooit in een antwoord of foutmelding. Gelekt: in Google op "Resetten" klikken.
- Zonder `APP_PASSWORD` geeft de route geen afspraken. Cache 2 minuten in Redis (`agenda:v1`).
- Herhalingen, uitzonderingen en tijdzones: `api/_lib/agenda.js` (bibliotheek `ical.js`). Afgewezen en geannuleerde afspraken vallen weg.
- Een afspraak vanaf 7 dagen vooruit krijgt een datum ("wo 20 jan 08:00"), daarvoor alleen de weekdag. Geldt voor Dag, Vandaag en de widget.
- Een lopende meerdaagse afspraak (vakantie) staat op Dag als "t/m 4 jan", onder de komende afspraak. Hij wijkt alleen als er vandaag en morgen al twee afspraken zijn (`opDag`).
- Dag toont de eerste twee (kleine of liggende iPhone: één), samen met de eerste taak in één vlak boven de horizon (`.hz-dagvak`); `#nu/agenda` toont twee weken. "Verberg" geldt per titel, op alle toestellen (Redis `agenda:verborgen`).

## Wekker (iPhone Opdrachten)

Auto > Wekker toont de wektijd = vertrek − 20/30/45/60 min (instelbaar). De werkweek staat daarvoor
ook op de server (`/api/thuis/week`, Redis `thuis:werkweek`, alleen ingelogd op te slaan).

- **Eén tik:** knop "Zet wekker" opent `shortcuts://run-shortcut?name=Thuis%20wekker&input=text&text=HH:MM`.
  Maak eenmalig een opdracht "Thuis wekker": Ontvang tekst als invoer, actie Maak wekker met Opdrachtinvoer.
- **Elke avond vanzelf:** Automatisering Tijdstip 21:00, Voer direct uit. Acties: Haal inhoud van URL op
  (wekker-link uit de app), Als inhoud is niet `geen`, Maak wekker. De acties moeten in de automatisering
  zelf staan, niet via "Voer opdracht uit", anders vraagt iOS om bevestiging.
- `/api/thuis/wake?t=<sleutel>` geeft platte tekst `HH:MM` of `geen` (`&format=json` voor details). De
  sleutel is afgeleid van APP_PASSWORD en verandert mee als je het wachtwoord wijzigt.

- Route bij instappen: `/api/thuis/wake?t=<sleutel>&format=route` geeft de Google Maps-link (start meteen
  navigatie) van 3 uur vóór tot 30 min na de aankomsttijd, anders `geen`. Bedoeld voor een
  CarPlay-automatisering; de stappen staan in Instellingen.
- Feestdagen (`holiday` in `api/_lib/week.js`) tellen als vrij; `week.work` bevat de datums met "Toch werken".
  Goede Vrijdag en Bevrijdingsdag staan er bewust niet in.

Op een thuiswerkdag gaat de wekker dezelfde speling vóór de begintijd van het werk (07:30 − 30 min = 07:00;
`homeWake` zet hem aan of uit bij Werkweek en wekker): wel een wekker, geen vertrek, geen routemelding en geen laaddeadline.

### Staat de wekker echt aan?

De app kan Klok niet zelf lezen. Een iPhone-automatisering stuurt de ingeschakelde wekkers naar
`POST /api/thuis/klok?t=<wekkersleutel>` met `{ "wekkers": "06:25 | Werk | nooit" }` (één per regel).
Het startscherm toont dan de echte wektijd met de controletijd (`api/_lib/klok.js`):

- "Staat aan" alleen als de laatste controle een wekker vond die op tijd is voor je werkdag.
- Is de controle ouder dan 26 uur, of na 21:15 nog van vóór 21:00, dan "Wekker niet zeker".
- Eenmalige wekkers tellen alleen tot ze zijn afgegaan. Een onbekende herhaling telt niet
  als zeker, behalve op precies de berekende tijd en gezien na 21:00: dat is de wekker die de app zelf zette.
- Elke controle vervangt de vorige. Een leeg veld of `{}` betekent geen wekker aan; een onleesbaar verzoek
  wist de oude lijst ook ("Wekkerlijst is onleesbaar").
- Komt de app weer in beeld, dan kijkt hij meteen en daarna nog 5 keer in een minuut, want de opdracht is
  na het sluiten van Klok vaak nog bezig (`src/thuis/terug.js`, ook voor de andere gegevens op Dag).
- Instellingen > Werkweek en wekker toont welke wekkers de iPhone het laatst doorgaf.
- Niet te zien: een wekker die je na de laatste controle uitzet, een overgeslagen herhaling, en
  waarschijnlijk de slaapwekker uit Gezondheid.

## Laadsessies en declaratie

Auto > Laadsessies (`#laden/sessies`): alle sessies met periodefilter (maand, vorige maand, jaar, alles,
eigen van/tot), totalen (kWh, laadtijd, vergoeding volgens het laadtarief dat op die dag gold) en
downloads als csv (puntkomma's, decimale komma's) en Excel, gemaakt in de browser zonder bibliotheek. Voorbeeldsessies zijn niet te downloaden.

Bronnen (`/api/thuis/sessions`): `demo` alleen zonder Home Assistant; `import` zodra je een CSV uit het E-Flux-portaal
inleest (kolommen worden herkend op naam: start/gestart, eind/gestopt, kWh/energie, bedrag, laadpas; dubbele
starttijden worden samengevoegd; Redis `thuis:sessions`); `ha` = afgeleid uit de metingen (`api/_lib/laadbeurten.js`), altijd "geschat".
- Afgeleid: aaneengesloten uren waarin `splits` de auto ziet laden zijn één beurt. Begin en eind komen uit de 5-minutencijfers en
  blijven in Redis (`thuis:laadtijden`), want HA bewaart die 10 dagen. Lukt dat niet, dan hele uren, met die opmerking erbij.
- "Meting onvolledig": het uur voor of na de beurt is niet gemeten, dus er kan een stuk missen.
- Ingelezen sessies gaan voor: afgeleide beurten tellen alleen vóór de eerste en na de laatste ingelezen sessie.

### Wat laden oplevert
Auto > "Wat laden oplevert" (per maand of jaar) en Laadsessies (per beurt en per periode), `src/thuis/screens/Opbrengst.jsx`:
- Vergoeding = kWh x laadtarief. **Over** = vergoeding min betaalde netstroom, met zon als gratis.
- **Netto** = over min wat die zon anders had opgebracht: tot 2027 het stroomtarief (salderen), daarna het teruglevertarief
  uit Instellingen, in beide gevallen min de terugleverkosten. Is dat vanaf 1-1-2027 niet ingevuld,
  dan is netto "onbekend"; het oude tarief telt nooit stil door.
- Zon of net, per uur (`sunSplit` in `api/_lib/dynamisch.js`): eerst het huis, dan de auto. Gemeten met de HomeWizard-uren
  uit Home Assistant (`api/_lib/meter.js`); ontbreekt een uur, dan geschat uit de Enphase-dagopbrengst en een gemiddeld huis.
- Voorbeeldsessies en echte sessies komen nooit samen: na de eerste import verdwijnt het voorbeeld.

## Tarieven
Instellingen > Tarieven, per ingangsdatum: stroom, terugleververgoeding, terugleverkosten (`kost`), laadvergoeding, gas en vaste kosten
(`vast`, `net`, `gasVast`, `gasNet` per maand, `korting` = vermindering energiebelasting per jaar). `api/_lib/zonprijs.js` rekent:
- Terugleverkosten gelden voor elke teruggeleverde kWh, ook tijdens salderen. Teruggeleverd is dus tot 2027 stroom min kosten waard, daarna vergoeding min kosten.
- Waarde van de opwek (Dag, Inzicht, widget): 30% direct zelf gebruikt tegen het stroomtarief (schatting), de rest teruggeleverd.
- Waarde per maand (Inzicht > Zon, `Maanden.jsx`): 2026 met salderen (doffer geel) naast 2027 zonder (fel geel). Maanden van 2027
  die nog niet voorbij zijn, krijgen de zon van dezelfde maand in 2026. Is de jaarafrekening 2026 ingevuld (`/api/thuis/jaarnota`,
  Redis `thuis:jaarnota`, alleen ingelogd), dan telt het echte eigen deel (1 − teruglevering ÷ zon) in plaats van 30%, en rekent
  "Zonder salderen" bij Prijzen met die kWh. Klaarzetten met een link: `#inzicht/zon/<base64url van {af, terug}>`.
- Tarieven klaarzetten met een link: `#instellingen/tarieven/<base64url van [{from, stroom, ...}]>` vult het scherm in. Opslaan kan alleen ingelogd.

## Vast of dynamisch (schaduwberekening)
`GET /api/thuis/dynamisch` geeft per maand (12 maanden t/m nu) sommen; de app rekent de bedragen
(`src/thuis/dynamisch.js`), zodat opslag (1/2/3 ct) en scenario in de app te kiezen zijn.
- Dynamisch = EPEX (EnergyZero, excl. btw) × 1,21 + opslag + energiebelasting (incl. btw: 2026 € 0,1108, 2027 € 0,1065).
- "Zoals 2026": saldering per jaar (overschot krijgt alleen terugleververgoeding; bij dynamisch geen belastingteruggave over het overschot).
- "Vanaf 2027": zelfde uren zonder saldering, vast met het tarief dat op 1-1-2027 geldt (Instellingen), teruglevering dynamisch = uurprijs.
- Einde salderen (`saldeerJaar`, bovenaan Prijzen): het kleinste van afname en teruglevering over 365 dagen, keer
  stroomtarief min terugleververgoeding vanaf 2027. Terugleverkosten betaal je met en zonder salderen en vallen dus weg.
  Gemeten uren tellen echt; de rest is geschat uit de Enphase-dagen, huis ± 25% en auto ± 50% (zonder echte laadsessies),
  daarom een bereik. Vanaf 360 gemeten dagen staat er één bedrag.
- Slim laden: net-deel van elke laadsessie in de goedkoopste uren binnen 14 uur na de start (11 kW).
- Vast telt de terugleverkosten mee over elke teruggeleverde kWh; bij dynamisch zijn die niet meegerekend.
- Alleen kosten per kWh; vaste kosten, netbeheer en heffingskorting tellen niet mee.
- Verbruik per uur: met `HA_URL`/`HA_TOKEN` via de HA-websocket (`recorder/statistics_during_period`, uur, `change`) van
  `METER.import`/`METER.export` in `api/_lib/thuis-config.js` (HomeWizard-tellers; naam aan te passen via de koppeltabel).
  Hele maanden komen in Redis (`meter:YYYY-MM`), EPEX ook (`epex:YYYY-MM`). Zonder HA: huisprofiel (~3.100 kWh/jr) + echte
  Enphase-dagopbrengst + laadsessies.

## Licht of donker
- `src/thuis/thema.js` + `ThemaKeuze.jsx`: schakelaar Automatisch (volgt het toestel) en, als die uit staat, Licht of Donker. Opslag per toestel in localStorage `thuis:theme` (`light`, `dark` of leeg = automatisch). In de app bij Instellingen > App; bij de widgets achter de ronde knop bovenin, in de lijst en bij Wisselen. Een widget los op het beginscherm heeft van iOS een eigen opslag en dus een eigen keuze.
- Dag en `Stroom.jsx` hebben twee paletten (`kleur.js`, `PALET` in Stroom.jsx). De zon loopt in beide gelijk op. In licht blijft het scherm 's avonds licht, in donker overdag donker. De kleuren van de grond op Dag staan als `--d-…` in `horizon.css`.

## Nieuwe versie op een scherm dat open blijft
- `src/thuis/nieuweVersie.js`: de widgets en de wandstand kijken elk kwartier, en als je terugkomt, of er een nieuwe versie live staat, en herladen dan zelf. Niet binnen een minuut na een tik of met een open venster. Andere schermen van de app doen dit niet, want daar kun je iets aan het invullen zijn.

## Scènes
- Avond, Film, Helder en Nacht staan in `SCENES` in `api/_lib/thuis-config.js`. De app schakelt de lampen zelf via `light.turn_on`/`turn_off`; er is geen scène of script in HA nodig. "Alles uit" werkt net zo.

## Afval en Acties (19 dec)
- Widgetoverzicht (`w.html#alle`): op een iPhone dwars (hoogte ≤ 520) staan alle acht tegels in 4 × 2 zonder scrollen, binnen de veilige randen; bijschriften vallen daar weg. Staand, iPad en pc zijn ongewijzigd. Wekker toont bij een rit later dan morgen de datum ("ma 4 jan"). Een thuiswerkdag met wekker vóór de volgende rit staat in het aparte veld `thuiswekker`; `vertrek` blijft de rit, voor het Scriptable-script. Zon morgen vergelijkt met vandaag = opgewekt + nog verwacht.
- Alles op één scherm (`w.html#alle`) toont `ALLES` uit Widgets.jsx: vertrek, agenda en taken (dubbel breed), auto, huis, zon, besparen en machines samen in één vak (machines: zelfde lijst als op Dag via `nuAan`) en de werkweek. Is er deze week niets meer te werken, dan toont Werkweek de eerste week waarin dat wel zo is. Een tik op een dag opent een venster (Werkweek.jsx) met dezelfde knoppen en opslag als Instellingen; de laatste stand wordt eerst opgehaald, en zonder verbinding kun je niets wijzigen. De eerstvolgende afvalbak is een regel bij de agenda. De losse zontegels en afval staan alleen nog in de lijst. De huistegels (HuisTegels.jsx) halen hun gegevens zelf op (`widget/huisdata.js`) uit dezelfde routes als de app; elke bron mag apart uitvallen. Vermogen, laadstatus en accu komen uit `src/thuis/nu.js`, gedeeld met `useThuis.js`, en de doelen uit `standen` in `verbruik.js`. Bij Auto is `Morgen` het tekstveld `auto_morgen` (heen en terug plus 50 km reserve), rood onder dezelfde voorwaarden als de rode regel. Afspraken en taken worden niet op het toestel bewaard.
- Wisselen op de iPad (`w.html#wissel`, Wissel.jsx, alleen vanaf 760 × 700): toont om de zoveel minuten een andere widget schermvullend. Keuze van widgets en minuten staat per toestel in localStorage `thuis:wissel`. Vegen = vorige of volgende, tik = Dag; Horizon.jsx gaat na 90 s zonder tik terug (niet vanuit een recept), zolang `thuis:vanwidget` op `wissel` staat. Knoppen in de widgets zelf doen het daar bewust niet. Het scherm blijft aan via de Wake Lock API waar die werkt, anders geldt Automatisch slot van de iPad. Openen via Wisselen in het overzicht of via de lijst `w.html`.
- Maandbedrag (Besparen in het widgetoverzicht en `w.html#maand`): `maandKosten` in `verbruik.js`. Stroom (huis en auto, tot 2027 gesaldeerd, daarna tegen de vergoeding), gas en vaste kosten voor de hele kalendermaand. Hele gemeten dagen tellen echt, de rest als het gemiddelde van de laatste 14 hele dagen; vanaf 3 hele dagen, afgerond op € 5. Het is niet het voorschot van de leverancier. Wat werk voor het laden betaalt, staat er apart onder.
- Widget los op het beginscherm: dat kan alleen vanuit Safari. Draait de app zelf vanaf het beginscherm (`navigator.standalone`), dan staat in de lijst `w.html` naast elke widget een knop Safari (`x-safari-https://`, geen officieel Apple-schema) en onder een widget die via de lijst is geopend ook Kopieer link (Safari.jsx). De geheime Scriptable-link staat hier los van.
- Widgets bedienen: tik op een tegel opent het scherm uit `naar` in `WIDGETS` (Widgets.jsx); terugknop heeft een vast doel (lijst of app), dus werkt ook los vanaf het beginscherm. De app onthoudt in sessionStorage `thuis:vanwidget` waar je vandaan kwam en toont dan rechtsboven ▦ terug naar de widgets (de wandstandknop wijkt dan alleen als er ook een reden staat waarom Dag niet live is). `#nu/morgen` opent Dag op Morgen.
- Overzicht op de iPad (`#alle`, vanaf 760 bij 700, `grootMq` in main.jsx): schermvullend met de tegels uit `ALLES_GROOT`. Blikvanger is `Stroom.jsx`: een stilstaande SVG met daarboven een laag die alleen met transform en opacity beweegt. De vaart van de lichtjes gaat in vijf stappen mee met het vermogen; bij "minder beweging" staat alles stil.
- Afval: `/api/thuis/afval` leest de open afvalwijzer van Lingewaard (postcode + huisnummer uit het thuisadres in Instellingen, 12 u cache in Redis `afval:v1`). Kaart bovenaan Huis, regel op Nu, widget `w.html#afval`, Scriptable-parameter `afval`.
- Herinnering: Vercel Cron `/api/avond` om 18:00 UTC (19:00–20:00 NL) stuurt via ntfy "Morgen GFT" als er morgen iets wordt opgehaald.
- Acties (`#acties`, knop rechtsboven): alle knoppen op één plek. Op Dag staan max. 4 vastgezette acties. Andere schermen houden alleen hun eigen knoppen (laadmodus bij Auto, scènes bij Licht); Huis verwijst met "Acties ›".

## Scènes en favorieten beheren (23 dec)
- Licht > Alle scènes > **Beheer**: per scène ★ (bovenaan Licht bij Favorieten), volgorde (↑↓), Wijzig (naam, kleur, "Leg huidige lampen vast", Probeer). Vaste scènes (thuis-config SCENES) kun je aanpassen, verbergen en terugzetten ("Standaard terug"); eigen scènes verwijderen met bevestiging. Herkomst staat erbij ("Vast", "Eigen, 19 dec"); dubbele namen krijgen een label.
- Opslag: Redis `thuis:scenes`. Een regel met de id van een vaste scène is een aanpassing daarop (lights leeg = standaardstand); volgorde van de lijst = volgorde in de app.
- Acties > Indeling: eigen naam voor vaste acties, en "Ook bovenaan op" Licht / Auto / Huis (max 8 per scherm). Opslag `thuis:knoppen` velden `tabs` en `namen`. Auto en Huis tonen die als "Snel", Licht samen met de ★-scènes als "Favorieten".

## Knoppen opgeruimd (23 dec, PR na 44)
- Elke tab dezelfde opbouw: **Knoppen** bovenaan met "Wijzig knoppen ›" rechts (KnopRij), dan de inhoud, onderaan ingeklapte blokken (Uitklap). Dag is de uitzondering: hij scrolt niet, de knoppen staan onderaan met "Wijzig" als vijfde tegel.
- Eén beheerplek: **Knoppen indelen** (`#acties/indelen-<dag|licht|auto|huis|acties>`): per scherm ↑↓✕, toevoegen met +, eigen knoppen maken, vaste namen wijzigen. Max 12 per scherm: de eerste 4 altijd in beeld, de rest achter "Meer knoppen" (op Dag een paneel boven de strook). In Knoppen indelen: "▼ Naar Meer" / "▲ Altijd in beeld". Scènes zijn knoppen `scene:<id>`.
- Opslag `thuis:knoppen` v 2: `{ v: 2, knoppen, namen, schermen: { dag, licht, auto, huis, acties } }`. Oude opslag (pins, tabs, meer, ★-scènes) wordt bij lezen omgezet, niets gaat verloren.
- Op zon / Goedkoopst zijn knoppen die alleen het laadadvies wijzigen (met uitleg). Nu vol en Verwarm staan niet meer dubbel in het laadadvies.
- "Kies" op Licht heet "Alleen kiezen" (handje): selecteert een lamp zonder te schakelen en klapt "Eén lamp precies instellen" open.
- Terug gaat naar het vorige scherm in de app. Huis: Škoda → Auto, Roomba/Tv → Acties > Huis, Vaatwasser → Acties met Vaatwasser open. Instellingen kreeg "Knoppen".

### Laadlimiet en temperatuur als knop (23 dec, PR 46)
Knoppen "Limiet 80%", "Limiet 100%" (number.set_value op de Škoda-laadlimiet) en "Auto 20°" (tik = 18 → 20 → 22 → 24°, climate.set_temperature, server staat 16–28° toe). Ook als stap in een eigen knop: `limiet-80|100`, `temp-18|20|22|24`. Roomba/andere apparaten volgen als ze in HA gekoppeld zijn: nieuwe knop = item in basisActies + stap in stepList/runSteps + STEP_RE.

## Verbruik: huis en auto apart

De meter ziet huis en laadpaal samen. `api/_lib/verbruik.js` rekent per uur `huis = zon + afname - teruglevering - auto`.
De auto komt uit, in deze volgorde:

1. ingelezen laadsessies ("gemeten");
2. het vermogen van de laadpaal ("gemeten");
3. het laadvermogen dat de Škoda-koppeling meldt (elke 5 minuten), als de meter minstens de helft ervan ook ziet;
   anders laadt de auto ergens anders ("geschat");
4. herkenning zonder gemeld vermogen ("geschat"): de accu liep op en het huis vroeg meer dan normaal, met de
   stijging van de accu als maximum; of zon + net piekte boven 9,5 kW terwijl de accu niet aantoonbaar gelijk bleef.

Er is dus geen vast laadvermogen aangenomen: 1 fase, 3 fasen en terugregelen bij een volle accu tellen mee.
Niet herkend wordt voorverwarmen aan de kabel zonder dat de accu oploopt; dat telt bij het huis.
De sensor voor het laadvermogen koppelt de app zelf (`vindLaadvermogen`). "Laadt nu" gebruikt dezelfde regels (`laadNu`).
Alle schermen tonen de laadstatus via `laadStatus` (`src/thuis/laadstatus.js`), nooit de ruwe stand van de Škoda: die loopt
tot 5 minuten achter. Meldt de auto laden terwijl de meter niets ziet, dan staat er "laadt niet" met die uitleg op Auto.
Tot 2% onder de limiet geeft het laadadvies niets meer te doen.
Komt het huis lager uit dan 60% van wat vannacht altijd aanstond (`nachtBasis`), dan loopt de zonmeting achter op de meter.
De app toont dan het nachtverbruik als schatting ("±"), en rekent de zon van dit moment daaruit terug (huis + auto − net, ook "±"), zodat alles optelt.
Wat teruggaat blijft wat de meter zegt; de dagopbrengst en het verloop blijven gemeten. Geldt voor Dag, Alles van vandaag en de widgets.
Doel, vergelijking en besparing gaan alleen over het huis. De uren staan per maand in Redis (`uren:v1:JJJJ-MM`)
en blijven bewaard als Home Assistant opnieuw begint.

### Verbruiksdoelen (28 dec)

Drie vaste doelen die je zelf invult: huis zonder auto (kWh per dag), altijd aan (W) en gas (m³ per jaar). De eerste twee staan
op Inzicht > Stroom, gas op Inzicht > Gas; het formulier is hetzelfde. Ze vervangen het oude doel in procenten (`thuis:doel` in de browser).
Opslag: `/api/thuis/doelen` (Redis `thuis:doelen`), alleen ingelogd. Er staan bewust geen standaarddoelen in de code.
Een voorstel kan via een link: `#inzicht/zuinig/<base64url van {"huis":..,"sluip":..,"gas":..,"woning":..,"bouw":..}>` (laatste twee mogen weg); er wordt pas iets bewaard na Opslaan.
Huis = gemiddelde van de laatste 7 hele dagen, altijd aan = mediaan van 14 nachten: dezelfde cijfers als bovenaan Stroom.
Gas hangt aan het weer, dus `gasPrognose` (`api/_lib/doelen.js`) deelt het gemeten gas door het deel van een normaal jaar dat bij die
dagen hoort (gewogen graaddagen, 2.847 in een normaal jaar, 20% warm water als aanname). Vanaf 7 hele dagen met temperatuur.
Vul je bij Doel wijzigen je gas in juli in (`warm`, in Redis, niet in de code), dan komt het deel warm water daaruit (`warmDeel`): juli keer twaalf is
warm water, de rest verwarming. Dat deel geldt dan overal: de prognose, het doel per dag, Voor en na, de lijn tegen de temperatuur en de widget.
Het CBS-gemiddelde houdt de 20%. De verdeling staat als één regel bij Wanneer je gas gebruikt.

Elk doel is een balk met een streepje op je doel (1 jan; daarvoor een grafiek). Eronder staat bij Stroom wat het was voor de wijziging aan
de pomp, anders het verschil met een week eerder (`verloop` in `verbruik.js`). In de staven per dag en bij Altijd aan per nacht is je doel
één streepjeslijn met de naam ernaast; per week, per maand en bij gas verschilt het doel per staaf. Het gemiddelde van een huishouden van
één persoon staat in de tekst na een tik op een staaf (niet bij altijd aan: daar is geen cijfer van).
Per week en maand tellen alleen gemeten dagen mee; bij gas gaan doel en gemiddelde mee met het weer van die dag.
Stroom gaat sinds 31 dec mee met het seizoen (`stroomOpDag` in `api/_lib/gemiddelde.js`): het jaarcijfer verdeeld met het
standaardprofiel E1A zonder teruglevering (AZI) van de netbeheerders, per maand. Over een heel jaar blijft het totaal gelijk. Je doel blijft vlak.
Het gemiddelde komt uit CBS StatLine 85140NED (2025, cv-ketel, zonder zonnepanelen), tabel in `api/_lib/gemiddelde.js`. Soort woning
en bouwjaar kies je bij Doel wijzigen en staan bij de doelen in Redis, dus niet in de code.

Voor en na de pomp (1 jan): staat er een notitie met "pomp" erin, dan rekent `voorNaStroom` (`verbruik.js`) uit de eigen metingen
het gemiddelde van voor die dag: huis per dag (hele dagen) en altijd aan (nachten), hooguit 28. Dat staat als kopje boven de staven van
Stroom en bij Altijd aan per nacht, daar ook met het verschil in W en euro. De dag zelf telt niet mee. Niet in het voorbeeld.
Vanaf 3 hele dagen erna staat het gemiddelde erna ernaast. De cijfers bovenaan, bij Mijn doelen en bij Waar het in zit tellen dan
ook alleen dagen van erna (`v.vanaf`). De widget kent de notities niet en rekent nog over de laatste 7 dagen en 14 nachten.

Per uur (1 jan): de bodem is wat die nacht altijd aan stond, de bergen wat je aanzet, de stippellijn je gemiddelde op dat uur.
Een uur zonder meting is een gat. Tik, sleep of gebruik de pijltjes om een uur te kiezen.

Waar het in zit (1 jan, `waarHetInZit` in `verbruik.js`): de gemiddelde dag van het huis verdeeld in apparaten die de meetstekker minstens
een dag mat, "Altijd aan, onbekend" (het laagste nachtuur min de gemeten apparaten die altijd aan staan, `altijd` in `LIJST` van
`api/_lib/stekker.js` of zelf gekozen bij een eigen naam) en "Wat je aanzet" (de rest). De garagekoelkast (`afEnToe`) telt niet mee, die staat meestal uit. Een apparaat dat niet
in de lijst staat, telt bij wat je aanzet. Meten gebeurt op andere dagen dan het gemiddelde, dus het is een benadering. Dagdelen staan ingeklapt.

## Gas (27 dec)

Inzicht > Gas (`#inzicht/gas`). De gasmeter hangt achter de slimme meter en komt via HomeWizard in Home Assistant als apparaat
"Gas meter" (totale stand in m³, nooit het verbruik van vandaag). Een koppeling bij Aansluiten gaat voor; anders zoekt `vindGas` (`api/_lib/uren.js`) zelf de m³-teller; geeft die geen uurcijfers, dan zoekt hij de volgende keer opnieuw.
`gasOverzicht` (`api/_lib/verbruik.js`) telt per dag, los van zon en net: valt de Envoy weg, dan telt gas gewoon door.
Euro = m³ x `gas`-tarief van die dag, zonder vaste kosten. Het streepje "normaal bij dit weer" komt uit een rechte lijn door
de eigen stookdagen (onder 15 °C) en verschijnt vanaf 8 zulke dagen. De meter ziet verwarming en warm water niet los; zie Verbruiksdoelen voor de verdeling met een zomermaand.
Na een storing van de Pi klopt het dagtotaal nog (de teller liep door); de uren zelf staan op "niet gemeten".

Notities ("Wat je hebt veranderd", `/api/thuis/notities`): dag, eventueel een tijd, een korte tekst en `bij`: stroom, gas of beide
(ontbreekt dat, dan raadt `bijVan` het uit de tekst). De hele lijst staat onder Stroom en onder Gas; een staande lijn komt alleen in de
grafiek waar de notitie bij hoort, in het vak van die dag, week of maand. Bij Altijd aan per nacht staat hij bij de eerste nacht erna. Opgeslagen in Redis (`thuis:notities`), alleen ingelogd te lezen; nooit
in de code zetten. Een link `#inzicht/gas/` of `#inzicht/zuinig/` met `<base64url van {"notities":[{"date","tijd","tekst","bij"}]}>` zet ze klaar, opslaan doe je zelf.

Nu in huis, "Altijd aan, geschat" (2 jan 2027, `src/thuis/altijdaan.js`, bronnen staan daar): opgezochte watts voor wat altijd aan staat en niet gemeten is, één uitklapbare regel met daarin elk apparaat.
De lijst staat er altijd, met gemiddelden; komen de regels samen boven de meter uit, dan staat dat eronder. Wat de meter overlaat, is Overig. De regel Lampen telt wat brandt (vermogen × helderheid, `LAMP_W`) plus 0,35 W stand-by per bereikbare lamp die uit staat; een lamp zonder verbinding heet "onbekend", niet "uit".
Zit iets in de meetstekker of is het als altijd-aan gemeten, dan heeft het een eigen regel en vervalt de schatting. "Tv, laptop, schermen en Pi" blijft na meten in de groep staan, met het gemeten gemiddelde.
Cv-ketel (`src/thuis/ketel.js`): de gasstand net veranderd = hij brandt, dan een eigen regel met 60% van het maximum uit de handleiding (aanname); anders 2 W bij Altijd aan. Ook bij Huis > Apparaten en in de lijst van de meetstekker.

Wat je bespaart (2 jan 2027, `Bespaard.jsx` bij Inzicht > Stroom, rekenwerk in `src/thuis/bespaard.js`): per notitie wat het scheelt, plus het totaal tot nu toe en per jaar.
Stroom = het laagste nachtuur voor en na (minstens 3 nachten aan elke kant) keer 24 uur, dus alleen wat altijd aan staat; gas = `voorNa`, pas na 14 hele dagen.
De meter ziet alleen de som: wijzigingen van dezelfde dag, of met minder dan 3 nachten ertussen, staan als één regel. Is een uitgezet apparaat ooit met de meetstekker gemeten, dan gaat dat deel eraf en staan ze los.
Is het verschil kleiner dan tweemaal de ruis, dan staat er "kan toeval zijn" en telt het niet mee. Bij voorbeeldcijfers is het blok weg.

Voor en na (`VoorNa.jsx`, rekenwerk in `api/_lib/voorna.js`): gas per dag voor en na een dag met een notitie, omgerekend naar een dag van
5 °C met dezelfde graaddagen als het gasdoel. De dag van de wijziging telt niet mee. Pas na 14 hele dagen staat er een verschil, en
"duidelijk" heet het pas als het groter is dan twee keer de gewone schommeling. Gas van voor Home Assistant mat komt uit
`/api/thuis/gasperiodes` (Redis `thuis:gasperiodes`, alleen ingelogd); dagen die Home Assistant zelf heeft worden er afgetrokken. Klaarzetten
kan met `#inzicht/gas/<base64url van {"periodes":[{"van","tot","vanaf","m3"}]}>`.

Gas en buitentemperatuur tekent met dezelfde uitkomst (`useVoorNa`, `lijnBij`) de lijn van voor de gekozen notitie, en na 14 hele dagen die
van erna. Het gekleurde vlak onder de oude lijn is zuiniger dan voor die dag, bij hetzelfde weer. Zonder notitie of met te weinig dagen ervoor staat er één lijn door alle stookdagen (`stooklijn`).

## Herinneringen op Dag (24 dec)

Apple geeft een website geen toegang tot Herinneringen. De Home Assistant-app op de iPhone kan wel één lijst
gelijk houden met een takenlijst in Home Assistant (Reminders Sync, twee kanten op). De app leest die takenlijst.

- Eenmalig: Lokale takenlijst "Herinneringen" in HA (`todo.herinneringen`, `TAKEN` in `thuis-config.js`), dan de
  lijst koppelen in de HA-app. Stappen: Instellingen > Herinneringen. Andere naam: kies hem bij Aansluiten.
- `GET /api/thuis/herinneringen` geeft de open herinneringen, `POST { uid, klaar }` vinkt af of zet weer open. Alleen
  ingelogd; er wordt niets opgeslagen in Redis. Titels gaan nooit mee in `/api/thuis/state`, alleen het aantal.
- Dag toont één regel (te laat en vandaag eerst); tik klapt de lijst uit. Niets open of niet gekoppeld: geen regel.
- Grens: staat de HA-app dicht, dan bepaalt iOS wanneer hij ververst. Prioriteit, labels, subtaken en herhaling gaan niet mee.

## Recepten (24 dec)
Huis > Recepten (`#recepten`): eigen recepten met tags, opmerkingen, omrekenen naar personen en boodschappen.
- Opslag: Redis-hash `thuis:recepten` (één veld per recept, max 500), binnengekomen stukken in `thuis:recepten:nieuw`. Alleen met inlog; er staat geen recept in de code of in de cache van de service worker.
- Tekst naar recept: vaste regels in `src/thuis/recept.js`, geen AI-dienst. Regels die niet passen komen onder "Niet herkend". `zonderScherm` haalt eerst de randen van schermafdrukken weg (klok, terugknop, batterij, knoppen, accountnamen, reacties na de hashtags of datum) en plakt overlappende schermafdrukken aan elkaar. Een regel die op een dubbele punt eindigt, wordt een kopje (`kop: true`) en gaat niet mee naar de boodschappen. De tekst wordt bij het recept bewaard (`tekst`); wijzig je die, dan past `herlees` alleen het verschil toe. `schoonOp` doet hetzelfde voor recepten van daarvoor. Niet-bewaarde wijzigingen blijven in localStorage (`thuis:receptconcept:<id>`).
- Link van een receptensite: de server haalt de pagina op en leest de schema.org-gegevens (`api/_lib/thuis/receptlink.js`). Niet elke site heeft die of laat de app toe; dan zegt het scherm dat en plak je de tekst. ah.nl weigert zulke verzoeken (getest 24 dec, 403); daar werkt alleen tekst plakken of een schermafdruk. Dat omzeilen we niet. Plakken leest meteen uit; tags komen er vanzelf bij (`raadTags`). Instagram geeft alleen de link.
- Foto: van de receptensite (receptgegevens of deelfoto) als die hem geeft, anders zelf kiezen. De app verkleint hem tot 1000 px JPEG (rond 100 kB); opslag per recept in `thuis:receptfoto:<id>`. Instagram en ah.nl geven geen foto.
- Webpagina zonder schermafdrukken: opdracht "Lees recept" draait `src/thuis/pagina-lezer.js` op de pagina die in Safari open staat en stuurt `{ tekst: <uitkomst> }` naar hetzelfde adres. Getest met een opgeslagen echte ah.nl-pagina. Instagram op het web is niet getest; de officiële oEmbed-dienst van Meta mag niet gebruikt worden om gegevens uit een post te halen.
- iPhone: één opdracht "Bewaar recept" stuurt `{ link, tekst, foto }` naar `POST /api/thuis/recepten?t=<sleutel>`: de gedeelde link, de tekst uit schermafdrukken van de laatste 10 minuten en de eerste daarvan als base64-foto (max 1,5 miljoen tekens). Alles mag ontbreken; losse tekst binnen een half uur na de link hoort bij die link (oude opdracht "Recept tekst" blijft dus werken). De sleutel kan alleen toevoegen. De prompt staat in de app (`#recepten/instellen`).
- Boodschappenlijst zelf: Huis > Boodschappen (`#huis/boodschappen`), met het aantal bij de naam (`screens/Boodschappen.jsx`, `boodschappen.js`, `/api/thuis/boodschappen`). Toevoegen, afvinken en verwijderen gaan rechtstreeks naar Home Assistant, één wijziging tegelijk. Afgevinkt blijft doorgestreept staan tot je het scherm verlaat; na verwijderen kun je 8 seconden terugzetten, daarna verdwijnt die balk vanzelf. De app bewaart de lijst niet. Het potlood wijzigt de tekst (`rename`). "Eerder gekocht" komt uit de afgevinkte regels in Home Assistant (`vaker`), het vaakst bovenaan; typen zoekt erin.
- Gelijk met Herinneringen: de Home Assistant-app synchroniseert alleen betrouwbaar als hij open is, en heeft geen actie in Opdrachten om dat te starten (nagekeken 1 jan 2027). Daarom een automatisering op de iPhone bij openen en sluiten van Herinneringen, die `{ open, klaar }` stuurt naar `POST /api/thuis/boodschappen?t=<sleutel>` en `{ erbij, af }` terugkrijgt. Het vergelijken staat in `api/_lib/thuis/lijst-gelijk.js`. In Redis staan alleen vingerafdrukken van wat op beide plekken stond. De prompt staat in de app.
- Boodschappen: takenlijst `todo.boodschappen` in Home Assistant (Lokale takenlijst "Boodschappen", via Reminders Sync gelijk met de iPhone). Zonder die lijst kopieert de knop de ingrediënten. Wat al open staat, komt er niet dubbel op.

## Auto op Dag

De auto staat vandaag altijd in beeld (`plekAuto` in `src/thuis/horizon/model.js`): thuis naast het huis, "onbekend"
vaag en iets verder ervandaan, "weg" vaag en helemaal aan de rand van het scherm. Laadt hij ergens
anders (`laadBron` "elders"), dan staat rond nu het bliksembolletje erboven en is hij niet vaag. Thuis = locatie `home` in Home Assistant, laden aan de eigen meter, of kabel erin
terwijl de locatie ontbreekt of terwijl hij
vandaag al aan de eigen meter laadde. De live-verdeling telt 7% laadverlies bij het vermogen dat de auto meldt. Staat de zone Thuis
in Home Assistant verkeerd, dan leert de app de plek zelf (`api/_lib/autothuis.js`): waar de auto stond terwijl hij
minstens een half uur aan de eigen meter laadde, 150 m rondom (Redis `thuis:autothuis`, coördinaten gaan niet naar de app).
Tijdens het rijden geeft de Škoda geen locatie door. Zonder Škoda-gegevens toont de regel
"accu onbekend" in plaats van een voorbeeldpercentage.

## Meetstekker: één stekker die rondgaat (30 dec)
`#huis/stekker`, te openen vanaf Dag (de knop met het stekkertje), Huis > Apparaten en Inzicht > Stroom.
- De stekker weet niet wat eraan hangt: Remco kiest het apparaat. "Volgend apparaat" sluit het vorige af met dezelfde tijd en stand.
- Verbruik = kWh-teller min de stand bij het begin. Per jaar = gemiddelde per dag x 365 x stroomtarief, pas na 1 dag; "voorlopig" tot 7 dagen. Twee keer gemeten telt samen.
- De lijst staat in `LIJST` (`api/_lib/stekker.js`), iets anders typen kan ook. Ventilatie (Perilex) en inductie passen niet op een gewone stekker.
- Met Home Assistant (HomeWizard Energy Socket): `vindStekker` koppelt vermogen en teller vanzelf als er precies één stekker is; anders bij Instellingen > Aansluiten. Is de stekker al uit het stopcontact, dan telt de laatste stand van de 6 uur ervoor. HomeWizard geeft bij teller 0 "onbekend" door: dan vraagt de app de stand.
- HomeWizard geeft het vermogen dubbel door ("Vermogen" en "Vermogen fase 1"). `discoverDevices` slaat een fase over als het totaal er ook is, anders staat het apparaat twee keer bij "Nu in huis". Het totaal daar is altijd de slimme meter, niet de som van de regels. Een apparaat dat altijd aan staat (`altijd` in `LIJST`) en minstens een dag gemeten is, blijft bij "Nu in huis" staan als de stekker verhuist: met zijn gemiddelde en ± ervoor, als "geschat". Bij een eigen naam kiest Remco "Staat altijd aan" (`altijd` bij de meting, ook achteraf bij Al gemeten); bij namen uit de lijst geldt de lijst. De pompen (`wisselt`) krijgen "draait niet steeds" erbij. Ook elk ander geschat apparaat (koelkast, lampen) heeft ±. Het jaarbedrag komt uit het gemeten gemiddelde, niet uit het vermogen van dit moment; pompen krijgen geen jaarbedrag. "Waar het in zit" volgt dezelfde keuze. Dat gaat van Overig af (2 jan).
- Zonder Home Assistant vul je de stand met de hand in. Beide gaan door elkaar, zolang het dezelfde teller is.
- De app kan de stekker niet uitzetten: er hangt een vriezer aan.
- Opslag: Redis-hash `thuis:stekker`; de laatst gelezen stand in `thuis:stekker:laatst` (voor als de Pi weg is).

## Apparaten meten: vaatwasser, wasmachine, droger, oven, inductie en korte proeven (24 dec)
Huis > "Apparaten meten" (`#huis/beurten`), ook te openen bij Inzicht > Stroom, plus de knoppen "Meet vaatwas", "Meet was" en "Meet oven".
Remco tikt als hij het apparaat aanzet; de knop zet het apparaat zelf niet aan. Achteraf invullen kan tot 8 dagen terug.
- `api/_lib/beurten.js`: per 5 minuten huis = zon + net - auto, min het normale verbruik (de lijn tussen de mediaan van het uur
  ervoor en het uur erna). Definitief 70 minuten na het einde, tot dan "voorlopig".
- Telt niet mee in het gemiddelde: auto laadde tegelijk, twee genoteerde apparaten tegelijk, te weinig metingen, vermogen dat het
  apparaat niet haalt, of een onwaarschijnlijke uitkomst. "Meestal" is de middelste van de goede beurten.
- Grens: koken tijdens een beurt telt mee als het totaal onder het maximum van het apparaat blijft. Dat is niet te herkennen.
- Duur, maximum en grenzen per apparaat (`APPARATEN`) zijn aannames. Een nieuw apparaat = een regel daar en in `src/thuis/beurten.js`.
- Opslag: Redis-hashes `thuis:beurten` en `thuis:beurten:uit`. Home Assistant bewaart 5-minutencijfers ongeveer 10 dagen; de uitkomst blijft.
- **Iets anders kort meten** (`app: "vrij"`, `meetVrij`): elk apparaat met een eigen naam, liefst 3 keer 2 minuten aan of juist uit (langer kan). Uitkomst in W: het verschil
  met de 5 minuten ervoor en erna, uit de losse meetwaarden (HA-historie). De proef loopt tot Remco tikt dat het apparaat terug is; de uitkomst
  komt 6 minuten later. Onder 2,5 x de schommeling van het huis zegt de app "te klein om te zien" en noemt de grens. Geen kosten per dag of jaar:
  een koelkast slaat zelf aan en af. Vanaf 2 minuten; meerdere proeven met dezelfde naam geven samen de middelste (`perProef`).
- **Ventilatie** (`ALTIJD` in `api/_lib/beurten.js`): vaste tegel die dezelfde korte proef opent, met de naam ingevuld en "uit" gekozen. Hij draait dag en
  nacht, dus een beurt boven het normale verbruik bestaat niet. Alleen hier staat een bedrag per jaar bij: W x 8,76 x stroomtarief, voor de gemeten stand.

## Tv aanzetten (27 dec)
De Samsung-koppeling kan een tv alleen uitzetten. Aanzetten lukt pas met een automatisering in Home Assistant met de trigger
"Apparaat is verzocht om in te schakelen" (`samsungtv.turn_on`) en een actie die de tv wekt, zoals een Wake on LAN-pakket.
Zonder die automatisering antwoordt HA met status 400. De app zegt dan dat de wek-automatisering ontbreekt; Film en eigen knoppen
voeren hun andere stappen gewoon uit.
Aan of uit komt uit Home Assistant (`media_player`, elke 10 seconden). Het verbruik van de tv is een schatting: 80 W als hij aan staat.
Meldt HA "unavailable", dan toont Inzicht > Verbruik "onbekend" en niet "uit". Let op: kent HA het MAC-adres maar klopt het IP-adres
niet meer, dan meldt HA gewoon "uit", ook als de tv aan staat. Dat kan de app niet zien; herstel het in HA met Opnieuw configureren.

## Rustiger schermen (27 dec)
- Dag toont geen beursprijs en geen zin meer. Bij slepen of "Morgen" staat er alleen iets als er op dat moment iets gebeurt (zon onder, vertrek).
- Bediening staat per apparaat in `screens/Apparaten.jsx`: één regel met de stand en de belangrijkste knop, de rest klapt uit. Dit staat op Huis. Het losse scherm Acties is daarin opgegaan: knoppen die daar vaststonden komen achter de knoppenrij van Huis (max. 24), `schermen.acties` blijft leeg in de opslag. Een nieuwe actie in `actions()` komt vanzelf bij het apparaat waar de id mee begint (`tv-`, `roomba-`, `beurt-`), anders onderaan.
- Adressen: `#huis/tv`, `#huis/roomba`, `#huis/vaat`, `#huis/auto`, `#huis/licht`, `#huis/meten` openen die regel (oude `#acties/…` ook); `#instellingen/regels` opent de slimme regels (`#huis/regels` ook).
- Huis en Auto hebben net als Inzicht onderdelen bovenaan (`DELEN` in `Horizon.jsx`). Huis: Knoppen (`#huis`), Apparaten met Meten (`#huis/apparaten`, `#huis/beurten`), Rond het huis (`#huis/rond`: afval, wie er thuis is, deurbel) en Recepten (`#recepten`). Auto: Laden (`#laden`), Werkweek en wekker (`#laden/week`, ook via de wekker onder de datum op Dag) en Opbrengst (`#laden/opbrengst`: wat laden oplevert, laadsessies, laadpaal). Op Dag staan verversen en de wandstand rechtsboven, naast het tandwiel. Slimme regels, iPhone-uitleg en "Nog niet gekoppeld" staan bij Instellingen.
- Inzicht: het eerste onderdeel per tab staat open, de rest is ingeklapt met de conclusie onder de titel (`Uitklap`, `sub`). Uitleg staat achter "Hoe weet de app dit?" en dergelijke.
- Grafiekstijl "Lichtgevend" (1 jan 2027): één kleur per soort energie (stroom blauw, gas turquoise, zon geel, auto koraal; tokens en vormen in `horizon/grafiek.css`, kleur per scherm via `g-stroom`, `g-gas`, `g-zon`, `g-auto`), ronde staven, lijnen met gloed en een vlak dat uitloopt, de gekozen waarde in een wit label. Geen arcering, stippellijnen of harde kleurvlakken. Bouwstenen in `grafiek.jsx`: `Staven`, `Uren`, `Verloop`, `Gloei`, `Ring`, `Bel`. Een ander jaar (of ander contract) is een fletsere tint van dezelfde kleur (`--gl-oud`), nooit de kleur van een andere soort; prijzen zijn tinten van stroom (`--p1` t/m `--p3`). Apparaten hebben elk een vaste, duidelijk andere kleur (`apparaatkleur.js`, tokens `--ap1` t/m `--ap8`), nooit geel, turquoise of koraal. In licht alleen het verloop, geen gloed. Dag en Vergelijk tekenen op canvas met dezelfde kleuren (`kleur.js`). Het huis en de auto op Dag staan in `horizon/huisje.js`: het dak licht op als de panelen leveren, de ramen als er een lamp brandt, en tijdens het laden thuis loopt er een kabel van het huis naar de auto. De accu is tien blokken; tikken, slepen en de pijltjestoetsen zetten de laadlimiet (50 tot 100%).
- Staafgrafieken hebben een maatlijn op een rond getal (`Maatlijn` in `viz.jsx`). De beursprijs staat onder Inzicht > Prijzen, ingeklapt, met staven vanaf nul.
- Inzicht opent op Stroom (heette Verbruik). Elke staaf is gesplitst in "altijd aan" (laagste nachtuur van die dag maal de gemeten uren) en de rest. Per uur staat er een grijs vlak achter de lijn met het gemiddelde van dat uur over 28 dagen. "Altijd aan, per nacht" vergelijkt de laatste nacht met de mediaan van de nachten ervoor; binnen 10 W heet dat "zoals normaal". Grafieken staan open, alle tekst zit achter "Uitleg".

## Nu aan en taken op Dag (27 dec)
- Het rondje voor de eerste taak op Dag vinkt meteen af. De taak blijft 5 seconden doorgestreept staan; nog een tik zet hem terug. Mislukt het, dan komt hij terug met een melding. Tik op de tekst voor de hele lijst.
- Dag: agenda en taken staan boven de horizon, onder de klok. De wekker staat naast de klok, onder de datum: een wekkertje met "morgen 07:00 (21:48)", tussen haakjes wanneer hij voor het laatst gezien is. Onder de horizon, aan de verbruikskant, staat wat er nu aanstaat (`aan.js`, `horizon/NuAan.jsx`). Niets aan = geen regel. Bronnen, in volgorde: Home Assistant (auto, tv, Roomba, en zodra gekoppeld Home Connect en meetstekkers, herkend aan de naam), daarna genoteerde beurten. Altijd-aan-apparaten staan er niet bij. Home Connect wordt herkend aan de mogelijke standen (`run`, `delayedstart`) en de naam van het apparaat, want HA vertaalt de entity-namen; alleen `run` telt als aan. Geeft de kookplaat geen stand door, dan telt zijn aan/uit-schakelaar (het kinderslot niet).
- Stroomtekening op Dag: symbool met het vermogen erachter, zonder namen (die staan in `aria-label`). Het net staat links als er stroom vandaan komt en rechts als er stroom heen gaat, nooit allebei. De auto toont zijn vermogen als hij laadt en anders hoe vol hij is, of "weg". Klein erachter, met een geel zonnetje: welk deel van je eigen zon komt. In de horizon staat een zonnetje bij opwek en een stekker bij verbruik.
- Hierna (rechts onder de horizon): wat er vandaag en morgen nog komt, met "morgen" erbij. Wekker en regen niet, want die staan al bovenaan; op een ander moment dan nu wel. Zon op en onder alleen als er minder dan twee andere dingen zijn (staand passen er twee regels). Vorst is het uur waarop het gaat vriezen (`vorst`). Meeste zon (`besteZon`) zijn de twee beste uren, vanaf gemiddeld 1 kW; bij een vast tarief is dat de goedkoopste stroom. De vaatwasser staat er niet bij: die staat al in de regel "nu aan", met "tot 14:40" en daarna "klaar". Die eindtijd komt uit de genoteerde beurt of uit Home Connect.
- "Wat staat er aan?" verschijnt als het huis zonder auto minstens 1000 W boven normaal zit (normaal = 20e percentiel van vandaag, of 400 W zolang er minder dan 2 uur gemeten is) en minstens één heel vak van 5 minuten dat ook laat zien. De app raadt niet welk apparaat het is: verwarmende apparaten trekken allemaal ongeveer 2 kW. Een tik op een apparaat noteert een beurt vanaf het begin van de piek. "Iets anders" verbergt de vraag tot er een nieuwe piek begint. Loopt er al iets zwaars dat de app kent, dan komt de vraag niet.
- Alle taken zonder datum staan op Dag, taken met een datum vanaf een week van tevoren; te laat blijft staan (`hoortOpDag`, ook voor de tegel Agenda en taken). De knop "Dag" per taak gaat daarvoor; opslag in Redis `thuis:takendag` (`uid` met ja of nee, geen titels) via `POST /api/thuis/herinneringen { uid, dag }`. Alle taken staan met de agenda op één scherm, "Agenda en taken" (`#nu/agenda`, tik op de agenda op Dag; `#huis/taken` gaat er ook heen), verdeeld in "Nu doen" (te laat of vandaag) en "Straks". De notitie bij een herinnering zit achter "Uitleg". Boodschappen zijn een aparte lijst: op Dag staat alleen het karretje met het aantal (`Dagvak.jsx`), een tik opent `#huis/boodschappen`.
- Het vlak met afspraken en de eerste taak staat altijd op Dag (`horizon/Dagvak.jsx`), ook leeg: "Geen afspraken of taken". Een tik opent "Agenda en taken".
- Een tik op een genoteerd apparaat ("Wasmachine tot 20:00") opent de eindtijd: − en +, een tijd kiezen, "Is nu klaar" of weghalen. Na het kiezen bij "Wat staat er aan?" opent dat vanzelf, behalve bij de magnetron. De standaardtijden staan in `APPARATEN` (`duur`) en gelden altijd, ook na een aangepaste beurt.
- Roomba (`roombaStand` in `roomba.js`): op het dock = uit, dus niet in de lijst. Daarbuiten altijd wel: zuigt, rijdt terug, staat stil (HA `paused`: gestopt midden in een beurt), klaar, niet op dock (`idle`: beurt voorbij) of storing met de reden uit `error_code`. De laatste drie staan vooraan met een rand. `idle` komt ook als iemand de beurt zelf afbreekt; dat onderscheid geeft de koppeling niet. Laadt hij halverwege bij op het dock, dan is hij ook "op het dock". Bij Huis staat de tijd erbij.
- Op de eindtijd is een beurt vanzelf klaar. "Wasmachine klaar 20:00" blijft dan op Dag staan tot Remco erop tikt (`gezien` in de opslag, dus op iPhone en iPad tegelijk weg). Geen melding voor de magnetron, bij "Is nu klaar" en bij achteraf ingevulde beurten.
- Pi onbereikbaar of nog aan het zoeken: de app toont de laatst gemeten stand van dit toestel, met de tijd erbij, of streepjes als er nog niets gemeten is. Nooit voorbeelddata; die is er alleen als er geen Home Assistant is ingesteld (`mode: "demo"`). Opslag: `laatst.js` (localStorage, hooguit eens per minuut, gewist bij uitloggen). `d.live` = het echte huis, `d.stil` = de getoonde stand is niet van nu (`{ at }`), `d.weg` = Pi onbereikbaar. Knoppen sturen dan niets en melden dat; er komt ook geen vraag "Wat staat er aan?". Uren zonder meting blijven leeg in de grafiek op Dag.
- Staat Home Assistant stil (Pi overbelast), dan herhaalt zijn statistiek de laatste waarde, ook zonnestroom na zonsondergang. Zulke stukken tellen niet als meting. Per 5 minuten (`echteRijen` in `thuis/dag.js`): laagste en hoogste netvermogen exact gelijk. Per uur (`stilleUren` in `verbruik.js`): de meterstanden bewogen niet; het uur ervoor en erna vallen ook weg, want daarin zit half werk of de inhaalslag. Dag toont dan een gat met "geen meting"; zo'n dag telt niet als hele dag in gemiddelden en "altijd aan".

## Slimme regels (27 dec)
- De regels zijn automatiseringen in Home Assistant; de app zet ze alleen aan of uit. Een regel die daar nog niet staat, heeft bij Instellingen > Slimme regels de knop "Aansluiten": stappen plus de kant-en-klare tekst (`src/thuis/regels.js`) met de echte entity-namen ingevuld (`states[...].echt`). De alias bepaalt de entity-naam en hoort bij `RULES`.
- "Auto moet nog laden" (rood): Home Assistant kent de werkweek niet. De app zet daarom in het tekstveld `input_text.auto_morgen` de datum van morgen en de kilometers die nodig zijn: heen en terug plus 50 km reserve, 0 zonder rit (`api/_lib/automorgen.js`). Dat gebeurt bij elke wijziging van de werkweek elke avond rond 19:00 of 20:00 (cron `/api/avond`), en als vangnet bij het openen van de app. Klopt de datum niet, dan komt er geen signaal. De regel vergelijkt met het bereik dat de auto zelf meldt.
- De spots krijgen na een signaal hun oude kleur en helderheid terug en gaan daarna uit als ze uit stonden of intussen zijn uitgezet. De Hue-bridge onthoudt de laatste kleur, dus zonder dat zouden ze de volgende keer rood of groen aangaan. Een lamp die uit staat geeft zijn kleur niet door: daarom gaan ze vóór het signaal 2 seconden in hun eigen kleur aan. Een kleur die iemand intussen zelf koos blijft staan. Of iemand een kleur koos, zien we aan de tint en niet aan de exacte waarde: de Hue-bridge geeft een kleur later of iets anders door (daardoor bleven de spots op 28 december rood). Terugzetten gebeurt twee keer, rechtstreeks per lamp, omdat een lamp een opdracht kan missen. Signalen wachten op elkaar. Rood, groen en blauw duren een minuut (`DUUR`); rood stopt eerder als de auto gaat laden.
- Bij rood doet ook de lamp midden in de woonkamer (`infuse`) mee. Een lamp die niet bereikbaar is slaat de regel over, de rest gaat door.
- Vandaag overslaan: op Dag staat een regel met een rondje als rood nog kan komen (vanaf 17:00), als de auto laadt (groen) of als de vaatwasser draait (blauw), steeds de belangrijkste (`src/thuis/seinen.js`). Afvinken geldt tot middernacht, en een sein dat al brandt stopt. Voor alle regels kan het ook bij Slimme regels, met "Vandaag overslaan" en "zet terug". De app bewaart het in Redis (`thuis:regels:over`) en zet het achter de kilometers in `input_text.auto_morgen` (`2026-12-29 0 2026-12-28 laden vol`); de regels lezen dat zelf. Regels met een tekst van voor 28 december kennen dit nog niet, behalve rood.
- "Nieuwste tekst plakken" onder een aangesloten regel opent die regel in HA, om de tekst te vervangen.
- Roomba: elke dag dat hij zuigt (ook via de app gestart) komt in `input_text.roomba_dagen`; vanaf 3 dagen sinds maandag start de regel niet meer.
- Wasmachine: nog geen regel, dat vraagt een meetstekker die er vast aan zit.

## Deurbel (28 dec)
- Huis > Rond het huis: laatst aangebeld, laatste beweging, batterij; uitgeklapt per dag wanneer er de afgelopen 7 dagen is aangebeld of beweging was (Home Assistant weet dat pas vanaf de koppeling), plus de gong en bewegingsdetectie (`screens/Deurbel.jsx`, `src/thuis/deurbel.js`, `api/_lib/thuis/deurbel.js`).
- Bron is de Ring-integratie in Home Assistant. De app herkent de bel aan `device_class: doorbell` en koppelt de andere onderdelen op dezelfde naam (`vindDeurbel`); in Aansluiten hoeft niets gekozen te worden.
- Het event is er meteen. "Laatste activiteit" loopt achter, maar komt uit de geschiedenis van Ring en vult aan wat HA miste; de app neemt de nieuwste van de twee.
- Geen foto's: de Ring-integratie geeft alleen een beeld uit een opname, en die is er alleen met een Ring-abonnement (`camera.snapshot` geeft anders de fout `no_subscription`). Het eerdere plan met een foto per aanbellen kon dus niet werken en is weggehaald.
- Livebeeld loopt via WebRTC en zit niet in de app. Meldingen bij aanbellen komen van de Ring-app zelf.

## Bereik en temperatuur (29 dec)
Auto > Laden, onder het laadadvies (`screens/Bereik.jsx`): hoe ver je komt bij welke buitentemperatuur. Tik of schuif in de grafiek voor een andere temperatuur.
- Begint als schatting (`src/thuis/bereik.js`): Enyaq 85, 77 kWh, snelweg 110 km/u volgens ev-database.org, 237 Wh/km bij -10 °C en 186 Wh/km bij 23 °C, daartussen een rechte lijn.
- Eigen metingen (`api/_lib/bereik.js`, `/api/thuis/bereik`): alles tussen twee laadbeurten is één meting, met gereden km, verbruikte accu en de temperatuur van de uren waarin de km-stand opliep. Minstens 25 km en 8%, anders is het met hele procenten te onnauwkeurig. Na een gat van 6 uur in de metingen begint een nieuw stuk.
- De lijn is een gewogen rechte lijn (verbruik tegen temperatuur) door de eigen ritten en vier steunpunten van de schatting, samen goed voor 600 km. Daarna wegen de eigen ritten zwaarder.
- Accustand: de Škoda-koppeling van Home Assistant 2026.12 maakt daar geen uurstatistiek van. De app haalt hem daarom uit de geschiedenis (10 dagen) en bewaart hem per uur in Redis (`accuHistorie` in `_lib/uren.js`). De splitsing van huis en auto gebruikt dezelfde stand.
- De km-stand per uur staat in de uurmetingen (`kmStand` in `uren:v1:*`). Temperatuur: Open-Meteo bij de woonplaats, bewaard per rit in Redis (`bereik:temp:v1`).
- Alles in de kaart geldt voor de laadlimiet (80% bijvoorbeeld), ook de grafiek; het bereik bij 100% staat er klein onder.
- De km-stand mag tijdens het laden nakomen: die telt dan nog bij de rit ervoor. Zonder bruikbare rit zegt de kaart hoeveel km er gemeten is en wat het langste stuk was (`stand`).
- De accubalk bovenaan rekent met dezelfde lijn (`useBereik.js`), bij de temperatuur van het vertrek, en zegt wat er na de eerstvolgende werkdag over is zonder te laden en met laden tot de limiet. Het bereik dat de auto zelf meldt staat er klein onder en is de terugval als de metingen of het weer ontbreken.
