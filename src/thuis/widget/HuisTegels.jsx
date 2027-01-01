// Tegels over het huis zelf, met de metingen van Home Assistant: Agenda en taken, Auto, Huis, Zon, Doelen en Machines.
import { addDays, euro, nf, nlDate, nlHour, power, time } from "../format.js";
import { opDag, wanneer } from "../agenda.js";
import { wanneer as taakWanneer, opDatum, hoortOpDag } from "../herinneringen.js";
import { laadStatus } from "../laadstatus.js";
import { moetNogLaden, overslaan } from "../seinen.js";
import { maandKosten, standen } from "../verbruik.js";
import { HELPERS, LAMPS } from "../../../api/_lib/thuis-config.js";
import { nuAan } from "../aan.js";
import { useBeurten } from "../beurten.js";
import { Head, SunIco } from "./Kop.jsx";
import WeerIco from "../WeerIco.jsx";
import { weerVers, WOORD } from "../weer.js";

const lijn = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" };
export const Ico = ({ d }) => <svg width="1em" height="1em" viewBox="0 0 24 24" {...lijn} aria-hidden="true"><path d={d} /></svg>;
const I = {
  agenda: "M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4",
  auto: "M4 16v-3.5l2-5h12l2 5V16M4 12.5h16M4 16h16M6.5 16v2.5M17.5 16v2.5",
  huis: "M4 11.5 12 5l8 6.5M6.5 10v9h11v-9",
  aan: "M5 4h14v16H5zM5 8h14M12 11a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  geld: "M17 7.5a6 6 0 1 0 0 9M5 10.5h8M5 13.5h8",
  doel: "M12 4a8 8 0 1 0 8 8M12 8.5a3.5 3.5 0 1 0 3.5 3.5M12 12l7-7",
};
const watt = (w) => { const p = power(w); return w == null ? "–" : <>{p.v}<small>{p.u}</small></>; };
const pw = (w) => { const p = power(w); return `${p.v} ${p.u}`; };
const PI = "De Pi is niet bereikbaar.";

// ---- Agenda en taken ----
const MAX = 5; // meer past er nooit; widget.css verbergt wat er op een kleinere tegel niet past
export function AgendaTaken({ data, h }) {
  const now = Date.now(), a = h.agenda, t = h.taken, keuze = t?.data?.dag || {}, bak = data?.afval?.next;
  const afspraken = a?.data?.items ? opDag(a.data.items, now, MAX) : [];
  // Dezelfde keuze als op Dag; het aantal rechts is alles wat open staat.
  const open = t?.data?.items || [], taken = open.filter((x) => hoortOpDag(x, keuze, now)).sort(opDatum);
  const geenA = !a ? "Laden…" : a.data?.none ? "Agenda nog koppelen" : a.fout && !a.data ? "Agenda niet bereikbaar" : "Geen afspraken";
  const geenT = !t ? "Laden…" : t.fout && !t.data ? "Taken niet bereikbaar" : open.length ? "Niets voor deze week" : "Niets te doen";
  return (
    <div className="wg-at">
      <section>
        <Head ico={<Ico d={I.agenda} />} color="var(--grid)" right={a?.fout || a?.data?.stale ? "niet bijgewerkt" : null}>Agenda</Head>
        <ul>{afspraken.map((x) => <li key={`${x.start}${x.title}`}><i>{wanneer(x, now)}</i><b>{x.title}</b></li>)}{!afspraken.length && <li className="leeg">{geenA}</li>}</ul>
        {bak && <p className={`wg-bak${bak.days <= 1 ? " nu" : ""}`}><i style={{ background: bak.soorten[0]?.color }} /><b>{bak.soorten.map((x) => x.kort).join(" + ")}</b><span>{bak.when}</span></p>}
      </section>
      <section>
        <Head ico={<span className="wg-vink" />} color="var(--good)" right={open.length ? `${open.length} open` : null}>Taken</Head>
        <ul>{taken.slice(0, MAX).map((x) => { const w = taakWanneer(x.due, now); return <li key={x.uid} className={w.rang === 0 ? "laat" : ""}><i>{w.tekst || "geen datum"}</i><b>{x.titel}</b></li>; })}{!taken.length && <li className="leeg">{geenT}</li>}</ul>
      </section>
    </div>
  );
}

