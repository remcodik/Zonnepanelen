// Inzicht > Gas: per dag, week en maand in m³ en euro, per uur, en tegen de buitentemperatuur.
// Bron: de gasteller achter de slimme meter, via de uurstatistieken van Home Assistant.
import { useMemo, useState } from "react";
import { nf, euro, hh, nlDate, nlHour, sinds } from "../format.js";
import { tariffFor } from "../../calc.js";
import { periodes, som, stooklijn, gasBijWeer, gasKosten, gasPerVak } from "../verbruik.js";
import { DeltaChip } from "../viz.jsx";
import { useDoelen } from "../doelen.js";
import { Gloei, Staven, Uren, Verloop } from "../grafiek.jsx";
import { Cijfer, Lijnen, Tegen, zonderLeegBegin } from "./HuisAuto.jsx";
import Doelen from "./Doelen.jsx";
import Notities, { Notitie } from "./Notities.jsx";
import VoorNa from "./VoorNa.jsx";
import { useNotities } from "../notities.js";
import { useVoorNa } from "../gasperiodes.js";
import { lijnBij, NA_MIN } from "../../../api/_lib/voorna.js";
import { GAS_MIN, warmDeel } from "../../../api/_lib/doelen.js";
import { hoortBij } from "../../../api/_lib/notities.js";
import Uitklap from "./Uitklap.jsx";

const SOORT = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"]];
const TOEN = { week: "dan de week ervoor", maand: "dan de maand ervoor" };
const DELEN = [["Nacht", "23 tot 6 uur", (h) => h >= 23 || h < 6], ["Ochtend", "6 tot 10 uur", (h) => h >= 6 && h < 10], ["Overdag", "10 tot 17 uur", (h) => h >= 10 && h < 17], ["Avond", "17 tot 23 uur", (h) => h >= 17 && h < 23]];
const m3 = (v, dec = 1) => `${nf(v, dec)} m³`;
const graad = (t) => `${nf(t, Math.abs(t) < 10 ? 1 : 0)} °C`;

function PerUur({ g, dag, prijs, notities }) {
  const [uur, setUur] = useState(null);
  const vakken = useMemo(() => {
    const by = new Map(g.uren.filter(([t]) => nlDate(t) === dag).map(([t, v]) => [nlHour(t), v]));
    return by.size ? Array.from({ length: 24 }, (_, i) => ({ k: i, v: by.get(i) ?? 0, norm: g.profiel?.[i], leeg: !by.has(i), merk: notities.some((n) => n.tijd && Number(n.tijd.slice(0, 2)) === i) })) : null;
  }, [g, dag, notities]);
  if (!vakken) return null;
  const s = vakken[uur] || vakken.reduce((a, b) => (b.v > a.v ? b : a));
  const wat = (x) => (x.leeg ? "niet gemeten" : m3(x.v, 2));
  const fmt = (x) => `${hh(x.k)} tot ${hh(x.k + 1)} uur: ${wat(x)}${x.norm ? `, normaal ${nf(x.norm, 2)}` : ""}`;
  return (
    <div className="va-uur">
      <div className="va-regel"><span>{uur == null ? "Piek, " : ""}{hh(s.k)} tot {hh(s.k + 1)} uur</span>{prijs != null && !s.leeg && <b className="num">{euro(s.v * prijs)}</b>}{s.norm > 0 && <small>normaal {nf(s.norm, 2)}</small>}</div>
      <Uren label="Gas per uur" vakken={vakken} sel={s} onKies={setUur} fmt={fmt} bel={wat} eenheid="m³" />
      {s.norm > 0 && <div className="va-legenda"><span><i className="normaal-k" />normaal op dat uur</span></div>}
    </div>
  );
}

const kortDag = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" }).replace(".", "");

