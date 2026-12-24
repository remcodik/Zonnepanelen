// Verbruik per beurt (#huis/beurten): tik als je de vaatwasser of wasmachine aanzet, de app schat
// uit de slimme meter wat die beurt kostte. Eerder aangezet? Dan vul je de tijd achteraf in.
import { useState } from "react";
import { Icon, P } from "../icons.jsx";
import { nf, euro, time, nlDate, addDays } from "../format.js";
import { nlTs } from "../../../api/_lib/nltime.js";
import { perBeurt, MIN, STAP, DEFINITIEF, MAX_DUUR } from "../../../api/_lib/beurten.js";
import { APPARATEN, useBeurten, bewaar, verwijder, begin, klaarNu, lopend, duurVan, kosten } from "../beurten.js";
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
const WAAROM = {
  auto: "De auto laadde tegelijk. Dan is een beurt niet te zien.",
  samen: "Een ander genoteerd apparaat draaide tegelijk. De app kan ze niet uit elkaar houden.",
  gat: "De slimme meter of de zonnepanelen gaven in die tijd te weinig cijfers door.",
  zwaar: "Er stond nog iets zwaars aan, zoals de oven of de kookplaat.",
  raar: "Deze uitkomst past niet bij dit apparaat. Klopt de tijd?",
  onrustig: "Het verbruik van de rest van het huis schommelde te veel.",
};

const kostPerBeurt = (g, tariffs) => { const k = g.beurten.map((b) => kosten(b, tariffs)); return k.some((x) => x == null) ? null : mediaan(k); };