// ---- Auto ----
export function Auto({ h }) {
  const c = h.auto, now = Date.now();
  const kop = (r) => <Head ico={<Ico d={I.auto} />} color="var(--car)" right={r}>Auto</Head>;
  if (c?.soc == null) return <>{kop()}<div className="wg-note">{h.wacht ? "Laden…" : c ? "De auto geeft nu geen gegevens door." : PI}</div></>;
  const st = laadStatus(c), kw = h.energie?.auto;
  const [dag, km] = String(h.states[HELPERS.autoMorgen]?.state || "").split(" ");
  const bekend = dag === addDays(nlDate(now), 1) && !overslaan(h.states, now).includes("laden");
  const nodig = bekend ? Number(km) : null, tekort = bekend && moetNogLaden({ states: h.states, car: c }, now);
  return (
    <>
      {kop(h.oud ? `om ${time(h.oud)}` : c.home ? "thuis" : c.home === false ? "weg" : null)}
      <div className="wg-big num">{nf(c.soc)}<small>%</small></div>
      <div className="wg-baan auto" role="img" aria-label={`Accu ${nf(c.soc)}%, laadlimiet ${c.target}%`}><i style={{ width: `${c.soc}%` }} /><s style={{ left: `${c.target}%` }} /></div>
      <div className="wg-rows">
        <div><span>{st.bezig ? "Laadt" : "Laden"}</span><b className="num">{st.bezig ? (c.laadBron !== "elders" && kw > 100 ? pw(kw) : "ergens anders") : c.cableOut ? "kabel los" : c.plugged ? "kabel zit erin" : "nee"}</b></div>
        <div><span>Bereik</span><b className="num">{c.range == null ? "–" : `${nf(c.range)} km`}</b></div>
        {nodig != null && <div><span>Morgen</span><b className={`num${tekort ? " wg-let" : ""}`}>{!nodig ? "geen rit" : tekort ? "nog laden" : `${nodig} km nodig`}</b></div>}
      </div>
    </>
  );
}

// ---- Huis: wat het nu vraagt en vandaag per uur, zonder de auto ----
export function Huis({ data, h }) {
  const w = weerVers(data);
  const e = h.energie, v = h.verbruik?.data?.mode === "live" ? h.verbruik.data : null, today = nlDate();
  const uren = Array(24).fill(null);
  for (const [t, huis] of v?.uren || []) if (nlDate(t) === today) uren[nlHour(t)] = huis;
  const dag = v?.dagen?.find((d) => d.date === today), doel = h.doelen?.data?.huis, max = Math.max(0.4, ...uren);
  const uit = e?.net == null ? null : e.net < -20 ? `${pw(-e.net)} terug naar het net` : e.zon > 20 && e.net <= 20 ? "helemaal van de zon" : e.zon > 20 ? "van zon en net" : "van het net";
  return (
    <>
      <Head ico={<Ico d={I.huis} />} color="var(--grid)" right={h.oud ? `om ${time(h.oud)}` : w && <><WeerIco soort={w.soort} />{w.temp}° buiten</>}>Huis nu</Head>
      <div className="wg-big num">{e?.balans?.laag && <small className="wg-circa">±</small>}{watt(e?.huis)}</div>
      <div className="wg-sub">{h.wacht ? "Laden…" : e ? uit : PI}</div>
      {uren.some((x) => x != null) ? (
        <>
          <div className="wg-uren" role="img" aria-label="Stroomverbruik van het huis vandaag per uur">{uren.map((x, i) => <i key={i} className={x == null ? "leeg" : x === max ? "top" : ""} style={{ height: `${x == null ? 3 : Math.max(5, (x / max) * 100)}%` }} />)}</div>
          <div className="wg-as num"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        </>
      ) : <div className="wg-note wg-duw">{v ? "Vandaag nog niets per uur gemeten." : h.verbruik ? "Verbruik per uur is nu niet te laden." : "Laden…"}</div>}
      {dag && <div className="wg-regel"><span>Vandaag</span><b className="num">{nf(dag.huis, 1)}{doel ? ` van ${nf(doel, doel % 1 ? 1 : 0)}` : ""} kWh</b></div>}
    </>
  );
}

