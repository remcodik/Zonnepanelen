import { Head, SunIco } from "./Kop.jsx";
import { kortNaam } from "../format.js";
import { AgendaTaken, Auto, Huis, ZonWeek, Weer, Doelen, Maand, Machines } from "./HuisTegels.jsx";
import Werkweek from "./Werkweek.jsx";
import Stroom from "./Stroom.jsx";
import WeerIco from "../WeerIco.jsx";

// Alle widgets. Elke widget is een vierkant dat meeschaalt (container-eenheden),
// zodat hij er als los venster op de pc en als beginschermpagina op de iPhone hetzelfde uitziet.
const nf = (v, d = 0) => (v == null ? "–" : v.toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d }));
const eur = (v) => (v == null ? "–" : `€${nf(v, v >= 100 ? 0 : 2)}`);
const dur = (m) => (m == null ? "–" : `${Math.floor(m / 60)}u${String(m % 60).padStart(2, "0")}`);
const longDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "long", timeZone: "UTC" });

export const WIDGETS = [
  { id: "agenda", naar: "nu/agenda", title: "Agenda en taken", sub: "Eerste afspraken, open taken en de volgende bak", emoji: "▤", color: "var(--grid)", breed: true },
  { id: "stroom", naar: "nu", title: "Stroom nu", sub: "Waar de stroom vandaan komt en heen gaat", emoji: "⚡", color: "var(--sun)", ipad: true },
  { id: "auto", naar: "laden", title: "Auto", sub: "Accu, bereik en of het genoeg is voor morgen", emoji: "⚡", color: "var(--car)" },
  { id: "huis", naar: "inzicht/zuinig", title: "Huis nu", sub: "Verbruik nu en vandaag per uur, zonder auto", emoji: "⌂", color: "var(--grid)" },
  { id: "zonweek", naar: "inzicht/zon", title: "Zon", sub: "Nu, vandaag, vijf dagen terug en morgen", emoji: "☀", color: "var(--sun)" },
  { id: "weer", naar: "nu/alles", title: "Weer", sub: "Nu, vandaag, morgen en de dagen erna", emoji: "☁", color: "var(--grid)" },
  { id: "doelen", naar: "inzicht/zuinig", title: "Besparen", sub: "Huis, altijd aan en gas tegen je doel", emoji: "◎", color: "var(--good)" },
  { id: "maand", naar: "inzicht/zuinig", title: "Deze maand", sub: "Geschatte kosten van stroom en gas", emoji: "€", color: "var(--sun)" },
  { id: "aan", naar: "huis/apparaten", title: "Machines", sub: "Welke apparaten nu aanstaan", emoji: "●", color: "var(--sun)" },
  { id: "zon", naar: "nu", title: "Zon nu", sub: "Vermogen, vandaag en wat er nog komt", emoji: "☀", color: "var(--sun)" },
  { id: "vertrek", naar: "laden/week", title: "Vertrek", sub: "Wekker, vertrek, reistijd en regen", emoji: "⏰", color: "var(--grid)" },
  { id: "euro", naar: "inzicht/zon", title: "Zon in euro", sub: "Vandaag, deze maand, dit jaar", emoji: "€", color: "var(--good)" },
  { id: "morgen", naar: "nu/morgen", title: "Zon morgen", sub: "Verwachte opbrengst morgen", emoji: "⛅", color: "var(--sun)" },
  { id: "licht", naar: "nu", title: "Zon op en onder", sub: "Zonsopkomst, ondergang en daglengte", emoji: "◐", color: "var(--sun)" },
  { id: "week", naar: "inzicht/zon", title: "Week in één blik", sub: "Zon per dag, beste dag uitgelicht", emoji: "▮", color: "var(--sun)" },
  { id: "werkweek", naar: "laden/week", title: "Werkweek", sub: "Bestemming per dag, tik om aan te passen", emoji: "▦", color: "var(--car)" },
  { id: "afval", naar: "huis/rond", title: "Afval", sub: "Welke bak morgen aan de weg", emoji: "🗑", color: "var(--good)" },
];

// Wat er in Alles op één scherm staat; een paar deelt één vak. De andere widgets blijven los te openen.
export const ALLES = ["vertrek", "agenda", "auto", "huis", ["zonweek", "weer"], ["doelen", "aan"], "werkweek"];

