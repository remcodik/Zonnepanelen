// Het huis en de Škoda op de horizon. Alles in verhouding tot b, met de onderkant op y = 0.
import { hx, mix, rgb, AUTO, ZON } from "./kleur.js";

const vorm = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const verloop = (g, x0, y0, x1, y1, ...k) => { const v = g.createLinearGradient(x0, y0, x1, y1); k.forEach((c, i) => v.addColorStop(i / (k.length - 1), Array.isArray(c) ? rgb(c) : c)); return v; };
// Zachte lichtvlek: goedkoper dan een vervaagde schaduw, want dit wordt 30 keer per seconde getekend.
const schijn = (g, x, y, rx, ry, c, o) => {
  g.save(); g.translate(x, y); g.scale(1, ry / rx);
  const v = g.createRadialGradient(0, 0, 0, 0, 0, rx); v.addColorStop(0, rgb(c, o)); v.addColorStop(0.5, rgb(c, o * 0.35)); v.addColorStop(1, rgb(c, 0));
  g.fillStyle = v; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
};

// Kopgevel links, dak met panelen rechts. licht = er brandt een lamp, dag = 0 (nacht) tot 1, zon = kW van het dak.
export function tekenHuis(g, b, { licht, dag, zon }) {
  const k = (n, d) => mix(hx(n), hx(d), dag), warm = hx("#ffc35c");
  g.save(); g.scale(b, b); g.lineJoin = "round"; g.lineCap = "round";
  if (licht) schijn(g, 0, -0.35, 1.9, 1.1, warm, 0.34);
  // Zijgevel en kopgevel
  g.fillStyle = verloop(g, 0, -0.74, 0, 0, k("#35406f", "#cdd5e6"), k("#1b2347", "#a5b0cb")); g.fillRect(-0.1, -0.74, 1.14, 0.74);
  g.fillStyle = verloop(g, -1, -1.3, -0.3, 0, k("#5a68a6", "#ffffff"), k("#2a3462", "#d5dcea"));
  vorm(g, [[-1.08, 0], [-1.08, -0.72], [-0.58, -1.27], [-0.08, -0.72], [-0.08, 0]]); g.fill();
  // Dak met panelen; die lichten op als ze leveren
  const dak = (u, v) => [-0.58 + u * 1.2 + v * 0.53, -1.31 + v * 0.63];
  g.fillStyle = verloop(g, 0, -1.31, 0.3, -0.68, k("#2b3462", "#3c4874"), k("#141a3a", "#222b50"));
  vorm(g, [dak(0, 0), dak(1, 0), dak(1, 1), dak(0, 1)]); g.fill();
  const aan = Math.min(1, Math.sqrt(Math.max(0, zon) / 3)), glans = mix(hx("#4f63b8"), hx(ZON), aan), diep = mix(hx("#26306a"), hx("#e07a1c"), aan);
  g.fillStyle = verloop(g, -0.3, -1.3, 0.7, -0.7, mix(glans, [255, 255, 255], 0.25), glans, diep);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const u = 0.1 + i * 0.21, v = 0.13 + j * 0.38;
    vorm(g, [dak(u, v), dak(u + 0.18, v), dak(u + 0.18, v + 0.32), dak(u, v + 0.32)]); g.fill();
  }
  if (aan > 0.1) schijn(g, 0.3, -1, 1.1, 0.55, hx(ZON), 0.3 * aan);
  // Dakrand over de kopgevel
  g.strokeStyle = rgb(k("#8fa0e6", "#303b66")); g.lineWidth = 0.085;
  g.beginPath(); g.moveTo(-1.15, -0.67); g.lineTo(-0.58, -1.3); g.lineTo(-0.03, -0.69); g.stroke();
  // Ramen en deur
  const glas = licht ? verloop(g, 0, -0.9, 0, -0.1, "#fff0c2", "#ffbe55") : verloop(g, 0, -0.9, 0, -0.1, k("#3d4a85", "#8fb4d6"), k("#151c3e", "#4d6c98"));
  g.fillStyle = glas;
  [[-0.7, -0.96, 0.24, 0.22], [-0.93, -0.55, 0.3, 0.3], [0.1, -0.52, 0.36, 0.38], [0.52, -0.52, 0.36, 0.38]].forEach(([x, y, w, h]) => { g.beginPath(); g.roundRect(x, y, w, h, 0.04); g.fill(); });
  g.fillStyle = rgb(k("#131937", "#39456f")); g.beginPath(); g.roundRect(-0.47, -0.5, 0.24, 0.5, [0.05, 0.05, 0, 0]); g.fill();
  g.restore();
}

