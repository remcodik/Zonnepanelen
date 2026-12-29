// Kleurhulpjes voor de tekeningen (canvas).
export const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
export const rgb = (a, o = 1) => `rgba(${a.map((v) => Math.round(v)).join(",")},${o})`;
const lum = (c) => { const l = c.map((v) => { v /= 255; return v < 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };

export const ZON = "#ffb627", HUIS = "#86cfe6", AUTO = "#f2718b", NET = "#8f9bcb";
export const FONT = '"Familjen Grotesk",Geist,system-ui,sans-serif';

// Alles op Dag dat met licht of donker meegaat. In licht zijn de tinten op de grond dieper, anders vallen ze weg.
export const PALET = {
  donker: { zon: ZON, huis: HUIS, auto: AUTO, net: NET, ink: [255, 255, 255], zacht: [226, 232, 250], nacht: [[10, 13, 32], [6, 8, 22]], dag: [[31, 45, 58], [15, 24, 34]] },
  licht: { zon: "#c77700", huis: "#2f86a3", auto: "#c23a5c", net: "#55619c", ink: [15, 20, 48], zacht: [62, 69, 100], nacht: [[232, 230, 232], [239, 237, 232]], dag: [[238, 234, 222], [243, 241, 234]] },
};

// Lucht: [zonshoogte in graden, boven, midden, onder]. De zon loopt in beide gelijk op; in licht blijft de avond licht, in donker de middag donker.
const LUCHT = {
  licht: [[-18, "#bcc6e4", "#d0d6ec", "#e6e3ef"], [-8, "#bac5e6", "#d5d3ea", "#f0dbe0"], [-1, "#b4c4e4", "#dccfe2", "#fbcdae"], [4, "#a9c6de", "#cfdbe2", "#ffdcae"], [15, "#a3c4d8", "#c6dae2", "#eee6d2"], [62, "#7fbbe0", "#b3daec", "#e6f3f2"]],
  donker: [[-18, "#070a1c", "#0d1230", "#1b2350"], [-8, "#101840", "#26305f", "#5b4f80"], [-1, "#1e2a58", "#464a7c", "#b4684f"], [4, "#1d3560", "#3b5680", "#a47a58"], [15, "#1b3f6b", "#2c5a83", "#5f7f92"], [62, "#1a4a7c", "#2a6694", "#4d89a8"]],
};
export function lucht(alt, bewolkt, donker) {
  const L = LUCHT[donker ? "donker" : "licht"];
  let i = 0;
  while (i < L.length - 2 && alt > L[i + 1][0]) i++;
  const f = Math.max(0, Math.min(1, (alt - L[i][0]) / (L[i + 1][0] - L[i][0])));
  return [1, 2, 3].map((j) => {
    const m = mix(hx(L[i][j]), hx(L[i + 1][j]), f), g = (m[0] + m[1] + m[2]) / 3;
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