function Weather({ kind }) {
  const sun = <g stroke="var(--sun)" strokeWidth="3" strokeLinecap="round"><circle cx="24" cy="24" r="10" fill="var(--sun)" stroke="none" /><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M11.3 36.7l3.5-3.5M33.2 14.8l3.5-3.5" /></g>;
  const cloud = (x, y, s, op) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M14 36h22a9 9 0 0 0 0-18 12 12 0 0 0-23 3 7.5 7.5 0 0 0 1 15z" fill="var(--wolk)" opacity={op} />;
  return (
    <svg viewBox="0 0 64 56" width="100%" height="100%" aria-hidden="true">
      {kind === "zon" && <g transform="translate(8 4)">{sun}</g>}
      {kind === "half" && <><g transform="translate(-2 -4)">{sun}</g>{cloud(12, 10, 1, 0.95)}</>}
      {kind === "wolk" && <>{cloud(2, 2, 1, 0.55)}{cloud(12, 12, 1, 0.95)}</>}
    </svg>
  );
}

function Zon({ data }) {
  const z = data.zon || {};
  const kw = z.w == null ? null : z.w >= 1000 ? `${nf(z.w / 1000, 1)}` : nf(z.w);
  const unit = z.w == null ? "" : z.w >= 1000 ? "kW" : "W";
  const done = z.today_kwh ?? 0;
  const total = done + (z.rest_kwh ?? 0);
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <>
      <Head ico={<SunIco />} color="var(--sun)" right={z.report_hm ? `om ${z.report_hm}` : null}>Zon nu</Head>
      <div className="wg-big num">{kw ?? "–"}<small>{unit}</small></div>
      {z.rest_kwh != null && total > 0 && (
        <>
          <div className="wg-bar"><i style={{ width: `${pct}%` }} /></div>
          <div className="wg-cap">{pct}% van verwacht vandaag</div>
        </>
      )}
      <div className="wg-rows">
        <div><span>Vandaag</span><b className="num">{nf(z.today_kwh, 1)} kWh</b></div>
        <div><span>Nog verwacht</span><b className="num">{z.rest_kwh == null ? "–" : `${nf(z.rest_kwh, 1)} kWh`}</b></div>
      </div>
      <div className="wg-foot">Gemeten door Enphase{z.status && z.status !== "normal" ? ` · ${z.status}` : ""}</div>
    </>
  );
}

function Vertrek({ data }) {
  const v = data.vertrek;
  const t = data.thuiswekker;
  if (t) {
    return (
      <>
        <Head ico="⏰" color="var(--grid)" right={t.day}>Wekker</Head>
        <div className="wg-big num">{t.wake}</div>
        <div className="wg-rows">
          <div><span>Thuiswerken</span><b className="num">{t.start}</b></div>
          {v && !v.none && <div><span>Volgende rit</span><b>{v.day}</b></div>}
          {v && !v.none && <div><span>Wekker dan</span><b className="num">{v.wake}</b></div>}
        </div>
      </>
    );
  }
  if (!v || v.none) {
    return (
      <>
        <Head ico="⏰" color="var(--grid)">Vertrek</Head>
        <div className="wg-big num" style={{ fontSize: "17cqmin" }}>Vrij</div>
        <div className="wg-note">{v?.reason || "Geen werkdag in de komende 24 uur."}</div>
      </>
    );
  }
  const wet = (v.rain_mm ?? 0) >= 0.2 || (v.rain_pct ?? 0) >= 50;
  return (
    <>
      <Head ico="⏰" color="var(--grid)" right={v.day}>Wekker</Head>
      <div className="wg-big num">{v.wake}</div>
      <div className="wg-rows">
        <div><span>Vertrek</span><b className="num">{v.depart} · {v.travel_min}′{v.google ? "" : "*"}</b></div>
        <div><span>Aankomst</span><b className="num">{v.arrive}</b></div>
        <div><span>{v.weer ? "Weer" : "Regen"}</span><b className={wet ? "wg-wet" : ""}>{v.weer && <><WeerIco soort={v.weer.soort} />{v.weer.temp}°</>}{v.weer && " · "}{v.rain_pct == null ? "nog onbekend" : !wet ? `droog${v.weer ? "" : ` · ${v.rain_pct}%`}` : v.weer ? (v.rain_mm >= 0.2 ? `${nf(v.rain_mm, 1)} mm` : `${v.rain_pct}% regen`) : `☂ ${nf(v.rain_mm, 1)} mm · ${v.rain_pct}%`}</b></div>
      </div>
      <div className="wg-foot wg-ell">→ {kortNaam(v.dest) || "geen bestemming"}</div>
    </>
  );
}