// ---- Weer: nu, vandaag, morgen en verder ----
const gr = (x) => String(x).replace("-", "−");
const dagKort = (date, i) => (i === 0 ? "vandaag" : new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", timeZone: "UTC" }));
const dagLang = (date, i) => ["Vandaag", "Morgen"][i] || new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" });
export function Weer({ data, half }) {
  const w = weerVers(data), kop = (r) => <Head ico={<WeerIco soort={w?.soort || "half"} />} color="var(--grid)" right={r}>Weer</Head>;
  if (!w) return <>{kop()}<div className="wg-note">{data?.place === null ? "Vul je woonplaats in bij Instellingen." : "Het weer is nu niet te laden."}</div></>;
  const dagen = w.dagen || [];
  if (half) return (
    <>
      {kop(`nu ${gr(w.temp)}°`)}
      <div className="wg-weer">
        {dagen.slice(0, 5).map((x, i) => <div key={x.date} className={i ? "" : "nu"} role="group" aria-label={`${dagLang(x.date, i)} ${WOORD[x.soort] || ""}, ${x.min} tot ${x.max} graden`}><i>{dagKort(x.date, i)}</i><WeerIco soort={x.soort} /><b>{gr(x.max)}°<small>{gr(x.min)}</small></b></div>)}
      </div>
    </>
  );
  return (
    <>
      {kop("nu")}
      <div className="wg-big num klein">{gr(w.temp)}°<small className="woord">{WOORD[w.soort]}</small></div>
      <div className="wg-sub">{w.regen}</div>
      <div className="wg-weerrij">
        {dagen.map((x, i) => <div key={x.date}><span>{dagLang(x.date, i)}</span><WeerIco soort={x.soort} /><em>{x.mm >= 0.2 ? `${nf(x.mm, x.mm < 10 ? 1 : 0)} mm` : "droog"}</em><b>{gr(x.min)}° <strong>{gr(x.max)}°</strong></b></div>)}
      </div>
    </>
  );
}

// ---- Zon: vijf dagen terug, vandaag (met wat er nog komt) en morgen ----
export function ZonWeek({ data, h, half }) {
  const z = data.zon || {}, m = data.morgen || {}, w = h.energie && !h.oud ? h.energie.zon : z.w, ca = h.energie && !h.oud && h.energie.balans?.laag ? "± " : "";
  const rest = z.rest_kwh > 0.05 ? z.rest_kwh : 0;
  if (half) return (
    <>
      <Head ico={<SunIco />} color="var(--sun)" right={w == null ? null : `nu ${ca}${pw(w)}`}>Zon</Head>
      <div className="wg-rows">
        <div><span>Vandaag</span><b>{nf(z.today_kwh, 1)}<small>{rest ? ` van ${nf((z.today_kwh || 0) + rest, 1)}` : ""} kWh</small></b></div>
        <div><span>Morgen</span><b>{nf(m.kwh, 1)}<small> kWh</small></b></div>
      </div>
    </>
  );
  const vakken = [...(data.week7?.days || []).slice(-6).map((x) => ({ k: x.date, d: x.today ? "nu" : x.d, kwh: x.kwh, straks: x.today ? rest : 0, nu: x.today })), { k: "morgen", d: "mrg", kwh: null, straks: m.kwh || 0, morgen: true }];
  const max = Math.max(0.1, ...vakken.map((x) => (x.kwh || 0) + x.straks));
  const diff = m.kwh != null && m.today_kwh ? Math.round((m.kwh / m.today_kwh - 1) * 100) : null;
  return (
    <>
      <Head ico={<SunIco />} color="var(--sun)" right={w == null ? null : `nu ${ca}${pw(w)}`}>Zon</Head>
      <div className="wg-big num klein">{nf(z.today_kwh, 1)}<small>kWh vandaag</small></div>
      <div className="wg-sub">{rest ? `nog ${nf(rest, 1)} kWh verwacht` : m.kwh != null ? `morgen ${diff == null || Math.abs(diff) > 300 ? `${nf(m.kwh, 1)} kWh` : Math.abs(diff) < 10 ? "ongeveer hetzelfde" : `${Math.abs(diff)}% ${diff > 0 ? "meer" : "minder"}`}` : ""}</div>
      <div className="wg-bars zon">
        {vakken.map((x) => (
          <div key={x.k} className={`wg-col${x.nu ? " nu" : ""}`}>
            <span className="wg-val num">{x.kwh == null && !x.straks ? "–" : nf((x.kwh || 0) + (x.nu ? 0 : x.straks), (x.kwh || x.straks) < 10 ? 1 : 0)}</span>
            {x.straks > 0 && <i className="straks" style={{ height: `calc((100% - var(--wg-staafrand)) * ${(x.straks / max).toFixed(3)})` }} />}
            {!x.morgen && <i style={{ height: `calc((100% - var(--wg-staafrand)) * ${Math.max(0.03, (x.kwh || 0) / max).toFixed(3)})` }} />}
            <span className="wg-day">{x.d}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// ---- Mijn doelen: huis per dag, altijd aan en gas per jaar ----
const DOEL = [["huis", "Huis / dag", "kWh"], ["sluip", "Altijd aan", "W"], ["gas", "Gas / jaar", "m³"]];
const bedrag = (x) => `${x < 0 ? "−" : ""}€${nf(Math.abs(x))}`;
export function Doelen({ h, half, groot }) {
  const v = h.verbruik?.data?.mode === "live" ? h.verbruik.data : null, doel = h.doelen?.data;
  const mnd = v && h.instellingen?.data && (half || groot) ? maandKosten(v, h.instellingen.data.tariffs || []) : null, geld = mnd?.totaal != null;
  const kop = <Head ico={<Ico d={I.doel} />} color="var(--good)" right={half && geld ? <>{mnd.kort} <b className="wg-mnd num">±{bedrag(mnd.totaal)}</b></> : null}>{groot && geld ? "Kosten en besparen" : "Besparen"}</Head>;
  if (!v) return <>{kop}<div className="wg-note">{h.verbruik ? "Verbruik is nu niet te laden." : "Laden…"}</div></>;
  const s = standen(v, h.instellingen?.data?.tariffs || [], doel?.warm);
  const rijen = DOEL.map(([k, naam, eenheid]) => {
    const { nu, dec, jaar } = s[k], rond = nu == null ? null : Math.round(nu * 10 ** dec) / 10 ** dec, d = doel?.[k] ?? null;
    return { k, naam, eenheid, dec, rond, d, boven: rond != null && d != null ? rond - d : null, geld: rond != null && d != null && jaar && rond > d ? (rond - d) * jaar : 0, wacht: s[k].wacht };
  });
  // Alleen de cijfers, groen = gehaald en oranje = boven je doel. Op de iPad met het maandbedrag erboven.
  if (half || (groot && geld)) return <>{kop}{!half && <><div className="wg-big num klein"><small className="wg-circa">±</small>{bedrag(mnd.totaal)}</div><div className="wg-sub">{mnd.naam}, geschat</div></>}<div className="wg-rows">{rijen.map((x) => <div key={x.k}><span>{x.naam}</span><b className="num"><em className={x.boven == null ? "" : x.boven <= 0 ? "ok" : "op"}>{x.rond == null ? "–" : nf(x.rond, x.dec)}</em><small>{x.d != null ? ` / ${nf(x.d, x.d % 1 ? 1 : 0)}` : ""} {x.eenheid}</small></b></div>)}</div></>;
  const winst = rijen.reduce((a, b) => (b.geld > (a?.geld || 0) ? b : a), null);
  const gesteld = rijen.some((x) => x.d != null), alles = gesteld && rijen.every((x) => x.boven == null || x.boven <= 0);
  return (
    <>
      {kop}
      <div className="wg-doel">
        {rijen.map((x) => {
          const max = Math.max((x.d || 0) * 1.25, x.rond || 0) || 1;
          return (
            <div key={x.k}>
              <p><span>{x.naam}</span><b className="num">{x.rond == null ? "–" : nf(x.rond, x.dec)}<small>{x.d != null ? ` / ${nf(x.d, x.d % 1 ? 1 : 0)}` : ""} {x.eenheid}</small></b></p>
              {x.rond == null ? <em>{x.wacht}</em> : <div className="wg-baan"><i className={x.boven != null && x.boven <= 0 ? "ok" : ""} style={{ width: `${(x.rond / max) * 100}%` }} />{x.d != null && <s style={{ left: `${(x.d / max) * 100}%` }} />}</div>}
            </div>
          );
        })}
      </div>
      <div className="wg-regel los">{!gesteld ? "Tik om je doelen in te vullen" : alles ? "✓ Alle doelen gehaald" : winst ? <><span>{{ gas: "Gas", sluip: "Altijd aan", huis: "Huis" }[winst.k]} scheelt</span><b className="num">tot {euro(winst.geld, 0)}/jr</b></> : "Streepje = je doel"}</div>
    </>
  );
}

// ---- Deze maand: geschatte energiekosten, met waar het bedrag uit bestaat ----
export function Maand({ h }) {
  const v = h.verbruik?.data?.mode === "live" ? h.verbruik.data : null, tar = h.instellingen;
  const m = v && tar?.data ? maandKosten(v, tar.data.tariffs || []) : null;
  const kop = <Head ico={<Ico d={I.geld} />} color="var(--sun)" right={m?.totaal != null ? "geschat" : null}>{m?.naam ? m.naam[0].toUpperCase() + m.naam.slice(1) : "Deze maand"}</Head>;
  if (m?.totaal == null) {
    const waarom = !h.verbruik || (v && !tar) ? "Laden…" : !v ? "Verbruik is nu niet te laden." : !m ? "Tarieven zijn nu niet te laden." : m.geenTarief ? "Vul bij Instellingen je tarieven voor deze maand in." : `Nog ${m.nodig} hele ${m.nodig === 1 ? "dag" : "dagen"} meten.`;
    return <>{kop}<div className="wg-note">{waarom}</div></>;
  }
  return (
    <>
      {kop}
      <div className="wg-big num klein"><small className="wg-circa">±</small>{bedrag(m.totaal)}</div>
      <div className="wg-sub">{m.gemeten} van {m.dagen} dagen gemeten</div>
      <div className="wg-rows">
        <div><span>Stroom, met auto</span><b className="num">{bedrag(m.stroom)}</b></div>
        <div><span>Gas</span><b className="num">{m.gas == null ? "niet gemeten" : bedrag(m.gas)}</b></div>
        <div><span>Vaste kosten</span><b className="num">{m.vast == null ? "niet ingevuld" : bedrag(m.vast)}</b></div>
        {m.werk > 0 && <div><span>Werk betaalt</span><b className="num"><em className="ok">{bedrag(-m.werk)}</em></b></div>}
      </div>
    </>
  );
}

// ---- Machines die nu aanstaan, zonder de auto (die heeft een eigen tegel) ----
export function Machines({ h, half, groot }) {
  const { beurten } = useBeurten();
  const kop = (r) => <Head ico={<Ico d={I.aan} />} color="var(--sun)" right={r}>Machines</Head>;
  if (!h.states) return <>{kop()}<div className="wg-note">{h.wacht ? "Laden…" : PI}</div></>;
  const app = nuAan({ live: true, stil: h.oud, energy: h.energie, car: h.auto, verbruikers: h.verbruikers }, null, beurten, Date.now()).filter((x) => x.id !== "auto");
  const lampen = groot && !h.oud ? LAMPS.filter((l) => l.entities.some((e) => h.states[e]?.state === "on")).map((l) => l.name) : [];
  const zicht = half ? (app.length > 2 ? 1 : 2) : lampen.length ? 3 : 6, rest = app.length - zicht;
  return (
    <>
      {kop(h.oud ? `om ${time(h.oud)}` : app.length ? "nu aan" : null)}
      {app.length ? (
        <div className="wg-rows wg-mach">
          {app.slice(0, zicht).map((x) => <div key={x.id}><span className="wg-app"><i className="wg-dot" style={{ background: x.kleur }} />{x.naam}</span><b className="num">{x.kort || x.tekst || "aan"}</b></div>)}
          {rest > 0 && <div><span className="wg-app">{app.slice(zicht).map((x) => x.naam).join(", ")}</span></div>}
        </div>
      ) : <div className="wg-note">{h.oud ? "Geen verbinding met de Pi." : "Er staat niets aan."}</div>}
      {lampen.length > 0 && <div className="wg-lampen"><span>Licht aan</span>{lampen.join(", ")}</div>}
    </>
  );
}
