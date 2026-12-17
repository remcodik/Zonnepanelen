// Wandscherm (iPad aan de muur, /thuis/#wand): vier tegels per onderwerp.
// Tik op een tegel voor het schermvullende detail; na 90 s zonder tik terug naar het overzicht.
import { useEffect, useMemo, useState } from "react";
import FloorPlan from "./FloorPlan.jsx";
import { Scenes, LampPanel, countOn, countAll } from "./Lampen.jsx";
import { rainSummary } from "./Vandaag.jsx";
import { CarRing } from "./Laden.jsx";
import { PriceBars } from "./Inzicht.jsx";
import { PlanCard, headline } from "./Planner.jsx";
import Bars from "./Bars.jsx";
import { DeltaBar } from "../viz.jsx";
import { expectation, solarSeries, solarHeadline } from "../derive.js";
import { power, kwh, euro, hh, time, longDate, nf } from "../format.js";

const IDLE_MS = 90000;

// iPhone dwars (~850x390): compacte tegels, minder grafieken op het overzicht.
function useShort() {
  const q = "(max-height: 520px)";
  const [short, set] = useState(() => window.matchMedia(q).matches);
  const [h, setH] = useState(window.innerHeight);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => { set(mq.matches); setH(window.innerHeight); };
    mq.addEventListener("change", f);
    window.addEventListener("resize", f);
    return () => { mq.removeEventListener("change", f); window.removeEventListener("resize", f); };
  }, []);
  return [short, h];
}
const PERIODS = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"], ["jaar", "Jaar"]];

function Tile({ cls, tag, onOpen, children }) {
  return (
    <div className={`wv-tile ${cls}`} role={onOpen ? "button" : undefined} tabIndex={onOpen ? 0 : undefined} onClick={onOpen}>
      <div className="wv-hd">
        <span className="wv-tag">{tag}</span>
        {onOpen && <span className="wv-more" aria-hidden="true">›</span>}
      </div>
      {children}
    </div>
  );
}

function Sheet({ tag, cls, now, onBack, children }) {
  return (
    <div className={`wv-sheet ${cls}`}>
      <div className="wv-shd">
        <button className="wv-back" onClick={onBack}>‹ Overzicht</button>
        <span className="wv-tag">{tag}</span>
        <span className="num wv-clk">{time(now)}</span>
      </div>
      {children}
    </div>
  );
}

const afvalText = (a) => (a.days === 0 ? `Vandaag ${a.what}` : a.days === 1 ? `Morgen ${a.what}` : a.days != null ? `${a.what} over ${a.days} d` : a.what || "–");