// Het uur ervoor, de beurt en het uur erna. Gekleurd = wat de app aan het apparaat toerekent.
function Beeld({ b }) {
  const { van, w, basis } = b.uit.beeld, max = Math.max(...w.map((x) => x || 0), 1);
  const H = 92, W = w.length * 6, y = (v) => H - (v / max) * H;
  const x0 = (b.start - van) / STAP * 6, x1 = (b.eind - van) / STAP * 6;
  const normaal = (i) => { const f = Math.min(1, Math.max(0, (i * 6 - x0) / (x1 - x0))); return basis[0] + (basis[1] - basis[0]) * f; };
  return (
    <figure className="bt-beeld">
      <span className="mute">Huisverbruik, piek {nf(max / 1000, 1)} kW</span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Huisverbruik rond de beurt, piek ${nf(max / 1000, 1)} kilowatt`}>
        {w.map((v, i) => {
          if (v == null) return null;
          const in_ = i * 6 + 6 > x0 && i * 6 < x1, n = in_ ? Math.min(v, normaal(i)) : v;
          return <g key={i}><rect x={i * 6 + 0.5} width="5" y={y(n)} height={H - y(n)} fill="var(--bar)" />{in_ && v > n && <rect x={i * 6 + 0.5} width="5" y={y(v)} height={y(n) - y(v)} fill={APPARATEN[b.app].kleur} />}</g>;
        })}
      </svg>
      <div className="bt-as"><span style={{ left: `${(x0 / W) * 100}%` }}>{time(b.start)}</span>{x1 <= W && <span style={{ left: `${(x1 / W) * 100}%` }}>{time(b.eind)}</span>}</div>
      <figcaption><span><i style={{ background: APPARATEN[b.app].kleur }} />{APPARATEN[b.app].naam.toLowerCase()}</span><span><i style={{ background: "var(--bar)" }} />rest van het huis</span></figcaption>
    </figure>
  );
}

function Formulier({ b, klaar, demo }) {
  const [app, setApp] = useState(b.app || "vaat");
  const [duur, setDuur] = useState(b.id ? Math.round((b.eind - b.start) / MIN) : duurVan(b.app || "vaat"));
  const s0 = b.start || Date.now() - duur * MIN;
  const [dag, setDag] = useState(nlDate(s0));
  const [tijd, setTijd] = useState(time(s0));
  const [fout, setFout] = useState(null);
  const [bezig, setBezig] = useState(false);
  const start = dag && tijd ? nlTs(dag, tijd) : null;
  const sla = async () => {
    setBezig(true); setFout(null);
    try { await bewaar({ ...b, app, start, eind: start + duur * MIN }); klaar(); } catch (e) { setFout(e.message); setBezig(false); }
  };
  return (
    <div className="bt-form">
      <div className="seg" role="group" aria-label="Apparaat" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {APPS.map((a) => <button key={a} aria-pressed={a === app} onClick={() => { setApp(a); if (!b.id) setDuur(duurVan(a)); }}>{APPARATEN[a].naam}</button>)}
      </div>
      <div className="bt-tijd">
        <label>Dag<input type="date" value={dag} min={addDays(nlDate(), -8)} max={addDays(nlDate(), 1)} onChange={(e) => setDag(e.target.value)} /></label>
        <label>Aangezet om<input type="time" value={tijd} onChange={(e) => setTijd(e.target.value)} /></label>
      </div>
      <Duur duur={duur} zet={setDuur} start={start} />
      {fout && <p className="rc-fout" role="alert">{fout}</p>}
      <div className="rc-weg">
        <button className="pill on" disabled={!start || bezig} onClick={sla}>{bezig ? "Bezig…" : "Bewaar"}</button>
        <button className="pill" onClick={klaar}>Annuleer</button>
      </div>
      {!demo && !b.id && <p className="note">Dit kan tot 8 dagen terug.</p>}
    </div>
  );
}

const Duur = ({ duur, zet, start }) => (
  <div className="bt-duur">
    <span>Duurt<small>{start ? `klaar rond ${time(start + duur * MIN)}` : ""}</small></span>
    <button aria-label="Kwartier korter" disabled={duur <= 15} onClick={() => zet(Math.max(15, duur - 15))}>−</button>
    <b className="num">{duurTxt(duur)}</b>
    <button aria-label="Kwartier langer" disabled={duur >= MAX_DUUR} onClick={() => zet(Math.min(MAX_DUUR, duur + 15))}>+</button>
  </div>
);

function Loopt({ b, say }) {
  const a = APPARATEN[b.app], straks = b.start > Date.now(), duur = Math.round((b.eind - b.start) / MIN);
  const doe = (p) => p.catch((e) => say(e.message));
  return (
    <div className="bt-loopt" style={{ "--bc": a.kleur }}>
      <div className="bt-kop"><Icon d={P[b.app]} size={22} /><span><b>{a.naam} {straks ? `begint ${wanneer(b.start)}` : "loopt"}</b><small>{straks ? "" : `Aangezet ${wanneer(b.start)}`}</small></span>
        {!straks && b.uit?.kwh != null && <span className="bt-kwh num">{k2(b.uit.kwh)} kWh<small>tot nu</small></span>}</div>
      <Duur duur={duur} start={b.start} zet={(m) => b.start + m * MIN > Date.now() ? doe(bewaar({ ...b, eind: b.start + m * MIN })) : say("Al voorbij die tijd. Is hij klaar? Tik op Hij is klaar.")} />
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
  const a = APPARATEN[b.app], u = b.uit, eur = kosten(b, tariffs);
  const wacht = !u?.compleet && Date.now() < b.eind + DEFINITIEF;
  const mis = u?.let?.length > 0;
  return (
    <div className="bt-rij">
      <button className="bt-kop" aria-expanded={open} onClick={onOpen}>
        <span style={{ color: a.kleur, display: "contents" }}><Icon d={P[b.app]} size={22} style={{ color: a.kleur }} /></span>
        <span><b>{a.naam}</b><small>{wanneer(b.start)}{mis && !wacht ? ", telt niet mee" : ""}</small></span>
        <span className={`bt-kwh num${mis || wacht ? " vaag" : ""}`}>{u?.kwh != null ? <>{k2(u.kwh)} kWh<small>{wacht ? "voorlopig" : euro(eur)}</small></> : <small>{wacht ? "wordt gemeten" : "niet gemeten"}</small>}</span>
      </button>
      {open && (wijzig ? <Formulier b={b} demo={demo} klaar={() => setWijzig(false)} /> : (
        <div className="bt-in">
          {u?.beeld && <Beeld b={b} />}
          {wacht && <p className="note">Rond {time(b.eind + DEFINITIEF)} staat de schatting vast. De app vergelijkt dan ook met het uur erna.</p>}
          {!wacht && !u && <p className="note">Er zijn nu geen meetcijfers van deze tijd.</p>}
          {u?.let?.map((x) => <p key={x} className="note"><b>{WAAROM[x]}</b></p>)}
          {u?.kwh != null && <p className="note">Geschat: {nf(Math.max(0, u.kwh - u.marge), 2)} tot {nf(u.kwh + u.marge, 2)} kWh{u.net != null && u.net < 0.95 ? `. Daarvan kwam ${Math.round((1 - u.net) * 100)}% van je eigen zon` : ""}.</p>}
          {fout && <p className="rc-fout" role="alert">{fout}</p>}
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
  const [nieuw, setNieuw] = useState(false);
  const [alle, setAlle] = useState(false);
  const tariffs = d.settings?.tariffs;
  if (!beurten) return <p className="note">{fout || "Laden…"}</p>;
  const nu = Date.now(), bezig = beurten.filter((b) => b.eind > nu), klaar = beurten.filter((b) => b.eind <= nu);
  const gem = APPS.map((app) => [app, perBeurt(beurten, app)]).filter(([, g]) => g);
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
        </div>
        {bezig.map((b) => <Loopt key={b.id} b={b} say={d.say} />)}
        {nieuw ? <Formulier b={{}} demo={demo} klaar={() => setNieuw(false)} /> : <button className="act-link bt-eerder" onClick={() => setNieuw(true)}>Eerder aangezet? Vul de tijd in ›</button>}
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
      {klaar.length > 0 && (
        <section className="card">
          <h2 className="h2b">Eerdere beurten</h2>
          {klaar.slice(0, alle ? undefined : 10).map((b) => <Rij key={b.id} b={b} tariffs={tariffs} demo={demo} open={open === b.id} onOpen={() => setOpen(open === b.id ? null : b.id)} />)}
          {!alle && klaar.length > 10 && <button className="kr-meer" onClick={() => setAlle(true)}>Alle {klaar.length} beurten ▾</button>}
        </section>
      )}
      <details className="va-uitleg">
        <summary>Hoe schat de app dit?</summary>
        <p className="note">Je slimme meter ziet alleen het hele huis. De app kijkt hoeveel je huis meer gebruikte dan in het uur ervoor en erna. Gaat er tegelijk iets anders aan, dan telt dat mee. Daarom is één beurt een schatting en wordt het beeld beter na een paar beurten. Laadt de auto tegelijk, dan lukt het niet.</p>
      </details>
    </div>
  );
}

// Regel op Huis en bij Inzicht > Verbruik.
export function BeurtRij({ d, go }) {
  const { beurten, demo } = useBeurten();
  const nu = Date.now(), loopt = beurten?.find((b) => b.start <= nu && b.eind > nu);
  const gem = beurten ? APPS.map((app) => [app, perBeurt(beurten, app)]).filter(([, g]) => g) : [];
  const tekst = loopt ? `${APPARATEN[loopt.app].naam} loopt, klaar rond ${time(loopt.eind)}`
    : gem.length ? `${demo ? "Voorbeeld: " : ""}${gem.map(([app, g]) => `${APPARATEN[app].kort} ${euro(kostPerBeurt(g, d.settings?.tariffs))}`).join(", ")}` : "Zie wat een beurt kost";
  return (
    <button className="rc-rij rc-huis" onClick={() => go("huis", "beurten")}>
      <span className="bt-ic"><Icon d={P.was} size={26} /></span>
      <span><b>Vaatwasser en was</b><small>{tekst}</small></span>
      <em>Open ›</em>
    </button>
  );
}
