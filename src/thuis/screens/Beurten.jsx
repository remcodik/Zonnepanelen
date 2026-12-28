// Apparaten meten (#huis/beurten): tik als je een apparaat aanzet, de app schat
// uit de slimme meter wat die beurt kostte. Eerder aangezet? Dan vul je de tijd achteraf in.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { nf, euro, time, nlDate, addDays } from "../format.js";
import { nlTs } from "../../../api/_lib/nltime.js";
import { perBeurt, perProef, MIN, STAP, DEFINITIEF, MAX_DUUR, VRIJ, isAltijd } from "../../../api/_lib/beurten.js";
import { APPARATEN, VENTILATIE, useBeurten, bewaar, verwijder, begin, beginProef, klaarNu, lopend, loopt, soort, duurVan, kortst, stapVan, kosten } from "../beurten.js";
import { tariffFor } from "../../calc.js";
import { mediaan } from "../../../api/_lib/verbruik.js";
import { Q } from "../viz.jsx";

const APPS = Object.keys(APPARATEN);
const k2 = (v) => nf(v, v < 1 ? 2 : 1);
const duurTxt = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} uur`;
const wanneer = (ts) => {
  const d = nlDate(ts), nu = nlDate();
  const dag = d === nu ? "vandaag" : d === addDays(nu, -1) ? "gisteren" : d === addDays(nu, 1) ? "morgen" : new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return `${dag} ${time(ts)}`;
};
const icoon = (b) => P[b.app] || (isAltijd(b.naam) ? P.ventilatie : P.nu);
// Alleen voor wat dag en nacht draait; zelfde rekensom als "Altijd aan" bij Inzicht.
const perJaar = (w, stroom) => (w == null || stroom == null ? null : w * 8.76 * stroom);
const uitVoor = (b) => b.eind + (b.app === "vrij" ? VRIJ.na : DEFINITIEF); // vanaf dan staat de uitkomst vast
const WAAROM = {
  auto: "De auto laadde tegelijk. Dan is een beurt niet te zien.",
  samen: "Een ander genoteerd apparaat draaide tegelijk. De app kan ze niet uit elkaar houden.",
  gat: "De slimme meter of de zonnepanelen gaven in die tijd te weinig cijfers door.",
  dicht: "Er zat te weinig rust tussen twee proeven. Wacht er minstens 2 minuten tussen.",
  zwaar: "Er stond nog iets zwaars aan, zoals de oven of de kookplaat.",
  raar: "Deze uitkomst past niet bij dit apparaat. Klopt de tijd?",
  onrustig: "Het verbruik van de rest van het huis schommelde te veel.",
};

const kostPerBeurt = (g, tariffs) => { const k = g.beurten.map((b) => kosten(b, tariffs)); return k.some((x) => x == null) ? null : mediaan(k); };

// Het uur ervoor, de beurt en het uur erna. Gekleurd = wat de app aan het apparaat toerekent.
function Beeld({ b }) {
  const { van, w, basis, stap = STAP } = b.uit.beeld, a = soort(b), max = Math.max(...w.map((x) => x || 0), 1);
  const H = 92, W = w.length * 6, y = (v) => H - (v / max) * H;
  const x0 = (b.start - van) / stap * 6, x1 = (b.eind - van) / stap * 6;
  const normaal = (i) => { const f = Math.min(1, Math.max(0, (i * 6 - x0) / (x1 - x0))); return basis[0] + (basis[1] - basis[0]) * f; };
  return (
    <figure className="bt-beeld">
      <span className="mute">Huisverbruik, piek {nf(max / 1000, 1)} kW</span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Huisverbruik rond de beurt, piek ${nf(max / 1000, 1)} kilowatt`}>
        {w.map((v, i) => {
          if (v == null) return null;
          const in_ = i * 6 + 6 > x0 && i * 6 < x1, n = in_ ? Math.min(v, normaal(i)) : v;
          return <g key={i}><rect x={i * 6 + 0.5} width="5" y={y(n)} height={H - y(n)} fill="var(--bar)" />{in_ && v > n && <rect x={i * 6 + 0.5} width="5" y={y(v)} height={y(n) - y(v)} fill={a.kleur} />}{in_ && v < normaal(i) && b.om && <rect x={i * 6 + 0.5} width="5" y={y(normaal(i))} height={y(v) - y(normaal(i))} fill={a.kleur} opacity=".45" />}</g>;
        })}
      </svg>
      <div className="bt-as"><span style={{ left: `${(x0 / W) * 100}%` }}>{time(b.start)}</span>{x1 <= W && <span style={{ left: `${(x1 / W) * 100}%` }}>{time(b.eind)}</span>}</div>
      <figcaption><span><i style={{ background: a.kleur, opacity: b.om ? 0.45 : 1 }} />{b.om ? `${a.naam} stond uit` : a.naam}</span><span><i style={{ background: "var(--bar)" }} />rest van het huis</span></figcaption>
    </figure>
  );
}

