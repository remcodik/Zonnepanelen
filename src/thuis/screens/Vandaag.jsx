// Sobere "Vandaag"-kaart: regen (echt, Buienradar), afval, agenda + reistijd.
import { nf, nlDate, nlHour } from "../format.js";
import { rainSummary } from "../rain.js";
import { weerOp, metRadar, minMax, WOORD } from "../weer.js";
import WeerIco from "../WeerIco.jsx";
import { opDag, wanneer } from "../agenda.js";

function leaveAt(start, min) {
  const m = /^(\d{1,2}):(\d{2})/.exec(start?.includes("T") ? start.split("T")[1] : start || "");
  if (!m || min == null) return null;
  const t = Number(m[1]) * 60 + Number(m[2]) - min - 5;
  return `${String(Math.floor(((t + 1440) % 1440) / 60)).padStart(2, "0")}:${String(((t % 60) + 60) % 60).padStart(2, "0")}`;
}

const afspraakTijd = (a) => (a.start?.includes("T") ? a.start.split("T")[1].slice(0, 5) : a.start || "");

const afvalText = (a) => (a.days === 0 ? `Vandaag ${a.what}` : a.days === 1 ? `Morgen ${a.what} aan de weg` : a.days != null ? `${a.what} over ${a.days} dagen` : a.what);

function Row({ k, v, demo, children }) {
  return (
    <div className="row" style={{ padding: "11px 0" }}>
      <span className="mute" style={{ fontSize: 13, width: 64, flex: "none" }}>{k}</span>
      <span style={{ flex: 1, fontSize: 14, fontWeight: 500, minWidth: 0 }}>
        {v}
        {demo && <span className="mute" style={{ fontSize: 11, fontWeight: 400 }}> · voorbeeld</span>}
      </span>
      {children}
    </div>
  );
}

export default function Vandaag({ d, go }) {
  const r = rainSummary(d.rain);
  const { agenda, reistijd, afval } = d.daily;
  const nu = Date.now(), t = nlHour(nu) + new Date(nu).getMinutes() / 60, w = metRadar(weerOp(d.forecast, nlDate(nu), t), r), mm = minMax(d.forecast, nlDate(nu)), mo = minMax(d.forecast, nlDate(nu + 864e5));
  const lijst = d.agenda?.items ? opDag(d.agenda.items, Date.now(), 4) : null;
  const leave = leaveAt(agenda.start, reistijd.min);
  return (
    <div className="card" style={{ padding: "6px 20px" }}>
      {w && <Row k="Weer" v={<><WeerIco soort={w.soort} /> {w.temp}°, {WOORD[w.soort]}<span className="mute">{mm && `, vandaag ${mm.min} tot ${mm.max}°`}{mo && `, morgen ${mo.min} tot ${mo.max}°`}</span></>} />}
      <Row k="Regen" v={r ? r.text : d.rain?.place === null ? "Woonplaats invullen" : "–"}>
        {r && (
          <span style={{ display: "flex", gap: 1, alignItems: "flex-end", height: 18, width: 72 }} aria-hidden="true">
            {r.pts.map((p, i) => (
              <span key={i} style={{ flex: 1, borderRadius: 1, background: p.mm > 0.1 ? "var(--grid)" : "var(--chip)", height: Math.max(2, Math.min(18, 3 + p.mm * 4)) }} />
            ))}
          </span>
        )}
      </Row>
      <Row k="Afval" v={afvalText(afval)} demo={!d.live && !afval.live} />
      <Row k="Agenda" v={lijst ? (lijst.length ? lijst.map((x) => <span key={`${x.start}${x.title}`} className="ag-regel"><span className="num mute">{wanneer(x, Date.now())}</span> {x.title}</span>) : "Geen afspraken") : `${afspraakTijd(agenda)} ${agenda.title}`} demo={!d.live && !agenda.live}>
        {go && <button className="act-link" onClick={() => go("nu", "agenda")}>{d.agenda?.none ? "Koppelen" : "Alles"}</button>}
      </Row>
      {(reistijd.live || !d.live) && <Row k="Reistijd" v={`${nf(reistijd.min)} min naar werk${leave ? ` · vertrek ${leave}` : ""}`} demo={!reistijd.live} />}
    </div>
  );
}
