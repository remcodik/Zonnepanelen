// Wekker: wektijd = vertrek − X min. Met één tik via de iPhone-opdracht "Thuis wekker",
// of elke avond automatisch via een Opdrachten-automatisering die /api/thuis/wake leest.
import { useEffect, useState } from "react";
import { useWerkweek, setWeek, useTravel, upcoming, homeWakeOn, toMin, fromMin, syncWeek } from "../werkweek.js";
import { time } from "../format.js";
import { useKlok, klokTekst, klokPrompt } from "../klok.jsx";

const SHORTCUT = "Thuis wekker";
const dayLabel = (u) => (u.dayOffset === 0 ? "vandaag" : u.dayOffset === 1 ? "morgen" : new Date(`${u.date}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "long" }));

const STEPS = [
  ["Opdrachten > Automatisering > +", "Kies Tijdstip, 21:00, Dagelijks, en zet Voer direct uit aan."],
  ["Actie: Haal inhoud van URL op", "Plak de wekker-link hieronder."],
  ["Actie: Als", "Inhoud van URL is niet geen."],
  ["Actie: Maak wekker", "Tijd = Inhoud van URL, label Werk. Zet hem binnen Als."],
];

const CAR_STEPS = [
  ["Opdrachten > Automatisering > +", "Kies CarPlay, Maakt verbinding, en zet Voer direct uit aan."],
  ["Actie: Haal inhoud van URL op", "Plak de route-link hieronder."],
  ["Actie: Als", "Inhoud van URL begint met https."],
  ["Actie: Open URL's", "URL = Inhoud van URL. Zet hem binnen Als."],
];

export function Steps({ steps }) {
  return steps.map(([t, s], i) => (
    <div key={t} style={{ display: "flex", gap: 12 }}>
      <span className="num" style={{ width: 22, height: 22, borderRadius: 11, flex: "none", display: "grid", placeItems: "center", fontSize: 12, background: "var(--chip)" }}>{i + 1}</span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <b style={{ fontSize: 14, fontWeight: 500 }}>{t}</b>
        <span className="mute" style={{ fontSize: 12, lineHeight: 1.45 }}>{s}</span>
      </span>
    </div>
  ));
}

// Controle in Klok: twee prompts om te plakken, dan weet het startscherm of de wekker echt aan staat.
function KlokKoppelen({ url, copy }) {
  const k = useKlok();
  const t = klokTekst(k);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <b style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>Controleren of de wekker echt aan staat</b>
      {t && <span style={{ fontSize: 14 }}>{t.kop}{t.sub && <span className="mute">, {t.sub}</span>}</span>}
      {k?.lijst && <span className="mute" style={{ fontSize: 14, lineHeight: 1.45 }}>Doorgegeven door je iPhone: {k.lijst.length ? k.lijst.map((w) => (w.label ? `${w.hm} (${w.label})` : w.hm)).join(", ") : "geen wekker aan"}.{k.lijst.some((w) => w.ruw) && ` Herhaling niet herkend in: ${k.lijst.filter((w) => w.ruw).map((w) => `"${w.ruw}"`).join(", ")}.`}</span>}
      <span className="mute" style={{ fontSize: 12, lineHeight: 1.45 }}>Plak de prompt in Opdrachten &gt; Automatisering &gt; +. De eerste controleert elke avond. De tweede kijkt opnieuw zodra je Klok sluit, dus ook als je een wekker uitzet.</span>
      <button className="pill" onClick={() => copy(klokPrompt(url, "elke dag om 21:05"), "Prompt")}>Kopieer prompt 1: elke avond</button>
      <button className="pill" onClick={() => copy(klokPrompt(url, "elke keer als ik de app Klok sluit"), "Prompt")}>Kopieer prompt 2: na Klok sluiten</button>
    </div>
  );
}

// setup = Instellingen: minuten voor vertrek + automatisering. Anders (Laden): wektijd + knop.
export default function Wekker({ d, setup, go }) {
  const week = useWerkweek();
  const tr = useTravel(week);
  const [url, setUrl] = useState(null);
  const [help, setHelp] = useState(!!setup);
  useEffect(() => { syncWeek().then((r) => setUrl(r?.wakeUrl || null)); }, []);
  if (!week.on) return null;

  const fallback = d.daily.reistijd?.min ?? week.fallbackMin;
  const nowMin = toMin(time(Date.now()));
  const next = upcoming(week, tr.map, fallback, 5, nowMin, true)
    .map((u) => ({ ...u, wake: u.home ? homeWakeOn(week, u.date) : fromMin(toMin(u.depart) - week.wake) }))
    .find((u) => u.wake && (u.dayOffset > 0 || toMin(u.wake) > nowMin));
  if (!next && !setup) return null;
  const wake = next ? next.wake : "–";
  const run = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}&input=text&text=${encodeURIComponent(wake)}`;
  const copy = (link, what) => navigator.clipboard?.writeText(link).then(() => d.say(`${what} gekopieerd`));

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 14, flex: "none", display: "grid", placeItems: "center", background: "color-mix(in srgb, var(--sun) 18%, transparent)" }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--sun)" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="13" r="7" /><path d="M12 10v3l2 1.5M5 4 2.5 6.5M19 4l2.5 2.5" /></svg>
        </span>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
          <span className="mute" style={{ fontSize: 12 }}>{next ? `Berekende wektijd ${dayLabel(next)}` : "Wekker"}</span>
          <span className="num" style={{ fontSize: 30, fontWeight: 600, letterSpacing: "-.03em", lineHeight: 1 }}>{wake}</span>
        </div>
        <span className="mute" style={{ fontSize: 12, textAlign: "right", lineHeight: 1.4 }}>{next?.home ? "thuiswerken" : <>{next && <>vertrek {next.depart}<br /></>}{week.wake} min ervoor</>}</span>
      </div>

      {setup && <div className="seg" role="radiogroup" aria-label="Wekker voor vertrek" style={{ display: "flex", gap: 6 }}>
        {[20, 30, 45, 60].map((m) => (
          <button key={m} className={`badge${week.wake === m ? " on" : ""}`} aria-pressed={week.wake === m} onClick={() => setWeek({ wake: m })}
            style={{ flex: 1, border: 0, cursor: "pointer", padding: "8px 0", fontSize: 13, background: week.wake === m ? "var(--ink)" : "var(--chip)", color: week.wake === m ? "var(--bg)" : "var(--ink)" }}>{m} min</button>
        ))}
      </div>}

      {!setup && next && <a className="pill" href={run} style={{ textAlign: "center", textDecoration: "none" }}>Zet wekker op {wake}</a>}
      {!setup && go && <button className="badge" style={{ border: 0, cursor: "pointer", alignSelf: "flex-start" }} onClick={() => go("instellingen", "werk")}>Wekker instellen</button>}
      {setup && <span className="mute" style={{ fontSize: 11, lineHeight: 1.45, marginTop: -6 }}>
        De knop "Zet wekker" staat in Laden en opent de opdracht "{SHORTCUT}" op je iPhone (eenmalig aanmaken: Ontvang tekst als invoer, actie Maak wekker met Opdrachtinvoer). De wekker gaat ook op je Apple Watch.
      </span>}

      {setup && <b style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>Elke avond vanzelf instellen</b>}
      {setup && help && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Steps steps={STEPS} />
          {url ? (
            <button className="pill" onClick={() => copy(url, "Wekker-link")}>Kopieer wekker-link</button>
          ) : (
            <span className="banner">De wekker-link verschijnt zodra inloggen aan staat (APP_PASSWORD in Vercel) en je ingelogd bent.</span>
          )}
          <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>
            Zet de acties in de automatisering zelf, niet via "Voer opdracht uit": alleen dan draait hij zonder te vragen. De link geeft alleen de wektijd, of "geen" als er morgen geen werkdag is. Elke avond komt er een nieuwe wekker bij; oude, uitgeschakelde kun je in Klok opruimen.
          </span>
        </div>
      )}

      {setup && url && <KlokKoppelen url={url} copy={copy} />}

      {setup && url && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <b style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>Route vanzelf openen in de auto</b>
          <Steps steps={CAR_STEPS} />
          <button className="pill" onClick={() => copy(`${url}&format=route`, "Route-link")}>Kopieer route-link</button>
          <span className="mute" style={{ fontSize: 11, lineHeight: 1.45 }}>
            Werkt alleen op werkdagen met een bestemming, van 3 uur vóór tot 30 min na je aankomsttijd. Is je iPhone vergrendeld, dan kan iOS vragen om eerst te ontgrendelen.
          </span>
        </div>
      )}
    </div>
  );
}