export default function WandFull({ d, now, onExit, ctx, pr, s }) {
  const [view, setView] = useState(null); // null | lampen | auto | energie
  const [selId, setSel] = useState(null);
  const [scene, setScene] = useState(null);
  const [period, setPeriod] = useState("maand");
  const [touch, setTouch] = useState(0);
  const [short, vh] = useShort();

  // Terug naar het overzicht na een tijdje niets doen (wandscherm).
  useEffect(() => {
    if (!view) return;
    const t = setTimeout(() => { setView(null); setSel(null); }, IDLE_MS);
    return () => clearTimeout(t);
  }, [view, touch]);

  const e = d.energy;
  const h = power(e.huis), z = power(e.zon), n = power(Math.abs(e.net ?? 0));
  const plan = ctx.plan;
  const car = d.car;
  const hl = headline(plan, ctx, car);
  const exp = useMemo(() => expectation(d), [d.forecast, d.history]);
  const series = useMemo(() => solarSeries(s, period), [s, period]);
  const month = useMemo(() => solarSeries(s, "maand"), [s]);
  const r = rainSummary(d.rain);
  const { agenda, reistijd, afval } = d.daily;
  const wk = ctx.wk;
  const lamp = d.lamps.find((l) => l.id === selId);
  const importing = (e.net ?? 0) > 0;
  const open = (v, id = null) => { setView(v); setSel(id); setTouch((x) => x + 1); };
  const back = () => { setView(null); setSel(null); };

  const energyLine = e.huis == null
    ? "Live verbruik verschijnt zodra Home Assistant gekoppeld is."
    : <>Je {importing ? "haalt" : "levert"} nu <em>{n.v} {n.u}</em> {importing ? "van het net" : "terug"}.{exp?.tomorrow != null ? <> Morgen ~<em>{nf(exp.tomorrow, 0)} kWh</em> zon verwacht.</> : null}</>;

  // ---------------- overzicht ----------------
  const overview = (
    <div className="wv-stage" onClick={() => setTouch((x) => x + 1)}>
      <div className="wv-top">
        <button className="wv-clockbtn" onClick={onExit} aria-label="Terug naar de app">
          <span className="num wv-clock">{time(now)}</span>
          <span className="mute wv-date">{longDate(now)}{d.forecast?.place?.name ? ` · ${d.forecast.place.name}` : ""}</span>
        </button>
        <div className="wv-glance">
          <div className="wv-gl"><span><i style={{ background: "var(--grid)" }} />Regen</span><b>{r ? r.text : "–"}</b></div>
          <div className="wv-gl"><span><i style={{ background: "var(--good)" }} />Afval</span><b>{afvalText(afval)}</b></div>
          <div className="wv-gl"><span><i style={{ background: "var(--car)" }} />Vertrek</span><b>{ctx.depLabel}</b></div>
        </div>
      </div>

      <div className="wv-grid">
        <Tile cls="wv-energie" tag="⚡ Energie" onOpen={() => open("energie")}>
          <p className="wv-concl">{energyLine}</p>
          <div className="wv-big"><span className="num">{h.v}</span><span className="mute">{h.u} huis{e.live ? "" : " · voorbeeld"}</span></div>
          <svg className="wv-flow" width="100%" height="56" viewBox="0 0 400 56" aria-hidden="true">
            <circle cx="28" cy="28" r="20" fill="none" stroke="var(--sunf)" strokeWidth="2" opacity={e.zon > 20 ? 1 : 0.35} />
            <text x="28" y="32" textAnchor="middle" fontSize="11" fill="var(--sunf)">zon</text>
            <circle cx="200" cy="28" r="24" fill="var(--chip)" stroke="var(--ink)" strokeOpacity=".5" strokeWidth="2" />
            <text x="200" y="32" textAnchor="middle" fontSize="11" fill="var(--ink)">huis</text>
            <circle cx="372" cy="28" r="20" fill="none" stroke="var(--grid)" strokeWidth="2" />
            <text x="372" y="32" textAnchor="middle" fontSize="11" fill="var(--grid)">net</text>
            <path className={e.zon > 20 ? "flow" : ""} d="M50 28 H174" style={{ stroke: e.zon > 20 ? "var(--sunf)" : "var(--bar)", strokeWidth: 3 }} strokeDasharray="2 7" strokeLinecap="round" />
            <path className={`flow${importing ? "" : " out"}`} d={importing ? "M350 28 H226" : "M226 28 H350"} style={{ stroke: importing ? "var(--grid)" : "var(--sunf)", strokeWidth: 3 }} />
          </svg>
          <div className="wv-trio">
            <div><span style={{ color: "var(--sunf)" }}>Zon</span><b className="num">{z.v} {z.u}</b><small>{kwh(s.todayWh)} kWh vandaag</small></div>
            <div><span style={{ color: "var(--grid)" }}>Net</span><b className="num">{n.v} {n.u}</b><small>{importing ? "afname" : "teruglevering"}</small></div>
            <div><span style={{ color: "var(--sunf)" }}>{s.year}</span><b className="num">{nf(s.ytd / 1000, 0)} kWh</b><small>{s.prevYtd ? `${s.ytd >= s.prevYtd ? "+" : ""}${Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100)}% vs ${s.prevYear}` : "zon dit jaar"}</small></div>
          </div>
          {s.all.length > 0 && !short && (
            <div className="wv-trend">
              <div className="wv-row"><span className="mute">Zon per maand · <span style={{ fontSize: 11 }}>grijs = vorig jaar</span></span>{month.kpi && <span className="num" style={{ color: month.kpi.pct >= 0 ? "var(--good)" : "var(--bad)", fontSize: 13 }}>{month.kpi.pct >= 0 ? "+" : "−"}{Math.abs(month.kpi.pct)}% deze maand</span>}</div>
              <Bars bars={month.bars} height={64} fmt={(v) => (v == null ? "–" : `${kwh(v)} kWh`)} />
            </div>
          )}
          {pr && (
            <div className="wv-price">
              <div className="wv-row"><span className="mute">Stroomprijs nu</span><span style={{ color: "var(--grid)", fontSize: 12 }}>goedkoopst {pr.min.tomorrow ? "morgen " : ""}{hh(pr.min.hour)}:00 · {euro(pr.min.price)}</span></div>
              <span className="num wv-pnow">{pr.now ? euro(pr.now.price) : "–"}</span>
              <PriceBars pr={pr} height={short ? 40 : 84} />
              {!short && <span className="mute" style={{ fontSize: 11 }}>Per uur vandaag{pr.hasTomorrow ? " en morgen" : ""} · blauw = goedkoop, amber = duur, omrand = nu</span>}
            </div>
          )}
        </Tile>

        <Tile cls="wv-auto" tag="🚗 Skoda" onOpen={() => open("auto")}>
          <p className="wv-concl">{plan.need < 0.5 ? <>Vol genoeg: <em>{nf(car.soc)}%</em>.</> : <>{hl.big.replace("Klaar om", "Klaar")} voor <em>{ctx.depLabel}</em>.</>}</p>
          <div className="wv-autorow">
            <CarRing car={car} size={short ? 66 : 100} />
            <div className="wv-kv">
              <div><span>Bereik</span><b className="num">{car.range != null ? `${nf(car.range)} km` : "–"}</b></div>
              <div><span>Zon</span><b className="num">{plan.sunShare}%</b></div>
              <div><span>Kabel</span><b>{car.plugged ? "erin" : "los"}</b></div>
            </div>
          </div>
          {!short && <div className="wv-btns" onClick={(ev) => ev.stopPropagation()}>
            <button className={`wv-pill${car.climate ? " on" : ""}`} onClick={() => d.carAction("climate")}>{car.climate ? "Stop verwarmen" : "Voorverwarmen"}</button>
            <button className={`wv-pill${ctx.mode === "direct" ? " on" : ""}`} onClick={() => ctx.setMode(ctx.mode === "direct" ? "zon" : "direct")}>{ctx.mode === "direct" ? "Plan volgen" : "Nu vol"}</button>
          </div>}
        </Tile>

        <Tile cls="wv-morgen" tag="📅 Agenda" onOpen={() => open("agenda")}>
          <div className="wv-vrow"><span>Agenda</span><b>{agenda.start?.includes("T") ? agenda.start.split("T")[1].slice(0, 5) : agenda.start} {agenda.title}</b></div>
          <div className="wv-vrow"><span>Reistijd</span><b>{nf(reistijd.min)} min{wk ? ` · vertrek ${wk.depart}` : ""}</b></div>
          <div className="wv-vrow"><span>Laden klaar</span><b>{wk?.ready || time(ctx.readyBy)}</b></div>
          <div className="wv-vrow"><span>Afval</span><b>{afvalText(afval)}</b></div>
        </Tile>

        <Tile cls="wv-lampen" tag="💡 Lampen" onOpen={() => open("lampen")}>
          <p className="wv-concl"><em>{countOn(d.lamps)}</em> van {countAll(d.lamps)} aan</p>
          <div className="wv-plan" onClick={(ev) => ev.stopPropagation()}>
            <FloorPlan lamps={d.lamps} onPick={(id) => open("lampen", id)} maxHeight={short ? vh - 190 : 430} />
          </div>
          <div className="wv-btns" onClick={(ev) => ev.stopPropagation()}>
            {!short && <button className="wv-pill" onClick={() => d.runScene("avond")}>Avond</button>}
            <button className="wv-pill" onClick={() => { setScene(null); d.allOff(); }}>Alles uit</button>
          </div>
        </Tile>
      </div>
    </div>
  );

  // ---------------- details ----------------
  let sheet = null;
  if (view === "lampen")
    sheet = (
      <Sheet tag="💡 Lampen · begane grond" cls="wv-lampen" now={now} onBack={back}>
        <div className="wv-body" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
          <div className="wv-panel" style={{ padding: 12, justifyContent: "center" }}>
            <FloorPlan lamps={d.lamps} selId={selId} onPick={(id) => { setSel(selId === id ? null : id); setTouch((x) => x + 1); }} maxHeight={vh - (short ? 90 : 130)} maxWidth={560} />
          </div>
          <div className="wv-col">
            {lamp ? <LampPanel d={d} lamp={lamp} /> : <div className="wv-panel"><p className="mute" style={{ margin: 0, fontSize: 14 }}>Tik op een lamp in de plattegrond voor helderheid{d.lamps.some((l) => l.type === "color") ? ", kleur of wittint" : ""}. Lampen die alleen kunnen dimmen, krijgen alleen een helderheidsschuif.</p></div>}
            <div className="wv-panel" style={{ gap: 10 }}>
              <span className="mute" style={{ fontSize: 12 }}>Scènes</span>
              <Scenes d={d} scene={scene} setScene={setScene} />
              <button className="wv-pill" style={{ color: "var(--bad)", flex: "none" }} onClick={() => { setScene(null); d.allOff(); }}>Alles uit</button>
            </div>
          </div>
        </div>
      </Sheet>
    );
  if (view === "auto")
    sheet = (
      <Sheet tag="🚗 Skoda · laden en vertrek" cls="wv-auto" now={now} onBack={back}>
        <div className="wv-body" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.25fr)" }}>
          <div className="wv-col">
            <div className="wv-panel" style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
              <CarRing car={car} size={short ? 84 : 128} />
              <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-.02em" }}>{hl.big}</span>
                <span className="mute" style={{ fontSize: 13, lineHeight: 1.4 }}>{hl.small}</span>
              </div>
            </div>
            {wk && (
              <div className="wv-steps">
                <div><small>Laden klaar</small><b className="num">{wk.ready}</b></div>
                <div><small>Voorverwarmen</small><b className="num">{wk.preheat}</b></div>
                <div><small>Vertrek</small><b className="num">{wk.depart}</b></div>
                <div><small>Op werk</small><b className="num">{wk.arrive}</b></div>
              </div>
            )}
            <div className="wv-panel wv-kv" style={{ fontSize: 14, gap: 9 }}>
              <div><span>Bereik</span><b className="num">{car.range != null ? `${nf(car.range)} km` : "–"}</b></div>
              <div><span>Kabel</span><b>{car.plugged ? "in de auto" : "niet aangesloten"}</b></div>
              <div><span>Laadlimiet</span><b className="num">{car.target}%</b></div>
              <div><span>Deuren</span><b>{car.unlocked ? "open" : "op slot"}</b></div>
              {!car.live && <small className="mute">Auto-waarden zijn voorbeeld tot Home Assistant gekoppeld is.</small>}
            </div>
          </div>
          <div className="wv-scroll"><PlanCard d={d} ctx={ctx} /></div>
        </div>
      </Sheet>
    );
  if (view === "agenda")
    sheet = (
      <Sheet tag="📅 Agenda · morgen" cls="wv-morgen" now={now} onBack={back}>
        <div className="wv-body" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
          <div className="wv-col">
            <div className="wv-panel" style={{ gap: 4 }}>
              <span className="mute" style={{ fontSize: 12 }}>Eerstvolgende afspraak{agenda.live ? "" : " · voorbeeld"}</span>
              <span style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-.02em" }}>{agenda.start?.includes("T") ? agenda.start.split("T")[1].slice(0, 5) : agenda.start} {agenda.title}</span>
            </div>
            {wk && (
              <div className="wv-steps">
                <div><small>Laden klaar</small><b className="num">{wk.ready}</b></div>
                <div><small>Voorverwarmen</small><b className="num">{wk.preheat}</b></div>
                <div><small>Vertrek</small><b className="num">{wk.depart}</b></div>
                <div><small>Op werk</small><b className="num">{wk.arrive}</b></div>
              </div>
            )}
          </div>
          <div className="wv-col">
            <div className="wv-panel wv-kv" style={{ fontSize: 15, gap: 10 }}>
              <div><span>Reistijd</span><b className="num">{nf(reistijd.min)} min</b></div>
              <div><span>Vertrek</span><b>{ctx.depLabel}</b></div>
              <div><span>Afval</span><b>{afvalText(afval)}</b></div>
              <div><span>Regen</span><b>{r ? r.text : "–"}</b></div>
              <div><span>Zon morgen</span><b className="num">{exp?.tomorrow != null ? `~${nf(exp.tomorrow, 0)} kWh` : "–"}</b></div>
            </div>
            <p className="mute" style={{ margin: 0, fontSize: 12, lineHeight: 1.4 }}>Vertrek en laadtijden komen uit je werkweek (Laden). De wekker gaat zoveel minuten vóór vertrek als je daar hebt ingesteld.</p>
          </div>
        </div>
      </Sheet>
    );
  if (view === "energie")
    sheet = (
      <Sheet tag="⚡ Energie · trends" cls="wv-energie" now={now} onBack={back}>
        <div className="wv-body" style={{ gridTemplateColumns: "minmax(0,1.45fr) minmax(0,1fr)" }}>
          <div className="wv-panel" style={{ gap: 12 }}>
            <p className="wv-concl" style={{ fontSize: 20 }}>{solarHeadline(s)}</p>
            <div className="seg" role="group" aria-label="Periode" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
              {PERIODS.map(([k, l]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}
            </div>
            <p className="mute" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.4 }}>{series.text}</p>
            <Bars bars={series.bars} height={short ? 150 : Math.max(220, vh - 420)} fmt={(v) => (v == null ? "–" : `${kwh(v)} kWh`)} showEvery={1} />
            <div className="legend"><span><i style={{ background: "var(--sunf)" }} />{s.year}</span>{series.bars.some((b) => b.prev != null) && <span><i style={{ background: "var(--bar)" }} />vorig jaar</span>}</div>
          </div>
          <div className="wv-col">
            <div className="wv-panel" style={{ gap: 12 }}>
              <DeltaBar label={`Zon ${s.year} t/m vandaag`} pct={s.prevYtd ? Math.round(((s.ytd - s.prevYtd) / s.prevYtd) * 100) : null} better="higher" base={s.prevYear} />
              {series.kpi && <DeltaBar label={series.kpi.label} pct={series.kpi.pct} better="higher" base="" />}
              <div className="wv-kv" style={{ fontSize: 14, gap: 8 }}>
                <div><span>Vandaag</span><b className="num">{kwh(s.todayWh)} kWh{exp?.today != null ? ` / ~${nf(exp.today, 0)} verwacht` : ""}</b></div>
                <div><span>Morgen</span><b className="num">{exp?.tomorrow != null ? `~${nf(exp.tomorrow, 0)} kWh` : "–"}</b></div>
                <div><span>Beste dag</span><b className="num">{s.best ? `${kwh(s.best.wh)} kWh` : "–"}</b></div>
              </div>
            </div>
            {pr && (
              <div className="wv-panel" style={{ gap: 8, flex: 1 }}>
                <div className="wv-row"><span className="mute" style={{ fontSize: 12 }}>Stroomprijs {pr.hasTomorrow ? "vandaag + morgen" : "vandaag"}</span><span className="num" style={{ fontSize: 13 }}>nu {pr.now ? euro(pr.now.price) : "–"}</span></div>
                <div style={{ marginTop: "auto" }}><PriceBars pr={pr} height={short ? 80 : Math.max(110, vh - 560)} /></div>
                <span className="mute" style={{ fontSize: 12 }}>Blauw = goedkoop, amber = duur. Goedkoopst: {pr.min.tomorrow ? "morgen " : ""}{hh(pr.min.hour)}:00 ({euro(pr.min.price)}).</span>
              </div>
            )}
          </div>
        </div>
      </Sheet>
    );

  return (
    <div className="wv" onPointerDown={() => setTouch((x) => x + 1)}>
      {overview}
      {sheet}
    </div>
  );
}