function Euro({ data }) {
  const e = data.euro || {};
  return (
    <>
      <Head ico="€" color="var(--good)">Zon in euro</Head>
      <div className="wg-big num" style={{ color: "var(--good)" }}>{eur(e.today)}</div>
      <div className="wg-sub">vandaag</div>
      <div className="wg-rows">
        <div><span>Deze maand</span><b className="num">{eur(e.month)}</b></div>
        <div><span>Dit jaar</span><b className="num">{eur(e.year)}</b></div>
      </div>
      <div className="wg-foot">{e.tariff != null ? `≈ €${nf(e.tariff, 2)}/kWh · ${nf(e.kwh_year)} kWh dit jaar` : "Vul je stroomtarief in bij Instellingen"}</div>
    </>
  );
}

function Morgen({ data }) {
  const m = data.morgen || {};
  const van = `${m.today_done === false ? "verwacht\u00a0" : ""}${nf(m.today_kwh, 1)}\u00a0kWh`;
  const diff = m.kwh != null && m.today_kwh ? Math.round((m.kwh / m.today_kwh - 1) * 100) : null;
  return (
    <>
      <Head ico="⛅" color="var(--sun)" right={m.date ? longDay(m.date) : null}>Zon morgen</Head>
      <div className="wg-morgen">
        <div className="wg-wx"><Weather kind={m.icon} /></div>
        <div className="wg-big num" style={{ fontSize: "19cqmin" }}>{nf(m.kwh, 1)}<small>kWh</small></div>
      </div>
      <div className="wg-note">
        {diff == null ? "Verwachting volgt zodra er genoeg dagen zijn om te ijken." : Math.abs(diff) < 10 ? `Ongeveer zoals vandaag (${van}).` : `${Math.abs(diff)}% ${diff > 0 ? "meer" : "minder"} dan vandaag (${van}).`}
      </div>
      <div className="wg-foot">Open-Meteo, geijkt op je eigen panelen</div>
    </>
  );
}

function Licht({ data }) {
  const l = data.licht;
  if (!l) return <><Head ico="◐" color="var(--sun)">Zon op en onder</Head><div className="wg-note">Vul je woonplaats in bij Instellingen.</div></>;
  const toM = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const now = new Date(data.at || Date.now());
  const nowM = Number(now.toLocaleTimeString("en-GB", { timeZone: "Europe/Amsterdam", hour: "2-digit", hourCycle: "h23" })) * 60 + now.getMinutes();
  const p = Math.max(0, Math.min(1, (nowM - toM(l.sunrise)) / (toM(l.sunset) - toM(l.sunrise))));
  const up = nowM > toM(l.sunrise) && nowM < toM(l.sunset);
  const a = Math.PI * (1 - p);
  const cx = 50 + 40 * Math.cos(a), cy = 46 - 34 * Math.sin(a);
  return (
    <>
      <Head ico={<SunIco />} color="var(--sun)">Zon op en onder</Head>
      <svg viewBox="0 0 100 52" className="wg-arc" aria-hidden="true">
        <path d="M10 46 A40 34 0 0 1 90 46" fill="none" stroke="var(--line)" strokeWidth="1.6" strokeDasharray="2 2.4" />
        {up && <path d={`M10 46 A40 34 0 0 1 ${cx.toFixed(1)} ${cy.toFixed(1)}`} fill="none" stroke="var(--sun)" strokeWidth="2" />}
        <line x1="4" x2="96" y1="46" y2="46" stroke="var(--line)" strokeWidth="1" />
        {up && <circle cx={cx} cy={cy} r="4.5" fill="var(--sun)" />}
      </svg>
      <div className="wg-sunrow num">
        <span>↑ {l.sunrise}</span>
        <span>↓ {l.sunset}</span>
      </div>
      <div className="wg-rows">
        <div><span>Daglengte</span><b className="num">{dur(l.day_min)}</b></div>
        <div><span>T.o.v. gisteren</span><b className="num">{l.delta_min == null ? "–" : `${l.delta_min > 0 ? "+" : l.delta_min < 0 ? "−" : "±"}${Math.abs(l.delta_min)} min`}</b></div>
      </div>
    </>
  );
}

function Week({ data }) {
  const w = data.week7 || { days: [] };
  const max = Math.max(0.1, ...w.days.map((x) => x.kwh || 0));
  return (
    <>
      <Head ico={<SunIco />} color="var(--sun)" right={`${nf(w.total_kwh, 0)} kWh`}>Week in één blik</Head>
      <div className="wg-bars">
        {w.days.map((x) => {
          const best = x.date === w.best;
          return (
            <div key={x.date} className={`wg-col${best ? " best" : ""}${x.today ? " today" : ""}`}>
              <span className="wg-val num">{x.kwh == null ? "" : nf(x.kwh, x.kwh < 10 ? 1 : 0)}</span>
              <i style={{ height: `calc((100% - var(--wg-staafrand)) * ${Math.max(0.03, (x.kwh || 0) / max).toFixed(3)})` }} />
              <span className="wg-day">{x.today ? "nu" : x.d}</span>
            </div>
          );
        })}
      </div>
      <div className="wg-foot">{w.best ? `Beste dag: ${longDay(w.best)}` : "Nog geen dagen"}</div>
    </>
  );
}

