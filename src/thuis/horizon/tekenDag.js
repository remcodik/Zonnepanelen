// De horizon: boven de lijn wat het dak levert, eronder wat huis en auto vragen.
import { clamp, STAP, N, verdeling } from "./model.js";
import { P } from "../icons.jsx";
import { hx, mix, rgb, lucht, inkt, AUTO, PALET, FONT } from "./kleur.js";

const ICO = { zon: P.zon, stekker: P.stekker };

// L = maten uit de pagina: { W, H, mid:{y,h}, flow:{x0,x1,l:[y,y],r:[y,y,y]}, pad }
export function tekenDag(g, L, D, t, f, ts, donker) {
  const pal = PALET[donker ? "donker" : "licht"];
  const { W, H, mid, pad } = L;
  const as = mid.y + mid.h - 16; // uurlabels
  const hy = Math.round(mid.y + (as - mid.y) * 0.54);
  const boven = hy - mid.y, onder = as - 14 - hy;
  const X = (q) => (q / 24) * W;
  const alt = D.alt(t), sk = lucht(alt, D.cloud, donker);
  const A = (h) => hy - (h * Math.min(boven, 200)) / 62;
  const K = Math.min(boven / 2.7, onder / 3.6);
  const u = (v) => K * Math.sqrt(Math.max(0, v));

  // Lucht en sterren
  let G = g.createLinearGradient(0, 0, 0, hy);
  G.addColorStop(0, rgb(sk[0])); G.addColorStop(0.6, rgb(sk[1])); G.addColorStop(1, rgb(sk[2]));
  g.fillStyle = G; g.fillRect(0, 0, W, hy);
  const st = clamp((-alt - 5) / 9, 0, 1) * (1 - D.cloud * 0.4);
  if (st > 0) for (let i = 0; i < (W * hy) / 2600; i++) {
    g.fillStyle = `rgba(255,255,255,${st * (0.35 + 0.4 * Math.abs(Math.sin(ts / 1400 + i)))})`;
    g.beginPath(); g.arc((i * 137.51) % W, (i * i * 7.3 + i * 41) % Math.max(40, hy - 40), 0.5 + (i % 5) * 0.22, 0, 7); g.fill();
  }

  // Baan van de zon
  g.strokeStyle = rgb(inkt(sk), 0.42); g.lineWidth = 1.3; g.setLineDash([1, 6]); g.lineCap = "round"; g.beginPath();
  let pen = false;
  for (let q = 0; q <= 24; q += 0.2) { const h = D.alt(q); if (h > -1) { if (pen) g.lineTo(X(q), A(h)); else g.moveTo(X(q), A(h)); pen = true; } else pen = false; }
  g.stroke(); g.setLineDash([]);
  if (alt > -3) {
    const x = X(t), y = A(alt), gl = g.createRadialGradient(x, y, 4, x, y, 90);
    gl.addColorStop(0, "rgba(255,226,150,.75)"); gl.addColorStop(1, "rgba(255,200,110,0)");
    g.save(); g.beginPath(); g.rect(0, 0, W, hy); g.clip(); g.fillStyle = gl; g.fillRect(x - 90, y - 90, 180, 180);
    g.fillStyle = alt > 6 ? "#fff6d8" : "#ffd08a"; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.restore();
  }

  // Grond
  const gd = clamp((alt + 6) / 14, 0, 1), g1 = mix(pal.nacht[0], pal.dag[0], gd), g2 = mix(pal.nacht[1], pal.dag[1], gd);
  G = g.createLinearGradient(0, hy, 0, H); G.addColorStop(0, rgb(g1)); G.addColorStop(1, rgb(g2));
  g.fillStyle = G; g.fillRect(0, hy, W, H - hy);

  // Heuvels: gemeten is vol, geschat iets lichter, na nu het lichtst (verwacht)
  const split = D.nu ?? 0, delen = [];
  for (let i = 0; i * STAP < split; i++) {
    const m = D.echt[i] ? 1 : D.gat[i] && !D.pv[i] ? 0 : 0.7, van = i * STAP, tot = Math.min(split, van + STAP), v = delen.at(-1);
    if (v?.[2] === m) v[1] = tot; else delen.push([van, tot, m]);
  }
  delen.push([split, 24, 0.45]);
  // Lichtgevend: een lijn met gloed en een verloop dat naar de horizon toe uitdooft. De gloed is een paar lijnen
  // over elkaar in plaats van een echte vervaging, want dit wordt 30 keer per seconde getekend.
  const gloed = (pad, c, m) => { g.lineJoin = g.lineCap = "round"; [[20, 0.04], [15, 0.05], [10, 0.07], [6, 0.12], [3, 1]].forEach(([w, o]) => { g.strokeStyle = !Array.isArray(c) ? c : rgb(c, o * (w === 3 ? Math.min(1, m + 0.25) : m)); g.globalAlpha = !Array.isArray(c) ? o * m : 1; g.lineWidth = w; g.beginPath(); pad(); g.stroke(); g.globalAlpha = 1; }); };
  const berg = (rand, c, diep, toon) => delen.forEach(([q0, q1, m]) => {
    if (q1 - q0 < 0.01 || !m) return;
    const i0 = Math.floor(q0 / STAP), i1 = Math.min(N, Math.ceil(q1 / STAP)), kl = hx(c);
    g.save(); g.beginPath(); g.rect(X(q0), diep > hy ? hy : 0, X(q1) - X(q0), H); g.clip();
    const v = g.createLinearGradient(0, diep, 0, hy); v.addColorStop(0, rgb(kl, 0.62 * m)); v.addColorStop(1, rgb(kl, 0.06 * m));
    g.fillStyle = v; g.beginPath(); g.moveTo(X(i0 * STAP), hy);
    for (let i = i0; i <= i1; i++) g.lineTo(X(i * STAP), rand(i));
    g.lineTo(X(i1 * STAP), hy); g.closePath(); g.fill();
    let los = true;
    gloed(() => { los = true; for (let i = i0; i <= i1; i++) { if (!toon(i)) { los = true; continue; } const px = X(i * STAP), py = rand(i), eind = i === i1 || !toon(i + 1); if (los) g.moveTo(px, py); else if (eind) g.lineTo(px, py); else g.quadraticCurveTo(px, py, (px + X((i + 1) * STAP)) / 2, (py + rand(i + 1)) / 2); los = false; } }, kl, m);
    g.restore();
  });
  const piek = (l) => { let m = 0.05; for (let i = 0; i <= N; i++) m = Math.max(m, l(i) || 0); return u(m); };
  berg((i) => hy - u(D.pv[i]), pal.zon, hy - piek((i) => D.pv[i]), (i) => D.pv[i] > 0.01);
  berg((i) => hy + u(D.hu[i]), pal.huis, hy + piek((i) => D.hu[i]), (i) => D.hu[i] > 0.01);
  // Laden: per laadbeurt één vlak onder het huis, met ronde hoeken en licht aan de onderkant.
  for (let i = 0; i <= N; i++) {
    if (!(D.car[i] > 0.05)) continue;
    const van = i; while (i < N && D.car[i + 1] > 0.05) i++;
    const m = van * STAP < split ? 1 : 0.5, kl = hx(pal.auto), x0 = X(van * STAP), x1 = Math.max(x0 + 8, X((i + 1) * STAP));
    let top = 0, bot = 0; for (let j = van; j <= i; j++) { top = Math.max(top, u(D.hu[j])); bot = Math.max(bot, u(D.hu[j] + D.car[j])); }
    const y0 = hy + top + 5, y1 = Math.max(y0 + 12, hy + bot), ro = Math.min(12, (x1 - x0) / 2, (y1 - y0) / 2);
    const verloop = (a, z) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, rgb(kl, a)); q.addColorStop(1, rgb(kl, z)); return q; };
    g.fillStyle = verloop(0.05 * m, 0.6 * m); g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, ro); g.fill();
    gloed(() => { g.moveTo(x0, y0 + ro); g.lineTo(x0, y1 - ro); g.arcTo(x0, y1, x0 + ro, y1, ro); g.lineTo(x1 - ro, y1); g.arcTo(x1, y1, x1, y1 - ro, ro); g.lineTo(x1, y0 + ro); }, verloop(0, 1), m);
  }

  // Niet gemeten overdag of 's avonds: een gat, met erbij waarom
  g.font = `500 12px ${FONT}`; g.textAlign = "center";
  const gaten = [];
  for (let i = 0; i * STAP < split; i++) if (D.gat[i]) { if (gaten.at(-1)?.[1] === i) gaten.at(-1)[1] = i + 1; else gaten.push([i, i + 1]); }
  gaten.filter(([a, z]) => (z - a) * STAP >= 0.4).forEach(([a, z]) => {
    const x0 = X(a * STAP), x1 = X(Math.min(split, z * STAP));
    g.save(); g.beginPath(); g.rect(x0, hy, x1 - x0, 12); g.clip(); g.strokeStyle = rgb(pal.zacht, 0.3); g.lineWidth = 1;
    for (let q = x0 - 12; q < x1; q += 6) { g.beginPath(); g.moveTo(q, hy + 12); g.lineTo(q + 12, hy); g.stroke(); }
    g.restore();
    if (x1 - x0 > 30) { g.fillStyle = rgb(pal.zacht, 0.82); g.fillText("geen meting", clamp((x0 + x1) / 2, 40, W - 40), hy + 27); }
  });

  // Licht valt op het dak, stroom zakt het huis in
  const x = X(t), use = f.hu + f.car;
  if (ts) for (let i = 0; i < 14; i++) {
    const q = (ts / 1500 + i / 14) % 1, o = Math.sin(q * Math.PI), dx = Math.sin(i * i * 7.1) * 14;
    if (f.pv > 0.05 && i < 4 + f.pv * 3) {
      const y0 = Math.min(A(alt) + 18, hy - 20);
      g.fillStyle = `rgba(255,214,120,${o})`; g.beginPath(); g.arc(x + dx, y0 + (hy - y0 - 10) * q, 1.7, 0, 7); g.fill();
    }
    if (i < 3 + use * 3) {
      g.fillStyle = f.car > 0.05 && i % 3 ? `rgba(255,205,215,${o})` : `rgba(225,246,255,${o})`;
      g.beginPath(); g.arc(x + dx * 0.7, hy + 4 + (u(use) + 16) * q, 1.6, 0, 7); g.fill();
    }
  }

  g.fillStyle = rgb(pal.ink, 0.85); g.fillRect(0, hy - 0.75, W, 1.5);
  D.events.forEach((e) => { g.beginPath(); g.arc(clamp(X(e.t), 6, W - 6), hy, 4, 0, 7); g.fillStyle = rgb(pal.ink); g.fill(); g.lineWidth = 2; g.strokeStyle = rgb(g1); g.stroke(); });

  // Het huis reist mee met de tijd. Ramen: rond nu (±30 min) de echte lampen uit Home Assistant
  // (brandt er één, dan geel); verder op de tijdlijn een gok op tijd van de dag.
  // Ernaast de Škoda (groen, SUV-silhouet). Vandaag altijd in beeld: thuis naast het huis, onbekend
  // iets verder en vaag, weg helemaal aan de rand van het scherm en vaag, met het woord erboven. Morgen alleen als er laden gepland is;
  // het roze bliksembolletje erboven betekent dat hij laadt. Laadt hij ergens anders, dan staat dat alleen rond nu bij de auto aan de rand.
  const b = L.huis, rondNu = D.offset === 0 && D.nu != null && Math.abs(t - D.nu) < 0.5 && D.lampenAan != null;
  const lit = rondNu ? D.lampenAan > 0 : alt < 0 && (t > 16 || t < 0.5 || (t > 6 && t < 9));
  const laadt = f.car > 0.05, auto = laadt || D.offset === 0;
  const vaag = auto && !laadt && D.autoPlek !== "thuis" ? D.autoPlek : null;
  const elders = vaag === "weg" && D.elders && Math.abs(t - D.nu) < 0.5, bol = laadt || elders;
  const w = b * 2, h = b * 0.82; // auto
  g.save(); const links = auto && x > W / 2; // auto aan de kant waar ruimte is, weg van de nu-lijn
  const min = b * (vaag ? 2.4 : 1), ruim = min + b * 2.3; // kleinste afstand huis tot auto, en de ruimte die dat vraagt
  const plek = clamp(x, links ? ruim : b * 1.1, W - (auto && !links ? ruim : b * 2.2)); // waar het huis staat
  const rand = pad + 25; // naast het zon- en stekkersymbool aan de rand
  const gat = vaag === "weg" ? Math.max(min, (links ? plek : W - plek) - rand - w) : min;
  g.translate(plek, hy);
  g.fillStyle = "#0b1022"; g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1; g.beginPath();
  [[-0.72, 0], [-0.72, -0.62], [-0.9, -0.62], [0, -1.25], [0.9, -0.62], [0.72, -0.62], [0.72, 0]].forEach(([p, q], i) => (i ? g.lineTo(b * p, b * q) : g.moveTo(b * p, b * q)));
  g.closePath(); g.fill(); g.stroke();
  if (lit) { g.shadowColor = "rgba(255,201,107,.8)"; g.shadowBlur = b * 0.5; }
  g.fillStyle = lit ? "#ffc96b" : "#2a3352"; g.fillRect(-b * 0.44, -b * 0.5, b * 0.32, b * 0.28); g.fillRect(b * 0.12, -b * 0.5, b * 0.32, b * 0.28);
  g.shadowBlur = 0;
  if (auto) {
    // Zijaanzicht SUV (Enyaq): lange motorkap, hoog dak, schuine achterklep. Neus wijst naar het huis.
    const ax = links ? -gat - w : gat, neus = links ? 1 : -1, mx = links ? 0 : w;
    if (vaag && !elders) g.globalAlpha = 0.5;
    const P = (pts) => { g.beginPath(); pts.forEach(([p, q], i) => { const X = ax + mx + neus * w * p - (links ? 0 : 0); return i ? g.lineTo(X, h * q) : g.moveTo(X, h * q); }); g.closePath(); };
    // p = 0 achterkant, 1 neus (in de rijrichting)
    P([[0, -0.2], [0, -0.66], [0.05, -0.86], [0.16, -1], [0.56, -1], [0.74, -0.68], [0.96, -0.6], [1, -0.46], [1, -0.2]]);
    g.fillStyle = "#3ccf7e"; g.fill(); g.strokeStyle = bol ? AUTO : "#1e7a4a"; g.lineWidth = bol ? 1.6 : 1; g.stroke();
    g.fillStyle = "#0b1022"; P([[0.17, -0.93], [0.35, -0.93], [0.35, -0.68], [0.1, -0.68], [0.08, -0.78]]); g.fill();
    P([[0.39, -0.93], [0.54, -0.93], [0.68, -0.68], [0.39, -0.68]]); g.fill();
    g.fillStyle = "#fff6c8"; P([[0.95, -0.58], [1, -0.5], [0.93, -0.5]]); g.fill();
    g.lineWidth = 1; g.strokeStyle = "rgba(255,255,255,.55)";
    [0.2, 0.8].forEach((p) => { g.beginPath(); g.arc(ax + mx + neus * w * p, -h * 0.22, h * 0.22, 0, 7); g.fillStyle = "#0b1022"; g.fill(); g.stroke();
      g.beginPath(); g.arc(ax + mx + neus * w * p, -h * 0.22, h * 0.09, 0, 7); g.fillStyle = "#8f9bcb"; g.fill(); });
    if (vaag) {
      g.globalAlpha = 1; g.font = `500 12px ${FONT}`; g.textAlign = "center"; g.fillStyle = rgb(inkt(sk), 0.9);
      g.fillText(vaag, ax + w / 2, -h - (elders ? b * 0.97 + 6 : 8));
    }
  }
  if (bol) {
    const cx = auto ? (links ? -gat - w / 2 : gat + w / 2) : b * 1.5, cy = auto ? -h - b * 0.55 : -b * 0.62, q = b * 0.42;
    g.fillStyle = AUTO; g.beginPath(); g.arc(cx, cy, q, 0, 7); g.fill(); g.fillStyle = "#0b1022"; g.beginPath();
    [[0.15, -0.7], [-0.45, 0.12], [-0.02, 0.12], [-0.15, 0.7], [0.45, -0.12], [0.02, -0.12]].forEach(([p, r]) => g.lineTo(cx + p * q, cy + r * q));
    g.closePath(); g.fill();
  }
  g.restore();

  // Uren, en aan de kant zonder huisje wat boven en onder de lijn staat
  g.font = `500 12px ${FONT}`; g.fillStyle = rgb(pal.zacht, 0.82);
  const step = W > 700 ? 3 : 6;
  for (let q = 0; q <= 24; q += step) { g.textAlign = q === 0 ? "left" : q === 24 ? "right" : "center"; g.fillText(String(q).padStart(2, "0"), q === 0 ? pad : q === 24 ? W - pad : X(q), as + 10); }
  const kant = x > W / 2, i0 = kant ? 0 : Math.round(N * 0.84), i1 = kant ? Math.round(N * 0.16) : N;
  const top = (l) => { let m = 0; for (let i = i0; i <= i1; i++) m = Math.max(m, l(i) || 0); return u(m); };
  // Zon = wat het dak levert, stekker = wat er verbruikt wordt.
  const teken = (d, y) => {
    g.save(); g.translate(kant ? pad : W - pad - 17, y); g.scale(17 / 24, 17 / 24);
    g.strokeStyle = g.fillStyle; g.lineWidth = 2.2; g.lineCap = g.lineJoin = "round"; g.stroke(new Path2D(d)); g.restore();
  };
  g.fillStyle = rgb(inkt(sk), 0.85); teken(ICO.zon, hy - 24 - top((i) => D.pv[i]));
  g.fillStyle = rgb(pal.zacht, 0.82); teken(ICO.stekker, Math.min(hy + 7 + top((i) => D.hu[i] + D.car[i]), as - 24));
  g.strokeStyle = rgb(pal.ink, 0.75); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, hy + 3); g.lineTo(x, as - 2); g.stroke();

  linten(g, L.flow, f, ts, pal);
}

