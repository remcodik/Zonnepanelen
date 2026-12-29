import { WOORD } from "./weer.js";

// Weericoontje in lijnstijl, in de kleur van de tekst ernaast.
const WOLK = "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11.1 3.5 3.5 0 0 0 7 18z";
const HOOG = "M7 14.5h10a3.7 3.7 0 0 0 .5-7.35A5.6 5.6 0 0 0 6.7 8 3.3 3.3 0 0 0 7 14.5z";
const KLEIN = "M9.5 19h8a3.3 3.3 0 0 0 .5-6.55 4.8 4.8 0 0 0-9.2.75A2.95 2.95 0 0 0 9.5 19z";
const PAD = {
  zon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  maan: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z",
  half: `${KLEIN}M5.6 11.7a3.6 3.6 0 1 1 5.9-3.6M8 1.8v1.4M1.8 8h1.4M3.6 3.6l1 1M12.4 3.6l-1 1`,
  halfmaan: `${KLEIN}M5.2 13.2A5.2 5.2 0 0 1 7.3 3.5a4.6 4.6 0 0 0 3.5 5`,
  wolk: WOLK,
  mist: "M4 8h16M6 12h12M4 16h16",
  regen: `${HOOG}M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3`,
  sneeuw: `${HOOG}M8 18.5v.01M12 18.5v.01M16 18.5v.01M10 21.5v.01M14 21.5v.01`,
  onweer: `${HOOG}M12.5 14.5l-2.5 3.5h3.5l-2 3.5`,
};
export default function WeerIco({ soort }) {
  return PAD[soort] ? <svg className="weer-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={soort === "sneeuw" ? 2 : 1.8} strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={WOORD[soort]}><path d={PAD[soort]} /></svg> : null;
}