function Formulier({ b, klaar, demo }) {
  const vrij = b.app === "vrij";
  const [app, setApp] = useState(b.app || "vaat");
  const [naam, setNaam] = useState(b.naam || "");
  const [duur, setDuur] = useState(b.id ? Math.round((b.eind - b.start) / MIN) : duurVan(b.app || "vaat"));
  const s0 = b.start || Date.now() - duur * MIN;
  const [dag, setDag] = useState(nlDate(s0));
  const [tijd, setTijd] = useState(time(s0));
  const [fout, setFout] = useState(null);
  const [bezig, setBezig] = useState(false);
  const start = dag && tijd ? nlTs(dag, tijd) : null;
  const sla = async () => {
    setBezig(true); setFout(null);
    try { await bewaar({ ...b, app, naam, start, eind: start + duur * MIN }); klaar(); } catch (e) { setFout(e.message); setBezig(false); }
  };
  return (
    <div className="bt-form">
      {vrij ? <Naam naam={naam} zet={setNaam} /> : <div className="seg" role="group" aria-label="Apparaat" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(100px,1fr))" }}>
        {APPS.map((a) => <button key={a} aria-pressed={a === app} onClick={() => { setApp(a); if (!b.id) setDuur(duurVan(a)); }}>{APPARATEN[a].naam}</button>)}
      </div>}
      <div className="bt-tijd">
        <label>Dag<input type="date" value={dag} min={addDays(nlDate(), -8)} max={addDays(nlDate(), 1)} onChange={(e) => setDag(e.target.value)} /></label>
        <label>{b.om ? "Uitgezet om" : "Aangezet om"}<input type="time" value={tijd} onChange={(e) => setTijd(e.target.value)} /></label>
      </div>
      <Duur duur={duur} zet={setDuur} start={start} laagst={kortst(vrij ? "vrij" : app)} stap={vrij ? 1 : stapVan(app)} />
      {fout && <p className="rc-fout" role="alert">{fout}</p>}
      <div className="rc-weg">
        <button className="pill on" disabled={!start || bezig} onClick={sla}>{bezig ? "Bezig…" : "Bewaar"}</button>
        <button className="pill" onClick={klaar}>Annuleer</button>
      </div>
      {!demo && !b.id && <p className="note">Dit kan tot 8 dagen terug.</p>}
    </div>
  );
}

const Naam = ({ naam, zet }) => <div className="bt-tijd een"><label>Welk apparaat?<input value={naam} maxLength={30} placeholder="Bijv. koelkast of leeslamp" onChange={(e) => zet(e.target.value)} /></label></div>;

const Duur = ({ duur, zet, start, stap = 15, laagst = 5 }) => (
  <div className="bt-duur">
    <span>Duurt<small>{start ? `klaar rond ${time(start + duur * MIN)}` : ""}</small></span>
    <button aria-label={stap === 15 ? "Kwartier korter" : "Korter"} disabled={duur <= (stap < 15 ? laagst : 15)} onClick={() => zet(Math.max(stap < 15 ? laagst : 15, duur - stap))}>−</button>
    <b className="num">{stap < 15 && duur < 60 ? `${duur} min` : duurTxt(duur)}</b>
    <button aria-label={stap === 15 ? "Kwartier langer" : "Langer"} disabled={duur >= MAX_DUUR} onClick={() => zet(Math.min(MAX_DUUR, duur + stap))}>+</button>
  </div>
);