// Met een notitie: de lijn van voor die dag blijft staan, zodat je ziet of nieuwe dagen eronder vallen. Na 14 hele dagen komt de
// lijn van erna erbij, met dezelfde rekenwijze als Voor en na. Zonder notitie: één lijn door al je stookdagen.
function Weer({ g, lijn, demo, vn, ww }) {
  const pts = g.dagen.filter((d) => d.vol && d.temp != null).slice(-180).map((d) => ({ t: d.temp, g: d.m3, date: d.date }));
  const n = pts.filter((p) => p.t < 15).length, { r, op } = vn || {}, sinds = op && kortDag(op);
  // Overgenomen metingen over meerdere dagen: één open rondje op het gemiddelde.
  const blok = r && !r.voorKort ? r.punten.filter((p) => !p.dag).map((p) => ({ t: p.temp, g: p.m3 / p.n, van: p.van, tot: p.tot })) : [], alle = [...pts, ...blok];
  const t0 = Math.min(0, ...alle.map((p) => p.t)) - 1, t1 = Math.max(15, ...alle.map((p) => p.t)) + 1, gm = Math.max(1, ...alle.map((p) => p.g)) * 1.08;
  const X = (t) => (28 + ((t - t0) / (t1 - t0)) * 286).toFixed(1), Y = (v) => (150 - (Math.max(0, v) / gm) * 140).toFixed(1);
  const voor = r && !r.voorKort ? lijnBij(r.voor.m3, ww) : null, na = voor && r.pct != null ? lijnBij(r.na.m3, ww) : null;
  // Alleen het stuk dat binnen de grafiek valt.
  const pad = (f) => Array.from({ length: 101 }, (_, i) => t0 + ((t1 - t0) * i) / 100).filter((t) => f(t) >= 0 && f(t) <= gm).map((t, i) => `${i ? "L" : "M"}${X(t)} ${Y(f(t))}`).join("");
  // Het vlak onder de oude lijn: elke dag daarin is zuiniger dan eerst bij hetzelfde weer.
  const vlak = voor && `M${X(t0)} 150${Array.from({ length: 101 }, (_, i) => t0 + ((t1 - t0) * i) / 100).map((t) => `L${X(t)} ${Y(Math.min(gm, voor(t)))}`).join("")}V150Z`;
  const erna = voor ? pts.filter((p) => p.date > op && p.t < 15) : [], onder = erna.filter((p) => p.g < voor(p.t)).length;
  const graden = lijn ? `Elke graad kouder kost ${m3(-lijn.a, 2)} per dag` : null, pct = na ? Math.round(r.pct) : null;
  const sub = na ? (pct === 0 ? `Lijn ligt even hoog als vóór ${sinds}` : `Lijn ligt ${Math.abs(pct)}% ${pct < 0 ? "lager" : "hoger"} dan vóór ${sinds}${r.zeker ? "" : ", kan toeval zijn"}`)
    : voor ? (erna.length ? `Na ${sinds}: ${onder} van ${erna.length} ${erna.length === 1 ? "dag" : "dagen"} onder de lijn` : `Nog geen hele dag gemeten na ${sinds}`)
      : graden || (n < 8 ? `Nog ${8 - n} koude ${8 - n === 1 ? "dag" : "dagen"} meten voor het verband` : "Nog te weinig verschil in temperatuur");
  return (
    <Uitklap titel="Gas en buitentemperatuur" open stil sub={`${sub}${demo ? " · voorbeeld" : ""}`}>
      {pts.length > 0 && (
        <svg className="gw gf-svg" viewBox="0 0 318 172" role="img" aria-label={`Gas per dag tegen buitentemperatuur. ${sub}`}>
          <Verloop id="gw" w={318} h={150} />
          {voor && <><path fill="url(#gw-v)" d={vlak} /><path className="voor" d={pad(voor)} /></>}
          <path className="maat" d="M28 150 H316" />
          {pts.map((p) => <circle key={p.date} className={voor && p.date <= op ? "oud" : ""} cx={X(p.t)} cy={Y(p.g)} r={pts.length > 40 ? 3.5 : 5}><title>{`${p.date}: ${graad(p.t)}, ${m3(p.g)}`}</title></circle>)}
          {blok.map((p) => <circle key={p.van} className="blok" cx={X(p.t)} cy={Y(p.g)} r="5"><title>{`${kortDag(p.van)} t/m ${kortDag(p.tot)}: gemiddeld ${graad(p.t)}, ${m3(p.g)} per dag`}</title></circle>)}
          {voor ? <text className="nm" x="36" y="142">zuiniger dan vóór {sinds}</text> : lijn && <Gloei id="gw" dun d={pad((t) => lijn.a * t + lijn.b)} />}
          {na && <Gloei id="gw" dun d={pad(na)} />}
          <g fontSize="11" style={{ fill: "var(--mute)" }}>
            <text x="24" y="16" textAnchor="end">{nf(gm)}</text><text x="24" y="153" textAnchor="end">0</text>
            <text x="28" y="167">{nf(t0)} °C</text><text x="316" y="167" textAnchor="end">{nf(t1)} °C</text>
          </g>
        </svg>
      )}
      {voor && <div className="va-lijnen"><span><i className="gw-stip oud" />dag vóór {sinds}</span><span><i className="gw-stip" />dag sinds {sinds}</span>{na && <span><s className="gas" />gemiddeld sinds {sinds}</span>}</div>}
      <details className="va-uitleg"><summary>Uitleg</summary>
        <p className="note">Elke stip is een hele dag: omhoog is meer gas in m³, naar rechts is warmer buiten. {blok.length > 0 && "Een open rondje is het gemiddelde van meerdere dagen uit een andere app. "}De temperatuur komt van Open-Meteo.</p>
        {voor ? <>
          <p className="note">De dunne lijn is wat je vóór {sinds} bij elke temperatuur gebruikte. Die blijft staan. Liggen de nieuwe stippen er meestal onder, in het gekleurde vlak, dan stook je zuiniger, los van het weer. Eén dag zegt weinig. De dag van de wijziging is grijs en telt niet mee.</p>
          <p className="note">{na ? "De gekleurde lijn is je verbruik erna. " : `Na ${NA_MIN} hele dagen komt er een gekleurde lijn bij: je verbruik erna. `}De lijnen rekenen net als Voor en na, ook met wat je uit een andere app overnam. Daar kies je ook de dag van de wijziging.</p>
        </> : <p className="note">{op ? `Er zijn nog te weinig dagen van vóór ${sinds} om te laten zien of je lijn zakt.` : "De lijn is je gemiddelde over alle dagen. Zet je bij Wat je hebt veranderd een notitie, dan zie je hier het verschil met ervoor."}</p>}
      </details>
    </Uitklap>
  );
}

