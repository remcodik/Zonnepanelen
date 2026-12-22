// Nachten niet thuis: tik ze aan en het laadplan slaat ze over. Wekker en reistijd blijven gelijk.
import { useWerkweek, setWeek, nightOf, toggleNight } from "../werkweek.js";
import { addDays } from "../format.js";

const NACHTEN = 14;
const kort = (date, o) => new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { ...o, timeZone: "UTC" });

export default function Logeren({ d, ctx }) {
  const week = useWerkweek();
  const van = nightOf();
  const t = ctx.trip;
  const kop = !t ? "Elke nacht thuis" : t.away ? `Weer thuis: ${t.tot}` : `${t.van[0].toUpperCase()}${t.van.slice(1)} weg, ${t.tot} terug`;
  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span className="mute" style={{ fontSize: 12 }}>Nachten niet thuis</span>
        <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: "-.02em" }}>{kop}</span>
      </div>
      <div role="group" aria-label="Nachten niet thuis" className="lg-nachten">
        {Array.from({ length: NACHTEN }, (_, i) => addDays(van, i)).map((date, i) => {
          const aan = week.nights.includes(date);
          return (
            <button key={date} aria-pressed={aan} aria-label={`Nacht van ${kort(date, { weekday: "long", day: "numeric", month: "long" })}`} onClick={() => toggleNight(date)}>
              <span>{i === 0 ? "nu" : kort(date, { weekday: "short" })}</span><b className="num">{Number(date.slice(8))}</b>
            </button>
          );
        })}
      </div>
      <span className="mute" style={{ fontSize: 12, lineHeight: 1.45 }}>Tik de nachten aan die je ergens anders slaapt. De app plant dan geen laadbeurt thuis en kijkt of de accu genoeg is tot je terug bent.</span>
      {t && (
        <>
          {t.let1
            ? <div className="banner" style={{ color: "var(--ink)" }}>{t.let1}</div>
            : <p className="note" style={{ fontSize: 14 }}>Je rijdt {t.kmTxt} tot je weer thuis bent. {t.away ? `Met ${Math.round(t.start)}% nu` : `Met ${Math.round(t.start)}% bij vertrek`} houd je {Math.round(t.end)}% over.</p>}
          {t.zetLimiet && t.nu && <button className="pill on" onClick={() => d.carAction("limit", t.zetLimiet)}>Zet laadlimiet op {t.zetLimiet}%</button>}
          <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>
            {t.let1 ? `Gerekend met ${t.kmTxt}. ` : ""}{!t.exact ? "Ritten zonder bekende afstand tellen als 70 km. " : ""}{!d.car.live ? "De accustand is een voorbeeld tot de Škoda gekoppeld is. " : ""}Ritjes ter plekke tellen niet mee; daarvoor blijft 10% over.{t.vrijVertrek && !t.away ? ` Op een vrije dag ga ik uit van vertrek om ${t.leave}.` : ""} Terug om {t.back}.
          </span>
        </>
      )}
      {(t || week.stayKm != null) && (
        <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <span>Van huis naar je logeerplek</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input className="set-in num" inputMode="numeric" placeholder="70" defaultValue={week.stayKm ?? ""} style={{ width: 72, textAlign: "right" }}
              onBlur={(e) => { const n = parseInt(e.target.value, 10); setWeek({ stayKm: n >= 0 && n <= 500 ? n : null }); }} /> km
          </span>
        </label>
      )}
    </div>
  );
}