// Vrije meetproef: naam, gaat hij aan of juist uit, en hoe lang.
const inBeeld = (el) => el?.scrollIntoView({ block: "center", behavior: "smooth" }); // het formulier staat onder de tegels
// vast = een apparaat dat altijd draait: naam staat al ingevuld en hij gaat juist uit.
function ProefStart({ klaar, vast }) {
  const [naam, setNaam] = useState(vast?.naam || "");
  const [om, setOm] = useState(Boolean(vast));
  const [duur, setDuur] = useState(VRIJ.duur);
  const [fout, setFout] = useState(null);
  const start = () => beginProef(naam.trim(), om, duur).then(klaar).catch((e) => setFout(e.message));
  return (
    <div className="bt-form" ref={inBeeld}>
      <h3 className="h2b">{vast ? `${vast.naam} meten` : "Kort iets meten"}</h3>
      {vast ? <p className="note">Hij draait altijd. Trek de stekker er 2 minuten uit en doe hem er weer in. Doe dat 3 keer, met 2 minuten ertussen. Zet hem eerst op de stand waar hij meestal op staat.</p> : <><Naam naam={naam} zet={setNaam} />
      <div className="seg" role="group" aria-label="Aan of uit" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button aria-pressed={!om} onClick={() => setOm(false)}>Ik zet hem aan</button>
        <button aria-pressed={om} onClick={() => setOm(true)}>Ik zet hem uit</button>
      </div></>}
      <Duur duur={duur} zet={setDuur} start={Date.now()} stap={duur <= 5 ? 1 : 5} laagst={VRIJ.kort} />
      <p className="note">Verander van 5 minuten ervoor tot 5 minuten erna verder zo min mogelijk in huis. {vast ? "Laat hem na het meten altijd weer aan staan: hij voert vocht af." : om ? "Handig voor iets dat altijd aan staat. Een koelkast slaat zelf aan en af: draait hij net niet, dan zie je niets." : "Doe het liefst 3 keer 2 minuten, met 2 minuten rust ertussen: dat is betrouwbaarder dan één keer 15 minuten."}</p>
      {fout && <p className="rc-fout" role="alert">{fout}</p>}
      <div className="rc-weg">
        <button className="pill on" disabled={!naam.trim()} onClick={start}>{om ? "Hij is nu uit" : "Hij is nu aan"}</button>
        <button className="pill" onClick={klaar}>Annuleer</button>
      </div>
    </div>
  );
}

function ProefLoopt({ b, say }) {
  const a = soort(b), rest = Math.ceil((b.eind - Date.now()) / MIN), doe = (p) => p.catch((e) => say(e.message));
  return (
    <div className="bt-loopt" style={{ "--bc": a.kleur }}>
      <div className="bt-kop"><Icon d={icoon(b)} size={22} /><span><b>{b.naam} staat {b.om ? "uit" : "aan"}</b><small>Sinds {time(b.start)}</small></span>
        <span className="bt-kwh num">{rest > 0 ? `nog ${rest} min` : "tijd is om"}</span></div>
      <p className="note">{rest > 0 ? `Zet hem om ${time(b.eind)} weer ${b.om ? "aan" : "uit"} en tik dan hieronder.` : `Zet hem weer ${b.om ? "aan" : "uit"} en tik meteen hieronder.`}</p>
      <div className="rc-weg">
        <button className="pill on" disabled={Date.now() < b.start + VRIJ.kort * MIN} onClick={() => doe(klaarNu(b))}>Hij is weer {b.om ? "aan" : "uit"}</button>
        <button className="pill" onClick={() => doe(verwijder(b.id))}>Stop proef</button>
      </div>
    </div>
  );
}

