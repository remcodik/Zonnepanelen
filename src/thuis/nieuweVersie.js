// Een widget of de wandstand op de iPad blijft dagen open en zou anders nooit een nieuwe versie zien.
// Kijk daarom elk kwartier (en bij terugkomen) of de pagina op de server andere bestanden noemt, en herlaad dan als niemand bezig is.
const KEY = "thuis:versie", KWARTIER = 15 * 60000, RUST = 60000;
const bestanden = (doc) => [...doc.querySelectorAll('script[type="module"][src],link[rel="stylesheet"][href^="/assets/"]')].map((e) => e.getAttribute("src") || e.getAttribute("href")).filter((s) => s.startsWith("/assets/")).sort().join();

export function volgNieuweVersie(mag = () => true) {
  const nu = bestanden(document); // vóór er later nog iets bijgeladen wordt
  if (!nu) return; // ontwikkelserver
  let tik = 0;
  window.addEventListener("pointerdown", () => { tik = Date.now(); }, true);
  const kijk = async () => {
    const bezig = () => !mag() || document.visibilityState !== "visible" || Date.now() - tik < RUST || document.querySelector("dialog[open]");
    if (bezig()) return;
    try {
      const r = await fetch(location.pathname, { cache: "no-store" });
      if (!r.ok) return;
      const nieuw = bestanden(new DOMParser().parseFromString(await r.text(), "text/html"));
      // Per versie één keer: een oude kopie uit de cache mag geen rondje herladen geven.
      if (!nieuw || nieuw === nu || sessionStorage.getItem(KEY) === nieuw || bezig()) return;
      sessionStorage.setItem(KEY, nieuw);
      location.reload();
    } catch { /* geen verbinding: volgende keer */ }
  };
  setInterval(kijk, KWARTIER);
  document.addEventListener("visibilitychange", kijk);
}
