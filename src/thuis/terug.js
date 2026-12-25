// Terug in beeld na de achtergrond. Op de iPhone komt visibilitychange bij een app op het beginscherm
// niet altijd door. Daarom ook pageshow en focus, en een tik die merkt dat de klok heeft stilgestaan.
const TIK = 5000;
const luisteraars = new Set();
let vorige = 0, tik = Date.now(), timer = null;

function meld() {
  tik = Date.now();
  if (document.visibilityState !== "visible" || tik - vorige < 2000) return;
  vorige = tik;
  luisteraars.forEach((fn) => fn());
}
function klopt() {
  const gat = Date.now() - tik;
  tik = Date.now();
  if (gat > TIK * 3) meld();
}
const zicht = () => { if (document.visibilityState === "visible") meld(); else vorige = 0; };

// Roept fn aan zodra de app weer in beeld komt. Geeft een functie terug om te stoppen.
export function bijTerugkomst(fn) {
  if (!luisteraars.size) {
    tik = Date.now();
    timer = setInterval(klopt, TIK);
    document.addEventListener("visibilitychange", zicht);
    window.addEventListener("pageshow", meld);
    window.addEventListener("focus", meld);
  }
  luisteraars.add(fn);
  return () => {
    luisteraars.delete(fn);
    if (luisteraars.size) return;
    clearInterval(timer);
    document.removeEventListener("visibilitychange", zicht);
    window.removeEventListener("pageshow", meld);
    window.removeEventListener("focus", meld);
  };
}