// Uitkomst van een proef in woorden.
function ProefUitleg({ b, tariffs }) {
  const u = b.uit, stroom = tariffFor(tariffs, nlDate(b.start))?.stroom;
  if (u?.w == null) return null;
  if (u.let.includes("klein")) return <p className="note"><b>Te klein om te zien.</b> Je huis schommelde zelf ook. Alles onder ongeveer {nf(u.grens)} W viel nu weg.</p>;
  if (u.let.length) return null;
  return <p className="note">Geschat: {nf(Math.max(0, u.w - u.ruis))} tot {nf(u.w + u.ruis)} W{stroom != null ? `, ${euro((u.w / 1000) * stroom, u.w < 350 ? 3 : 2)} per uur dat hij zo draait` : ""}. {u.wissel ? "Hij sloeg tussendoor aan of af, dit is het gemiddelde. " : ""}{isAltijd(b.naam) ? (stroom != null ? `Altijd op deze stand is dat ongeveer ${euro(perJaar(Math.max(0, u.w), stroom), 0)} per jaar.` : "") : "Slaat hij zelf aan en af, zoals een koelkast, dan zegt dit niets over een hele dag."}</p>;
}

function Loopt({ b, say }) {
  const a = APPARATEN[b.app], straks = b.start > Date.now(), duur = Math.round((b.eind - b.start) / MIN);
  const doe = (p) => p.catch((e) => say(e.message));
  return (
    <div className="bt-loopt" style={{ "--bc": a.kleur }}>
      <div className="bt-kop"><Icon d={P[b.app]} size={22} /><span><b>{a.naam} {straks ? `begint ${wanneer(b.start)}` : "loopt"}</b><small>{straks ? "" : `Aangezet ${wanneer(b.start)}`}</small></span>
        {!straks && b.uit?.kwh != null && <span className="bt-kwh num">{k2(b.uit.kwh)} kWh<small>tot nu</small></span>}</div>
      <Duur duur={duur} start={b.start} laagst={kortst(b.app)} stap={stapVan(b.app)} zet={(m) => b.start + m * MIN > Date.now() ? doe(bewaar({ ...b, eind: b.start + m * MIN })) : say("Al voorbij die tijd. Is hij klaar? Tik op Hij is klaar.")} />
      <div className="rc-weg">
        {!straks && <button className="pill on" onClick={() => doe(klaarNu(b))}>Hij is klaar</button>}
        <button className="pill" onClick={() => doe(verwijder(b.id))}>Toch niet</button>
      </div>
    </div>
  );
}

