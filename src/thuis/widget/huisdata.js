// Gegevens voor de tegels Agenda en taken, Auto, Huis, Nu aan, Boodschappen en Doelen. Dezelfde routes en hetzelfde rekenwerk als de
// app, elk los opgehaald: is de Pi even weg, dan blijven agenda en zon gewoon staan. Afspraken en taken worden
// niet op het toestel bewaard; van het huis blijft de laatst gemeten stand staan, met de tijd erbij.
import { useEffect, useMemo, useState } from "react";
import { getJson } from "../api.js";
import { leesLaatst, bewaarLaatst } from "../laatst.js";
import { energieLive, autoLive } from "../nu.js";
import { bijTerugkomst } from "../terug.js";

const MIN = 60000;
const BRONNEN = { // naam: [route, elke … ms]
  stand: ["/api/thuis/state", 30000],
  verbruik: ["/api/thuis/verbruik", 15 * MIN],
  doelen: ["/api/thuis/doelen", 15 * MIN],
  instellingen: ["/api/settings", 60 * MIN],
  agenda: ["/api/thuis/agenda", 5 * MIN],
  taken: ["/api/thuis/herinneringen", 5 * MIN],
  boodschappen: ["/api/thuis/boodschappen", 5 * MIN],
};
const NODIG = {
  huis: ["stand", "verbruik", "doelen"], zonweek: ["stand"], auto: ["stand"], agenda: ["agenda", "taken"], aan: ["stand"], boodschappen: ["boodschappen"], doelen: ["verbruik", "doelen", "instellingen"],
};

// ids = de tegels in beeld. Geeft per bron { data, fout }; data blijft bij een fout de vorige.
export function useHuisData(on, ids) {
  const [r, setR] = useState({});
  const namen = [...new Set(ids.flatMap((id) => NODIG[id] || []))].sort().join(" ");
  useEffect(() => {
    if (!on || !namen) return;
    let weg = false;
    const bezig = new Set();
    const haal = async (naam, opnieuw) => {
      if (bezig.has(naam) && !opnieuw) return;
      bezig.add(naam);
      try {
        const data = await getJson(BRONNEN[naam][0]);
        if (naam === "stand" && data.mode === "fout") throw new Error(data.error);
        if (weg) return;
        if (naam === "stand" && data.mode === "live") bewaarLaatst(data);
        setR((x) => ({ ...x, [naam]: { data, fout: null } }));
      } catch (e) {
        if (!weg) setR((x) => ({ ...x, [naam]: { data: x[naam]?.data ?? null, fout: e.message } }));
      } finally { bezig.delete(naam); }
    };
    const lijst = namen.split(" ");
    lijst.forEach((n) => haal(n));
    const klokken = lijst.map((n) => setInterval(() => document.visibilityState === "visible" && haal(n), BRONNEN[n][1]));
    const klaar = bijTerugkomst(() => lijst.forEach((n) => haal(n, true)));
    return () => { weg = true; klokken.forEach(clearInterval); klaar(); };
  }, [on, namen]);

  // Pi weg of nog bezig: de laatst gemeten stand, met `oud` = van wanneer. Nooit voorbeeldcijfers.
  return useMemo(() => {
    const s = r.stand, vers = s?.data?.mode === "live" ? s.data : null;
    const laatst = vers || (s?.data?.mode === "demo" ? null : leesLaatst());
    const oud = laatst && Date.now() - laatst.fetched_at > 5 * MIN ? laatst.fetched_at : null;
    return {
      ...r, oud,
      wacht: !s && !laatst, // nog niets binnen
      states: laatst?.states || null,
      verbruikers: laatst?.devices || [],
      energie: laatst ? energieLive(laatst.states, null) : null,
      auto: laatst ? autoLive(laatst.states) : null,
    };
  }, [r]);
}