const BinIco = () => (
  <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6" /></svg>
);
const kortDag = (x) => (x.days === 0 ? "vandaag" : x.days === 1 ? "morgen" : new Date(`${x.date}T12:00:00Z`).toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", timeZone: "UTC" }));

function Afval({ data }) {
  const a = data.afval || {};
  if (a.none || !a.next) return (<><Head ico={<BinIco />} color="var(--good)">Afval</Head><div className="wg-note">{a.reason || "Geen ophaaldag bekend"}</div></>);
  const n = a.next;
  const c = n.soorten[0]?.color || "var(--good)";
  const rest = (a.upcoming || []).filter((x) => x.date !== n.date).slice(0, 3);
  return (
    <>
      <Head ico={<BinIco />} color={c}>Afval</Head>
      <div className="wg-afv">
        <span className="wg-afv-bin" style={{ background: c }}><BinIco /></span>
        <div><b>{n.when[0].toUpperCase() + n.when.slice(1)}</b><span>{n.soorten.map((x) => x.kort).join(" + ")}</span></div>
      </div>
      <div className="wg-rows">
        {rest.map((x) => (
          <div key={x.key}><span><i className="wg-dot" style={{ background: x.color }} />{x.kort}</span><b className="num">{kortDag(x)}</b></div>
        ))}
      </div>
    </>
  );
}

// Op de iPad: de blikvanger Stroom nu in plaats van Huis nu; alleen Machines en Weer delen een vak.
export const ALLES_GROOT = ["stroom", "vertrek", "auto", "agenda", "werkweek", "doelen", "zonweek", ["aan", "weer"]];

const MAP = { stroom: Stroom, agenda: AgendaTaken, auto: Auto, huis: Huis, zonweek: ZonWeek, weer: Weer, doelen: Doelen, maand: Maand, aan: Machines, zon: Zon, vertrek: Vertrek, euro: Euro, morgen: Morgen, licht: Licht, week: Week, werkweek: Werkweek, afval: Afval };

// Tik op een tegel = het bijbehorende scherm in de Thuis-app. De app onthoudt van welke
// widgetpagina je kwam en toont daar een knop terug (Horizon.jsx).
export const VAN_WIDGET = "thuis:vanwidget";

// Deze tegels halen hun eigen gegevens op (huisdata.js) en hoeven niet op /api/thuis/widget te wachten.
const EIGEN = ["stroom", "agenda", "auto", "huis", "doelen", "maand", "aan", "werkweek"];

// Alle tegels van een overzicht; een paar deelt één vak.
export function Tegels({ lijst, groot, ...p }) {
  return lijst.map((x) => (Array.isArray(x)
    ? <div key={x[0]} className="wg-paar" style={groot ? { gridArea: `t-${x[0]}` } : undefined}>{x.map((y) => <Widget key={y} id={y} {...p} half />)}</div>
    : <Widget key={x} id={x} {...p} groot={groot} />));
}

export function Widget({ id, data, h, err, solo, half, groot }) {
  const C = MAP[id];
  const w = WIDGETS.find((x) => x.id === id);
  const onApp = () => sessionStorage.setItem(VAN_WIDGET, solo ? id : "alle");
  const klas = `wg${solo ? " solo" : ""}${w.breed ? " breed" : ""}${half ? " half" : ""}`;
  const vak = groot ? { gridArea: `t-${id}` } : undefined; // plek op de iPad, zie .wg-grid.groot in widget.css
  const binnen = (
    <div className="wg-in">
      {data || EIGEN.includes(id) ? <C data={data} h={h} half={half} groot={groot} onApp={onApp} /> : <div className="wg-note">{err || "Laden…"}</div>}
      {data && err && !EIGEN.includes(id) && <span className="wg-stale" title={err}>!</span>}
    </div>
  );
  // Werkweek heeft eigen knoppen per dag en is daarom geen link.
  if (id === "werkweek") return <section className={klas} style={vak} aria-label={w.title}>{binnen}</section>;
  return <a className={klas} style={vak} href={`/thuis/#${w.naar}`} aria-label={`${w.title}, open in de Thuis-app`} onClick={onApp}>{binnen}</a>;
}
