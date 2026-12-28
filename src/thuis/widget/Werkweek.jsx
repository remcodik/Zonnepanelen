// Tegel Werkweek: bestemming en rijtijd per dag. Een tik opent een venster om die dag aan te passen,
// met dezelfde knoppen en opslag als Instellingen > Werkweek en wekker in de app (werkweek.js).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addDays, kortNaam, nlDate } from "../format.js";
import { useWerkweek, useTravel, setWeek, syncWeek, BEWAARD, weekBekend, destFor, dayPlan, isWorkday, holidayOff, weekday, homeWakeTime } from "../werkweek.js";
import { bijTerugkomst } from "../terug.js";
import { QuickDest, Geldt } from "../screens/WorkWeek.jsx";
import DestPicker from "../screens/DestPicker.jsx";
import { Ico } from "./HuisTegels.jsx";
import { Head } from "./Kop.jsx";

const WD = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const TAS = "M4 8h16v11H4zM9 8V5h6v3M4 13h16";
const PEN = "M5 19l1-4L16 5l3 3L9 18z";
const dagTekst = (date, o) => new Date(`${date}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", ...o });

// Maandag t/m vrijdag van deze week. Valt er deze week niets meer te werken (weekend, vakantie),
// dan de eerste week waarin dat wel zo is.
function toonMaandag(week, today) {
  const dezeWeek = addDays(today, -((weekday(today) + 6) % 7));
  for (let i = 0; i < 12; i++) {
    const ma = addDays(dezeWeek, i * 7);
    if ([0, 1, 2, 3, 4].some((n) => addDays(ma, n) >= today && isWorkday(week, addDays(ma, n)))) return ma;
  }
  return dezeWeek;
}

// Waarom een dag vrij is, en of dat hier per dag terug te draaien is.
function vrij(week, date) {
  if (isWorkday(week, date)) return null;
  if (week.offUntil && date <= week.offUntil) return { kort: "vakantie", tekst: `Vakantie t/m ${dagTekst(week.offUntil, { day: "numeric", month: "long" })}.` };
  const feest = holidayOff(week, date);
  if (week.skip.includes(date)) return { kort: "vrij", tekst: "Vrij genomen.", werk: () => setWeek((w) => ({ skip: w.skip.filter((x) => x !== date) })) };
  if (feest) return { kort: "vrij", tekst: `${feest}, vrij.`, werk: () => setWeek((w) => ({ work: [...(w.work || []), date] })) };
  return { kort: "vrij", tekst: week.on ? "Geen vaste werkdag." : "Je werkweek staat uit." };
}

export default function Werkweek({ onApp }) {
  const week = useWerkweek(), tr = useTravel(week), today = nlDate();
  const [sync, setSync] = useState(null); // null = bezig, true = gelijk met de server, false = niet gelukt
  const [open, setOpen] = useState(null); // { date, ma }: de week blijft staan zolang het venster open is
  const haal = () => syncWeek(true).then((r) => setSync(r.at != null));
  useEffect(() => { haal(); return bijTerugkomst(haal); }, []);
  const ma = open?.ma || toonMaandag(week, today), dagen = [0, 1, 2, 3, 4].map((n) => addDays(ma, n));
  const eerste = dagen.find((x) => isWorkday(week, x)) || ma;
  // Eerst de laatste stand ophalen: anders overschrijft een wijziging hier wat je elders hebt aangepast.
  const kies = (date) => { setSync(null); setOpen({ date, ma }); haal(); };
  const klaar = sync || weekBekend();
  const rijen = dagen.map((date) => {
    const v = vrij(week, date), dest = v ? null : destFor(week, date);
    return { date, v, naam: v ? v.kort : dest?.home ? "Thuis" : kortNaam(dest?.name) || "kies bestemming", min: dest && !dest.home ? tr.map[date]?.min : null };
  });
  const lang = rijen.some((x) => x.naam.length > 15); // één lettermaat voor alle dagen
  return (
    <>
      <Head ico={<Ico d={TAS} />} color="var(--car)" right={klaar ? <>{ma > today ? `vanaf ${dagTekst(eerste, { day: "numeric", month: "short" })}` : `om ${week.arrive}`} <Ico d={PEN} /></> : null}>Werkweek</Head>
      {!klaar ? <div className="wg-note">{sync === null ? "Laden…" : "Werkweek is nu niet te laden."}</div> : (
        <div className="wg-ww">
          {rijen.map(({ date, v, naam, min }) => {
            return (
              <button key={date} disabled={date < today} onClick={() => kies(date)} aria-label={`${dagTekst(date, { weekday: "long", day: "numeric", month: "long" })}: ${naam}, aanpassen`}
                className={`wg-wrow${lang ? " lang" : ""}${date === today ? " today" : ""}${date < today ? " past" : ""}${v ? " vrij" : ""}`}>
                <span className="wg-wd">{WD[weekday(date)]}</span>
                <span className="wg-wdest">{naam}</span>
                <span className="wg-wmin num">{min ? `${min}′` : ""}</span>
              </button>
            );
          })}
        </div>
      )}
      {open && createPortal(<Venster week={week} tr={tr} dagen={dagen} date={open.date} today={today} sync={sync} opnieuw={() => kies(open.date)} setDate={(date) => setOpen({ date, ma })} onClose={() => setOpen(null)} onApp={onApp} />, document.body)}
    </>
  );
}

function Venster({ week, tr, dagen, date, today, sync, opnieuw, setDate, onClose, onApp }) {
  const ref = useRef();
  const [zoek, setZoek] = useState(false);
  const [bewaard, setBewaard] = useState(null);
  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);
  useEffect(() => {
    const f = (e) => setBewaard(e.detail);
    window.addEventListener(BEWAARD, f);
    return () => window.removeEventListener(BEWAARD, f);
  }, []);
  const v = vrij(week, date), dest = destFor(week, date), n = { date, dest, home: Boolean(dest?.home) };
  const t = tr.map[date], p = dayPlan(week, t?.min ?? week.fallbackMin);
  const uitleg = v ? v.tekst : n.home ? (week.homeWake ? `Thuiswerken, wekker ${homeWakeTime(week)}.` : "Thuiswerken, geen wekker.") : dest ? `Vertrek ${p.depart}, ${p.travel} min rijden${t?.min ? "" : " (schatting)"}. Op werk om ${week.arrive}.` : "Nog geen bestemming gekozen.";
  return (
    <dialog ref={ref} className="wg-venster" aria-label="Werkweek aanpassen" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="wg-vin">
        <header><b>{dagTekst(date, { weekday: "long", day: "numeric", month: "long" })}</b><button className="pill on" onClick={() => ref.current.close()}>Klaar</button></header>
        <div className="seg" role="group" aria-label="Dag" style={{ gridTemplateColumns: `repeat(${dagen.length},minmax(0,1fr))` }}>
          {dagen.map((x) => <button key={x} disabled={x < today} aria-pressed={x === date} onClick={() => { setDate(x); setZoek(false); }}>{WD[weekday(x)]} {Number(x.slice(8))}</button>)}
        </div>
        {sync === null ? <p className="note">Laden…</p> : !sync ? (
          <><p className="note">Je werkweek is nu niet op te halen. Aanpassen kan pas als dat weer lukt.</p><button className="pill" onClick={opnieuw}>Probeer opnieuw</button></>
        ) : (
          <>
            <p className="note">{uitleg}</p>
            {v ? v.werk && <button className="pill" onClick={v.werk}>Toch werken</button>
              : zoek ? <DestPicker key={date} date={date} week={week} onClose={() => setZoek(false)} />
                : <div><QuickDest n={n} week={week} onMore={() => setZoek(true)} /><Geldt n={n} week={week} /><button className="pill" onClick={() => setWeek((w) => ({ skip: [...w.skip, date] }))}>Vrij nemen</button></div>}
            {!zoek && (
              <label className="wg-vak"><span>Vakantie t/m</span>
                <span><input type="date" min={today} value={week.offUntil || ""} onChange={(e) => setWeek({ offUntil: e.target.value || null })} />{week.offUntil && <button className="pill" onClick={(e) => { e.preventDefault(); setWeek({ offUntil: null }); }}>Wis</button>}</span>
              </label>
            )}
          </>
        )}
        <footer><span role="status">{bewaard == null ? "" : bewaard ? "Opgeslagen" : "Opslaan is niet gelukt. Open dit venster straks opnieuw."}</span><a href="/thuis/#instellingen/werk" onClick={onApp}>Werkdagen en tijden</a></footer>
      </div>
    </dialog>
  );
}