// Linten van bron (zon, net) naar bestemming (huis, auto, terug naar net); dikte = vermogen.
function linten(g, q, f, ts, pal) {
  const v = verdeling(f), net = v.nh + v.na, zon = Math.max(f.pv, v.zh + v.za + v.zn), tot = zon + net;
  const T = clamp(8 + 9 * Math.sqrt(tot), 10, q.max * 0.6) / Math.max(tot, 0.001);
  const lo = [0, 0], ro = [0, 0, 0], ls = [zon, net].map((w) => w * T), rs = [f.hu, f.car, v.zn].map((w) => w * T);
  const bz = (k, a, b, c, d) => { const m = 1 - k; return m * m * m * a + 3 * m * m * k * b + 3 * m * k * k * c + k * k * k * d; };
  [[0, 0, v.zh], [0, 1, v.za], [0, 2, v.zn], [1, 0, v.nh], [1, 1, v.na]].filter((l) => l[2] > 0.004).forEach(([a, b, w0], n) => {
    const w = Math.max(2.5, w0 * T), y0 = q.l[a] - ls[a] / 2 + lo[a] + w / 2, y1 = q.r[b] - rs[b] / 2 + ro[b] + w / 2, m = (q.x0 + q.x1) / 2;
    lo[a] += w; ro[b] += w;
    const kl = hx([pal.zon, pal.net][a]), doel = hx([pal.huis, pal.auto, pal.net][b]), baan = () => { g.beginPath(); g.moveTo(q.x0, y0); g.bezierCurveTo(m, y0, m, y1, q.x1, y1); g.stroke(); };
    g.lineCap = "round";
    [[w + 18, 0.04], [w + 12, 0.06], [w + 6, 0.1], [w, 0.95]].forEach(([d, o]) => { const s = g.createLinearGradient(q.x0, 0, q.x1, 0); s.addColorStop(0, rgb(kl, o)); s.addColorStop(1, rgb(doel, o)); g.strokeStyle = s; g.lineWidth = d; baan(); });
    if (ts) for (let i = 0; i < 4; i++) {
      const k = (ts / (2600 - Math.min(1400, w0 * 180)) + i / 4 + n * 0.13) % 1;
      g.fillStyle = `rgba(255,255,255,${0.9 * Math.sin(k * Math.PI)})`; g.beginPath(); g.arc(bz(k, q.x0, m, m, q.x1), bz(k, y0, y0, y1, y1), Math.min(2.4, w / 2), 0, 7); g.fill();
    }
  });
}
