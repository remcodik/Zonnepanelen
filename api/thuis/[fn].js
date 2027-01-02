// Eén serverless functie voor de Thuis-app (Vercel Hobby staat max. 12 functies toe):
//   /api/thuis/auth    GET status · POST {password} inloggen · DELETE uitloggen
//   /api/thuis/state   live toestand uit Home Assistant (of { mode: 'demo' })
//   /api/thuis/service iets schakelen in Home Assistant (alleen ingelogd)
//   /api/thuis/travel  rijtijd per werkdag (Google Routes)
//   /api/thuis/places  bestemming-suggesties (Google Places)
//   /api/thuis/scenes  eigen lichtscènes (opslaan alleen ingelogd)
//   /api/thuis/check   aansluit-checklist + entity-namen koppelen
//   /api/thuis/week    werkweek op de server (voor wekker en HA)
//   /api/thuis/wake    wektijd als tekst voor de iPhone-opdracht
//   /api/thuis/klok    wekkers die echt aan staan in Klok (iPhone-opdracht stuurt ze)
//   /api/thuis/sessions laadsessies (voorbeeld, import of later HA)
//   /api/thuis/deurbel  aanbellen en beweging van de afgelopen 7 dagen (alleen ingelogd)
//   /api/thuis/dynamisch vast vs dynamisch contract per maand (schaduwberekening)
//   /api/thuis/leren   verbruik per apparaat afgeleid uit de sprong in woningverbruik
//   /api/thuis/widget  alle widgetcijfers (ingelogd of ?t=widgetsleutel)
//   /api/thuis/afval   afvalkalender Lingewaard (volgende ophaaldag)
//   /api/thuis/agenda  komende afspraken uit Google Agenda (alleen ingelogd)
//   /api/thuis/knoppen eigen knoppen + welke acties op Nu staan
//   /api/thuis/dag     vermogen van vandaag per 5 minuten (zon, net, auto) uit Home Assistant
//   /api/thuis/verbruik verbruik per dag en uur, gesplitst in huis en auto (plus gas)
//   /api/thuis/laadsnelheid hoe snel de auto bij de laatste laadbeurt laadde (voor het laadadvies)
//   /api/thuis/bereik  gemeten km per % accu bij de buitentemperatuur, plus de temperatuur nu en morgen
//   /api/thuis/doelen eigen verbruiksdoelen voor huis, altijd aan en gas (opslaan alleen ingelogd)
//   /api/thuis/jaarnota afname en teruglevering van de jaarafrekening 2026 (opslaan alleen ingelogd)
//   /api/thuis/notities wat er aan de verwarming veranderd is, voor de gasgrafiek (alleen ingelogd)
//   /api/thuis/gasperiodes gas over meerdere dagen uit een andere app, voor de vergelijking voor en na (alleen ingelogd)
//   /api/thuis/roomba  op welke dagen de Roomba deze week al zoog
//   /api/thuis/herinneringen open herinneringen uit HA, en afvinken (alleen ingelogd)
//   /api/thuis/recepten eigen recepten, plus wat de iPhone deelt
//   /api/thuis/boodschappen boodschappenlijst uit HA: zien, toevoegen, afvinken, verwijderen (alleen ingelogd)
//   /api/thuis/beurten verbruik per beurt van vaatwasser en wasmachine (noteren alleen ingelogd)
//   /api/thuis/stekker welk apparaat in de meetstekker zit en wat het gebruikte (alleen ingelogd)
//   /api/thuis/regels  een slimme regel vandaag overslaan (alleen ingelogd)
//   /api/thuis/zon     alleen zonnecijfers, openbaar (Claude-widgets op de iPhone)
import { sendError, HttpError } from '../_lib/enphase.js';
import { loginRequired, isAuthed, login, logout } from '../_lib/auth.js';
import state from '../_lib/thuis/state.js';
import service from '../_lib/thuis/service.js';
import travel from '../_lib/thuis/travel.js';
import places from '../_lib/thuis/places.js';
import scenes from '../_lib/thuis/scenes.js';
import check from '../_lib/thuis/check.js';
import week from '../_lib/thuis/week.js';
import wake from '../_lib/thuis/wake.js';
import klok from '../_lib/thuis/klok.js';
import sessions from '../_lib/thuis/sessions.js';
import deurbel from '../_lib/thuis/deurbel.js';
import dynamisch from '../_lib/thuis/dynamisch.js';
import leren from '../_lib/thuis/leren.js';
import widget, { zonPublic } from '../_lib/thuis/widget.js';
import afval from '../_lib/thuis/afval.js';
import agenda from '../_lib/thuis/agenda.js';
import knoppen from '../_lib/thuis/knoppen.js';
import dag from '../_lib/thuis/dag.js';
import verbruik from '../_lib/thuis/verbruik.js';
import bereik from '../_lib/thuis/bereik.js';
import laadsnelheid from '../_lib/thuis/laadsnelheid.js';
import doelen from '../_lib/thuis/doelen.js';
import jaarnota from '../_lib/thuis/jaarnota.js';
import notities from '../_lib/thuis/notities.js';
import gasperiodes from '../_lib/thuis/gasperiodes.js';
import roomba from '../_lib/thuis/roomba.js';
import recepten from '../_lib/thuis/recepten.js';
import boodschappen from '../_lib/thuis/boodschappen.js';
import beurten from '../_lib/thuis/beurten.js';
import stekker from '../_lib/thuis/stekker.js';
import regels from '../_lib/thuis/regels.js';
import herinneringen from '../_lib/thuis/herinneringen.js';

async function auth(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.status(200).json({ required: loginRequired(), ok: isAuthed(req) });
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      await login(req, res, body.password);
      return res.status(200).json({ required: true, ok: true });
    }
    if (req.method === 'DELETE') {
      logout(res);
      return res.status(200).json({ required: loginRequired(), ok: false });
    }
    throw new HttpError(405, 'Alleen GET, POST of DELETE');
  } catch (err) {
    return sendError(res, err);
  }
}

const ROUTES = { auth, state, service, travel, places, scenes, check, week, wake, klok, sessions, deurbel, dynamisch, leren, widget, afval, agenda, knoppen, dag, verbruik, laadsnelheid, bereik, doelen, jaarnota, notities, gasperiodes, roomba, recepten, boodschappen, herinneringen, beurten, stekker, regels, zon: zonPublic };

// Home Assistant via Funnel kan 25 s nodig hebben om te verbinden.
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const fn = ROUTES[String(req.query?.fn || '')];
  if (!fn) return res.status(404).json({ error: 'Onbekend' });
  return fn(req, res);
}
