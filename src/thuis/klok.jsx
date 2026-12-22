// De wekker die echt aan staat in Klok op de iPhone (niet de berekende wektijd).
// De iPhone-opdracht geeft de lijst door; hier alleen lezen, met altijd de controletijd erbij.
import { useEffect, useState } from "react";
import { getJson } from "./api.js";
import { nlDate, addDays, time } from "./format.js";

export function useKlok() {
  const [k, setK] = useState(null);
  useEffect(() => {
    const load = () => document.visibilityState === "visible" && getJson("/api/thuis/klok").then(setK).catch(() => setK({ verdict: "weg" }));
    load();
    const t = setInterval(load, 2 * 60000);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", load); };
  }, []);
  return k;
}

const wanneer = (date) => (date === nlDate() ? "vandaag" : date === addDays(nlDate(), 1) ? "morgen" : "");
function gezien(ts) {
  const dag = nlDate(ts) === nlDate() ? "" : nlDate(ts) === addDays(nlDate(), -1) ? "gisteren " : `${new Date(ts).toLocaleDateString("nl-NL", { weekday: "short", timeZone: "Europe/Amsterdam" })} `;
  return `${dag}${time(ts)}`;
}

// { kop, sub, soort: "goed" | "fout" | "stil" }
export function klokTekst(k) {
  if (!k) return null;
  const sub = k.checkedAt ? `controle ${gezien(k.checkedAt)}` : "";
  const n = k.next, plan = k.expected?.hm;
  switch (k.verdict) {
    case "ok": return { kop: `Wekker aan: ${wanneer(n.date)} ${n.hm}`, sub, soort: "goed" };
    case "laat": return { kop: `Wekker ${n.hm}, ${k.late} min te laat`, sub, soort: "fout" };
    case "mist": return { kop: `Geen wekker voor ${plan}`, sub, soort: "fout" };
    case "vaag": return { kop: `Wekker ${n.hm}, dag niet zeker`, sub, soort: "fout" };
    case "fout": return { kop: "Wekkerlijst is onleesbaar", sub, soort: "fout" };
    case "oud": return { kop: "Wekker niet zeker", sub: `laatste ${sub}`, soort: "fout" };
    case "geen": return { kop: n ? `Wekker ${wanneer(n.date)} ${n.hm}` : "Geen wekker aan", sub, soort: "stil" };
    case "nooit": return { kop: "Wekker nog niet gekoppeld", sub: "tik om te koppelen", soort: "stil" };
    default: return { kop: "Wekker niet te controleren", sub: "geen verbinding", soort: "fout" };
  }
}

export function WekkerStand({ k, go, className = "", style }) {
  const t = klokTekst(k);
  if (!t) return null;
  return (
    <button className={`klok ${t.soort} ${className}`} style={style} onClick={() => go("instellingen", "werk")}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {t.soort === "goed" ? <path d="M5 13l4.500 4.500L19 7" /> : t.soort === "fout" ? <path d="M12 4v10M12 19v.5" /> : <><circle cx="12" cy="13" r="7" /><path d="M12 10v3l2 1.500" /></>}
      </svg>
      <b>{t.kop}</b>
      {t.sub && <span>{t.sub}</span>}
    </button>
  );
}

// Kant-en-klare tekst voor Apple Intelligence in Opdrachten > Automatisering.
export const klokPrompt = (wakeUrl, wanneerTekst) => `Maak een automatisering die ${wanneerTekst} direct wordt uitgevoerd, zonder te vragen en zonder melding.
1. Zoek alle wekkers in Klok die ingeschakeld zijn.
2. Maak voor elke wekker één regel tekst: uren:minuten | label | herhaaldagen. Als de wekker niet herhaalt, schrijf dan nooit bij herhaaldagen.
3. Voeg alle regels samen tot één tekst, elke wekker op een nieuwe regel.
4. Haal de inhoud op van deze URL met methode POST en een JSON-verzoek met één tekstveld "wekkers" dat die tekst bevat:
${wakeUrl.replace("/wake?", "/klok?")}
Doe stap 4 ook als er geen wekkers zijn. Laat het tekstveld dan leeg.`;