function Wanneer({ g, demo, ww, zomer }) {
  if (!g.profiel) return null;
  const delen = DELEN.map(([naam, uur, f]) => ({ naam, uur, v: g.profiel.reduce((n, x, h) => n + (f(h) ? x : 0), 0) }));
  const totaal = som(delen, (x) => x.v), top = delen.reduce((a, b) => (b.v > a.v ? b : a));
  if (!(totaal > 0)) return null;
  const split = !demo && zomer != null && g.dagen.filter((d) => d.vol && d.temp != null).length >= GAS_MIN, warm = Math.round(ww * 100);
  const pct = (x) => Math.round((x.v / totaal) * 100), n = Math.min(28, g.dagen.filter((d) => d.vol).length);
  return (
    <Uitklap titel="Wanneer je gas gebruikt" open stil sub={`Het meest ${top.naam === "Overdag" ? "overdag" : `in de ${top.naam.toLowerCase()}`}: ${pct(top)}%${demo ? " · voorbeeld" : ""}`}>
      <div className="va-delen">
        {delen.map((x) => (
          <div key={x.naam}>
            <span>{x.naam}<small>{x.uur}</small></span>
            <span className="baan"><i style={{ width: `${(x.v / top.v) * 100}%` }} /></span>
            <b className="num">{pct(x)}%<small>{m3(x.v)}</small></b>
          </div>
        ))}
      </div>
      {split && <div className="va-regel va-split"><span>Verwarming <b className="num">± {100 - warm}%</b></span><span>Warm water <b className="num">± {warm}%</b></span></div>}
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">Gemiddelde dag over {demo ? "28 dagen" : n === 1 ? "één gemeten dag" : `${n} gemeten dagen`}. De meter ziet alleen het totaal. {split ? `De verdeling gaat over een heel jaar met normaal weer. Warm water is ${nf(zomer, 1)} m³ in juli keer twaalf: ${m3(zomer * 12, 0)} per jaar, de rest is verwarming. In de winter is het water kouder, dus warm water kan iets meer zijn.` : "Vul bij Doel wijzigen je gas in juli in, dan zie je hier hoeveel naar verwarming en naar warm water gaat."}</p></details>
    </Uitklap>
  );
}