function Rij({ b, tariffs, demo, open, onOpen }) {
  const [wijzig, setWijzig] = useState(false);
  const [zeker, setZeker] = useState(false);
  const [fout, setFout] = useState(null);
  const vrij = b.app === "vrij", a = soort(b), u = b.uit, eur = vrij ? null : kosten(b, tariffs);
  const wacht = !u?.compleet && Date.now() < uitVoor(b);
  const mis = u?.let?.length > 0;
  return (
    <div className="bt-rij">
      <button className="bt-kop" aria-expanded={open} onClick={onOpen}>
        <span style={{ color: a.kleur, display: "contents" }}><Icon d={icoon(b)} size={22} style={{ color: a.kleur }} /></span>
        <span><b>{a.naam}</b><small>{wanneer(b.start)}{vrij ? `, ${Math.round((b.eind - b.start) / MIN)} min ${b.om ? "uit" : "aan"}` : mis && !wacht ? ", telt niet mee" : ""}</small></span>
        <span className={`bt-kwh num${mis || wacht ? " vaag" : ""}`}>{vrij && u?.w != null && !(mis && !u.let.includes("klein")) ? (mis ? <small>te klein om te zien</small> : <>{nf(u.w)} W<small>geschat</small></>) : u?.kwh != null ? <>{k2(u.kwh)} kWh<small>{wacht ? "voorlopig" : euro(eur)}</small></> : <small>{wacht ? "wordt gemeten" : "niet gemeten"}</small>}</span>
      </button>
      {open && (wijzig ? <Formulier b={b} demo={demo} klaar={() => setWijzig(false)} /> : (
        <div className="bt-in">
          {u?.beeld && <Beeld b={b} />}
          {wacht && <p className="note">Rond {time(uitVoor(b))} staat de schatting vast. De app vergelijkt dan ook met {vrij ? "de 5 minuten" : "het uur"} erna.{vrij ? " Laat alles tot dan zoals het is." : ""}</p>}
          {vrij && <ProefUitleg b={b} tariffs={tariffs} />}
          {!wacht && !u && <p className="note">Er zijn nu geen meetcijfers van deze tijd.</p>}
          {u?.let?.filter((x) => x !== "klein").map((x) => <p key={x} className="note"><b>{WAAROM[x]}</b></p>)}
          {u?.kwh != null && <p className="note">Geschat: {nf(Math.max(0, u.kwh - u.marge), 2)} tot {nf(u.kwh + u.marge, 2)} kWh{u.net != null && u.net < 0.95 ? `. Daarvan kwam ${Math.round((1 - u.net) * 100)}% van je eigen zon` : ""}.</p>}
          {fout && <p className="rc-fout" role="alert">{fout}</p>}
          {vrij && !lopend("vrij") && <button className="pill" onClick={() => beginProef(b.naam, b.om, Math.round((b.eind - b.start) / MIN)).then(() => window.scrollTo({ top: 0, behavior: "smooth" })).catch((e) => setFout(e.message))}>Nog een keer: hij is nu {b.om ? "uit" : "aan"}</button>}
          <div className="rc-weg">
            <button className="pill" onClick={() => setWijzig(true)}>Tijd wijzigen</button>
            <button className={`pill${zeker ? " bt-weg" : ""}`} onClick={() => (zeker ? verwijder(b.id).catch((e) => setFout(e.message)) : setZeker(true))}>{zeker ? "Echt verwijderen?" : "Verwijder"}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Beurten({ d }) {
  const { beurten, demo, fout } = useBeurten();
  const [open, setOpen] = useState(null);
  const [nieuw, setNieuw] = useState(null); // 'eerder' | 'proef' | 'ventilatie'
  const [alle, setAlle] = useState(false);
  const tariffs = d.settings?.tariffs;
  if (!beurten) return <p className="note">{fout || "Laden…"}</p>;
  const nu = Date.now(), bezig = beurten.filter((b) => loopt(b, nu)), klaar = beurten.filter((b) => !loopt(b, nu));
  const gem = APPS.map((app) => [app, perBeurt(beurten, app)]).filter(([, g]) => g);
  const proeven = perProef(beurten), stroomNu = tariffFor(tariffs, nlDate())?.stroom;
  const start = (app) => begin(app).then(() => d.say(`${APPARATEN[app].naam} genoteerd om ${time(Date.now())}`)).catch((e) => d.say(e.message));
  const vrij = APPS.filter((app) => !lopend(app));
  return (
    <div className="bt">
      {demo && <div className="banner">Voorbeeld met nagebootste beurten. Met Home Assistant rekent de app met je eigen slimme meter.</div>}
      {fout && <div className="banner err">Nieuwe schattingen komen nu niet binnen: {fout}</div>}
      <section>
        <h2 className="hz-groot">Tik zodra je hem aanzet</h2>
        <div className="bt-start">
          {vrij.map((app) => <button key={app} style={{ "--bc": APPARATEN[app].kleur }} onClick={() => start(app)}><Icon d={P[app]} size={30} /><b>{APPARATEN[app].naam}</b><small>staat nu aan</small></button>)}
          {!lopend("vrij") && <button style={{ "--bc": VENTILATIE.kleur }} onClick={() => setNieuw("ventilatie")}><Icon d={P.ventilatie} size={30} /><b>{VENTILATIE.kort}</b><small>zet even uit</small></button>}
        </div>
        {bezig.map((b) => (b.open ? <ProefLoopt key={b.id} b={b} say={d.say} /> : <Loopt key={b.id} b={b} say={d.say} />))}
        {nieuw === "eerder" ? <Formulier b={{}} demo={demo} klaar={() => setNieuw(null)} /> : nieuw ? <ProefStart key={nieuw} vast={nieuw === "ventilatie" ? VENTILATIE : null} klaar={() => setNieuw(null)} /> : (
          <div className="bt-links">
            {!lopend("vrij") && <button className="act-link bt-eerder" onClick={() => setNieuw("proef")}>Iets anders kort meten ›</button>}
            <button className="act-link bt-eerder" onClick={() => setNieuw("eerder")}>Eerder aangezet? Vul de tijd in ›</button>
          </div>
        )}
      </section>
      {gem.length > 0 && (
        <section className="card va">
          <h2 className="h2b">Wat een beurt meestal kost</h2>
          <div className="grid2">
            {gem.map(([app, g]) => (
              <div key={app} className="va-groot">
                <span><i style={{ background: APPARATEN[app].kleur }} />{APPARATEN[app].naam}</span>
                <b className="num">{euro(kostPerBeurt(g, tariffs))}</b>
                <span className="mute">{k2(g.kwh)} kWh{g.n > 1 ? `, ${g.n} beurten` : ", 1 beurt"}</span>
                {g.n > 1 && <span className="mute">van {k2(g.laag)} tot {k2(g.hoog)}</span>}
                <Q q={demo ? "demo" : "geschat"} />
              </div>
            ))}
          </div>
        </section>
      )}
      {proeven.length > 0 && (
        <section className="card va">
          <h2 className="h2b">Kort gemeten</h2>
          <div>{proeven.map((x) => <div key={x.naam} className="va-rij"><span>{x.naam}<small className="bt-n">{x.n + x.klein} {x.n + x.klein === 1 ? "meting" : "metingen"}{x.n + x.klein < VRIJ.keer ? `, nog onzeker: doe er ${VRIJ.keer - x.n - x.klein} bij` : ""}{x.w != null && stroomNu != null && isAltijd(x.naam) ? `, dag en nacht ${euro(perJaar(x.w, stroomNu), 0)} per jaar` : ""}</small></span><b className="num">{x.w == null ? <small>te klein</small> : `${nf(x.w)} W`}</b><Q q={demo ? "demo" : "geschat"} /></div>)}</div>
        </section>
      )}
      {klaar.length > 0 && (
        <section className="card">
          <h2 className="h2b">Eerder gemeten</h2>
          {klaar.slice(0, alle ? undefined : 10).map((b) => <Rij key={b.id} b={b} tariffs={tariffs} demo={demo} open={open === b.id} onOpen={() => setOpen(open === b.id ? null : b.id)} />)}
          {!alle && klaar.length > 10 && <button className="kr-meer" onClick={() => setAlle(true)}>Alle {klaar.length} metingen ▾</button>}
        </section>
      )}
      <details className="va-uitleg">
        <summary>Hoe schat de app dit?</summary>
        <p className="note">Je slimme meter ziet alleen het hele huis. De app kijkt hoeveel je huis meer gebruikte dan in het uur ervoor en erna. Gaat er tegelijk iets anders aan, dan telt dat mee. Daarom is één beurt een schatting en wordt het beeld beter na een paar beurten. Laadt de auto tegelijk, dan lukt het niet. Bij een korte meting vergelijkt hij met de 5 minuten ervoor en erna.</p>
      </details>
    </div>
  );
}

// Regel op Huis en bij Inzicht > Stroom.
// Eén regel over wat er loopt of wat een beurt kost.
export function useBeurtTekst(d, apps = APPS) {
  const { beurten, demo } = useBeurten();
  const nu = Date.now(), bezig = beurten?.find((b) => b.start <= nu && loopt(b, nu) && (b.open || apps.includes(b.app)));
  const gem = beurten ? apps.map((app) => [app, perBeurt(beurten, app)]).filter(([, g]) => g) : [];
  return bezig ? (bezig.open ? `${bezig.naam} meten tot ${time(bezig.eind)}` : `${soort(bezig).naam} loopt, klaar rond ${time(bezig.eind)}`)
    : gem.length ? `${demo ? "Voorbeeld: " : ""}${gem.map(([app, g]) => `${APPARATEN[app].kort} ${euro(kostPerBeurt(g, d.settings?.tariffs))}`).join(", ")}` : null;
}

export function BeurtRij({ d, go }) {
  const tekst = useBeurtTekst(d) || "Zie wat een beurt kost";
  return (
    <button className="rc-rij rc-huis" onClick={() => go("huis", "beurten")}>
      <span className="bt-ic"><Icon d={P.was} size={26} /></span>
      <span><b>Apparaten meten</b><small>{tekst}</small></span>
      <em>Open ›</em>
    </button>
  );
}