// Zijaanzicht van de Enyaq: lange motorkap, hoog dak, schuine achterklep. Ruimte 100 breed en 38 hoog; neus naar rechts
// als kant = 1, naar links als kant = -1. x = het midden, w = de lengte. bezig = hij laadt, rijdt = koplampen aan (weg in het donker).
export function tekenAuto(g, x, w, kant, { bezig, rijdt }) {
  g.save(); g.translate(x, 0); g.scale((w / 100) * kant, w / 100); g.translate(-50, 0); g.lineJoin = g.lineCap = "round";
  if (bezig) schijn(g, 50, -12, 74, 34, hx(AUTO), 0.5);
  g.fillStyle = "rgba(3,6,20,.35)"; g.beginPath(); g.ellipse(50, 0, 48, 2.6, 0, 0, 7); g.fill();
  // Koets
  g.beginPath(); g.moveTo(3, -7); g.quadraticCurveTo(0.5, -14, 2, -23); g.quadraticCurveTo(3, -26.5, 6, -28.5); g.lineTo(11.5, -36);
  g.bezierCurveTo(22, -39.5, 42, -39.5, 52, -36); g.quadraticCurveTo(61, -31.5, 68, -26); g.bezierCurveTo(80, -25.5, 92, -23.5, 96.5, -18.5);
  g.quadraticCurveTo(99.5, -14, 98, -7); g.closePath();
  g.fillStyle = verloop(g, 0, -38, 0, -6, "#a4ffce", "#3fdc8b", "#128a56"); g.fill();
  // Ruiten met een stijl ertussen
  g.fillStyle = verloop(g, 0, -36, 0, -26, "#31406f", "#0d1330");
  vorm(g, [[10.5, -27.5], [15.5, -34.8], [35.5, -36], [35.5, -26.8]]); g.fill();
  g.beginPath(); g.moveTo(38, -36); g.quadraticCurveTo(48, -36, 52, -33.8); g.lineTo(63, -26.2); g.lineTo(38, -26.7); g.closePath(); g.fill();
  // Lichtlijn op de flank en donkere onderrand
  g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1; g.beginPath(); g.moveTo(8, -23.5); g.quadraticCurveTo(50, -24.5, 90, -20.5); g.stroke();
  g.fillStyle = "#0c122b"; vorm(g, [[2.2, -10], [98.6, -10], [97.5, -5], [4, -5]]); g.fill();
  // Lampen
  if (rijdt) schijn(g, 99, -17, 20, 8, [255, 244, 205], 0.6);
  g.lineWidth = 2.4; g.strokeStyle = "#fff8d9"; g.beginPath(); g.moveTo(90, -20.2); g.lineTo(96.2, -17.6); g.stroke();
  g.strokeStyle = "#ff5a5f"; g.beginPath(); g.moveTo(3, -22.5); g.lineTo(9.5, -23); g.stroke();
  // Wielen
  [20, 79].forEach((p) => {
    g.fillStyle = "#0c122b"; g.beginPath(); g.arc(p, -8.5, 10.2, 0, 7); g.fill();
    g.fillStyle = "#1a2145"; g.beginPath(); g.arc(p, -8, 8, 0, 7); g.fill();
    g.strokeStyle = "#c6d0f2"; g.lineWidth = 1.5; g.beginPath(); g.arc(p, -8, 5.2, 0, 7); g.stroke();
    g.beginPath(); for (let i = 0; i < 5; i++) { const h = i * 1.2566 - 1.57; g.moveTo(p, -8); g.lineTo(p + Math.cos(h) * 5, -8 + Math.sin(h) * 5); } g.stroke();
  });
  g.restore();
}

// Laadkabel van het huis (x0) naar de klep achterop (x1), met licht dat meeloopt.
export function tekenKabel(g, b, x0, x1, ts) {
  const y0 = -b * 0.34, y1 = -b * 0.46, m = (x0 + x1) / 2, kl = hx(AUTO), lijn = (w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(m, b * 0.2, x1, y1); g.stroke(); };
  g.lineCap = "round"; lijn(6, rgb(kl, 0.16)); lijn(3.6, rgb(kl, 0.28)); lijn(1.7, rgb(mix(kl, [255, 255, 255], 0.35)));
  if (ts) { const q = (ts / 1100) % 1, r = 1 - q; g.fillStyle = `rgba(255,255,255,${Math.sin(q * Math.PI)})`; g.beginPath(); g.arc(r * r * x0 + 2 * r * q * m + q * q * x1, r * r * y0 + 2 * r * q * b * 0.2 + q * q * y1, 1.8, 0, 7); g.fill(); }
}

// Bliksem boven de auto: hij laadt.
export function tekenBliksem(g, x, y, r) {
  schijn(g, x, y, r * 2.1, r * 2.1, hx(AUTO), 0.5);
  g.fillStyle = verloop(g, 0, y - r, 0, y + r, "#ffae9a", AUTO); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = "#fff"; vorm(g, [[0.15, -0.68], [-0.42, 0.12], [-0.02, 0.12], [-0.15, 0.68], [0.42, -0.12], [0.02, -0.12]].map(([p, q]) => [x + p * r, y + q * r])); g.fill();
}