const GEEN = [];
function Overzicht({ g, tariffs, lijn, demo, nt, lijst, vn, ww }) {
  const [soort, setSoort] = useState("dag");
  const [kies, setKies] = useState(null);
  const { doel, gem: cbs } = useDoelen();
  const vakken = useMemo(() => zonderLeegBegin(periodes(g.dagen.map((d) => ({ ...d, huis: d.m3, auto: 0 })), soort))
    .map((x) => ({ ...x, notities: lijst.filter((n) => n.date >= x.van && n.date <= x.tot) }))
    .map((x) => ({ ...x, merk: x.notities.length > 0, oud: x.tot < vn?.op, norm: soort === "dag" && x.list[0]?.vol ? gasBijWeer(lijn, x.list[0]) : null, doel: gasPerVak(x, soort, doel?.gas, ww), gem: gasPerVak(x, soort, cbs?.gas) })), [g, soort, lijn, doel, cbs, lijst, ww, vn?.op]);
  const met = vakken.filter((x) => x.dagen), vandaag = nlDate();
  const sel = met.find((x) => x.k === kies) || (soort === "dag" ? met.findLast((x) => !x.loopt && x.list[0].vol) : null) || met.at(-1);
  const vol = g.dagen.filter((d) => d.vol).slice(-7), n = vol.length, gem = n ? som(vol, (d) => d.m3) / n : null;
  const kost = gasKosten(vol, tariffs), prijs = tariffFor(tariffs, vandaag)?.gas ?? null;
  const nu = g.dagen.find((d) => d.date === vandaag);
  const knop = <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>{SOORT.map(([k, l]) => <button key={k} aria-pressed={k === soort} onClick={() => { setSoort(k); setKies(null); }}>{l}</button>)}</div>;
  // Tik op een notitie: de kleinste periode waarin die dag gemeten is.
  const toon = (n) => {
    for (const [s] of SOORT) {
      const x = periodes(g.dagen, s).find((p) => n.date >= p.van && n.date <= p.tot && p.dagen);
      if (x) { setSoort(s); setKies(x.k); return; }
    }
  };
  const blok = <><Notities nt={nt} toon={toon} soort="gas" />{!demo && <VoorNa vn={vn} notities={lijst} prijs={prijs} eigen={doel?.warm != null} />}</>;
  if (!sel) return <><section className="card va">{knop}<p className="note">In deze periode is geen gas gemeten.</p></section>{blok}</>;

  // Een dag tegen wat bij dit weer hoort (anders tegen het gemiddelde), een week of maand tegen de vorige. Alleen hele dagen.
  const perDag = (list) => { const l = list.filter((d) => d.vol); return l.length ? som(l, (d) => d.m3) / l.length : null; };
  const vorige = vakken[vakken.indexOf(sel) - 1]?.list || [], dag = soort === "dag" ? sel.list[0] : null;
  const toen = dag ? sel.norm ?? (n >= 3 ? gem : null) : perDag(vorige), eigen = perDag(sel.list);
  const pct = eigen != null && toen ? Math.round(((eigen - toen) / toen) * 100) : null;
  const waarmee = dag ? (sel.norm != null ? "dan normaal bij dit weer" : "dan je gemiddelde") : `per dag ${TOEN[soort]}`;
  const stand = dag ? (!sel.loopt && !dag.vol ? `, ${dag.uren} uur gemeten` : "") : sel.loopt ? ", tot nu" : "";
  const selKost = gasKosten(sel.list, tariffs);
  const fmt = (x) => (x.dagen ? `${x.naam}: ${m3(x.huis)}` : `${x.naam}: niet gemeten`);
  return (
    <>
    <section className="card va">
      <div className="va-kop">
        {n > 0 ? <Cijfer naam="Per dag" v={nf(gem, 1)} eenheid="m³" sub={kost == null ? "tarief ontbreekt" : euro(kost / n)} />
          : nu && <Cijfer naam="Vandaag" v={nf(nu.m3, 1)} eenheid="m³" sub={prijs == null ? "tarief ontbreekt" : euro(nu.m3 * prijs)} />}
        <div className="va-naast">
          {n > 0 && nu && <p><span>Vandaag</span><b className="num">{m3(nu.m3)}</b><small>{prijs == null ? "" : euro(nu.m3 * prijs)}</small></p>}
          {prijs != null && <p><span>Prijs</span><b className="num">{euro(prijs)}</b><small>per m³</small></p>}
        </div>
      </div>
      {knop}
      <Staven vakken={doel?.gas ? vakken.map((x) => ({ ...x, norm: null })) : vakken} sel={sel.k} onKies={setKies} hoogte={226} groep={`Gas per ${soort}`} fmt={fmt} bel={(x) => m3(x.huis)} eenheid="m³" />
      <Lijnen doel={doel?.gas} fmt={(x) => `${nf(x)} per jaar`} />
      <div className="va-keus">
        <div className="va-regel"><span className="va-naam">{sel.naam}{stand}</span><b className="num groot">{selKost == null ? m3(sel.huis) : euro(selKost)}</b></div>
        {(pct != null || dag?.temp != null) && <div className="va-verschil">{pct != null && (pct === 0 ? <span>Evenveel {waarmee.replace("dan", "als")}</span> : <><DeltaChip pct={pct} /><span>{waarmee}</span></>)}{dag?.temp != null && <span style={{ marginLeft: "auto" }}>{graad(dag.temp)} buiten</span>}</div>}
        {(!dag || (!sel.loopt && dag.vol)) && <Tegen v={sel.huis} doel={sel.doel} gem={sel.gem} fmt={m3} />}
        {sel.notities.map((n) => <div className="nt-bij" key={n.id}><Notitie n={n} /></div>)}
      </div>
      {dag && <PerUur key={sel.k} g={g} dag={sel.k} prijs={tariffFor(tariffs, sel.k)?.gas ?? null} notities={sel.notities} />}
      <details className="va-uitleg">
        <summary>Uitleg</summary>
        <p className="note">Per dag is het gemiddelde over de laatste {n === 1 ? "hele dag" : `${n || 7} hele dagen`}. De bedragen zijn m³ keer je gastarief, zonder vaste kosten.</p>
        {cbs && <p className="note">Doel en gemiddelde gaan mee met het weer: op een koude dag mag er meer gas door dan op een zachte. Gemiddeld is een huishouden van één persoon, {cbs.naam}: {nf(cbs.gas)} m³ per jaar bij normaal weer (CBS, 2025). Je woning kies je bij Doel wijzigen.</p>}
        <p className="note">{doel?.gas ? "" : lijn ? "Het streepje op een dag is wat je bij die buitentemperatuur normaal gebruikt, uit je eigen stookdagen. " : "Na ongeveer 8 koude dagen met verschil in temperatuur komt er een streepje bij: wat je normaal gebruikt bij dat weer. "}Per uur is het zachte vlak je gemiddelde op dat uur.</p>
        {lijst.length > 0 && <p className="note">Een staande lijn met een bolletje is een notitie: vanaf daar is er iets veranderd. De dag zelf is half oud, half nieuw. Bij twee wijzigingen kort na elkaar zie je alleen wat ze samen doen.</p>}
      </details>
    </section>
    {blok}
    </>
  );
}

