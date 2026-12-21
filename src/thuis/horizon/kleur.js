// Kleurhulpjes voor de tekeningen (canvas).
export const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
export const rgb = (a, o = 1) => `rgba(${a.map((v) => Math.round(v)).join(",")},${o})`;
const lum = (c) => { const l = c.map((v) => { v /= 255; return v < 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };

export const ZON = "#ffb627", HUIS = "#86cfe6", AUTO = "#f2718b", NET = "#8f9bcb";
export const FONT = '"Familjen Grotesk",Geist,system-ui,sans-serif';

// Lucht: [zonshoogte in graden, boven, midden, onder]
const LUCHT = [[-18, "#070a1c", "#0d1230", "#1b2350"], [-8, "#101840", "#26305f", "#5b4f80"], [-1, "#3b4c80", "#7a6f98", "#f0936a"], [4, "#7d9dbd", "#b9c4cc", "#ffc98c"], [15, "#a3c4d8", "#c6dae2", "#eee6d2"], [62, "#7fbbe0", "#b3daec", "#e6f3f2"]];
export function lucht(alt, bewolkt) {
  let i = 0;
  while (i < LUCHT.length - 2 && alt > LUCHT[i + 1][0]) i++;
  const f = Math.max(0, Math.min(1, (alt - LUCHT[i][0]) / (LUCHT[i + 1][0] - LUCHT[i][0])));
  return [1, 2, 3].map((j) => {
    const m = mix(hx(LUCHT[i][j]), hx(LUCHT[i + 1][j]), f), g = (m[0] + m[1] + m[2]) / 3;
    return mix(m, [g, g, g + 6], bewolkt * 0.7);
  });
}
// Tekstkleur die op die lucht leesbaar is.
export const inkt = (l) => (lum(l[0]) > 0.18 ? [11, 18, 36] : [255, 255, 255]);

// Canvas op de juiste scherpte zetten; geeft de 2D-context in css-pixels.
export function scherp(el, w, h) {
  const r = Math.min(2, window.devicePixelRatio || 1), W = Math.round(w * r), H = Math.round(h * r);
  if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
  const g = el.getContext("2d");
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}