export default function Gas({ d, vb }) {
  const { v, demo, fout } = vb, g = v?.gas, tariffs = d.settings?.tariffs;
  const nt = useNotities(), lijst = useMemo(() => nt.lijst?.filter((n) => hoortBij(n, "gas")) ?? null, [nt.lijst]), { doel } = useDoelen(), zomer = doel?.warm ?? null;
  const ww = useMemo(() => warmDeel(g?.dagen || [], zomer), [g, zomer]), vn = useVoorNa(g, lijst, ww);
  const lijn = useMemo(() => (g ? stooklijn(g.dagen.filter((x) => x.vol && x.temp != null).slice(-180).map((x) => ({ t: x.temp, g: x.m3 }))) : null), [g]);
  if (!v) return <div className={`banner${fout ? " err" : ""}`}>{fout ? `Gas komt nu niet binnen: ${fout}` : "Gas laden…"}</div>;
  if (!g?.dagen.length) return (
    <section className="card va">
      <h2 className="hz-groot">Nog geen gas gemeten</h2>
      <p className="note">Er zijn nog geen uurcijfers van de gasmeter uit Home Assistant. Staat "Gas meter" daar bij HomeWizard met een stand in m³, dan vindt de app hem zelf, meestal binnen een uur of twee.</p>
    </section>
  );
  const oud = !demo && Date.now() - g.tot > 3 * 3600000;
  return (
    <>
      {demo && <div className="banner">Voorbeeld, geen eigen metingen. Het wordt echt zodra Home Assistant meet.</div>}
      {oud && <div className="banner err">Gas is voor het laatst gemeten tot {sinds(g.tot)}.</div>}
      <Overzicht g={g} tariffs={tariffs} lijn={lijn} demo={demo} nt={nt} lijst={lijst || GEEN} vn={vn} ww={ww} />
      <Doelen v={v} demo={demo} tariffs={tariffs} velden={["gas"]} />
      <Wanneer g={g} demo={demo} ww={ww} zomer={zomer} />
      <Weer g={g} lijn={lijn} demo={demo} vn={demo ? null : vn} ww={ww} />
    </>
  );
}
