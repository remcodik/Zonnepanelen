// Blikvanger in Alles op één scherm op de iPad: waar de stroom nu vandaan komt en waar hij heen gaat.
// Het landschap is een stilstaande tekening. Alleen de lichtjes op de lijnen, de wieken en de zonnegloed bewegen, als losse
// lagen met alleen transform en opacity: die schuift de iPad zelf, zonder steeds opnieuw te tekenen.
// Meer vermogen = dikkere lijn en snellere lichtjes. Bij "minder beweging" staat alles stil.
import { useEffect, useRef } from "react";
import { nf, nlDate, nlHour, power, time } from "../format.js";
import { useThema } from "../thema.js";
import { laadStatus } from "../laadstatus.js";
import WeerIco from "../WeerIco.jsx";
import { weerVers, WOORD } from "../weer.js";

const B = 520, H = 480, GROND = 326; // maten van de tekening
// lucht, heuvel en ver: [avond of nacht, zon laag, zon hoog]
const PALET = {
  donker: { zon: "#FFC247", net: "#86CFE6", terug: "#5FE0A0", auto: "#F2718B", ink: "#fff", zacht: "#C3CEE6", grond: ["#16243F", "#0A1124"], draad: "#0A1026", maan: "#E9EDFA",
    boven: ["#0A1030", "#2A2F63", "#1E4C82"], onder: ["#1B2450", "#B8604F", "#4C86B4"], ver: ["#141C40", "#3B3A5E", "#2C5A7E"], heuvel: ["#101735", "#2A2D4E", "#234A66"],
    muur: "#1B2750", dak: "#0C1430", paneel: "#24346A", rand: "#3A4C8A", paneelZon: "#5B4B2A", raam: "#FFD27A", uit: "#0E1738", staaf: "#5E9BFF" },
  licht: { zon: "#E08A00", net: "#1F7391", terug: "#0F7147", auto: "#C23A5C", ink: "#0F1430", zacht: "#4F5672", grond: ["#EFF1EC", "#FFFFFF"], draad: "#4A5678", maan: "#FFFFFF",
    boven: ["#B9C4E3", "#C9CCE8", "#8FC4E8"], onder: ["#E3E1F0", "#FBD3B4", "#DDEFF6"], ver: ["#B3BEDC", "#C9C3D8", "#B4D3DC"], heuvel: ["#A3B0D0", "#B5B4CC", "#9CC4C0"],
    muur: "#FBF6EA", dak: "#3B4A78", paneel: "#24346A", rand: "#8FA0D6", paneelZon: "#8A6A1F", raam: "#FFC23F", uit: "#C5CEE2", staaf: "#3B78E0" },
};
const PAD = {
  net: "M84 232 Q150 292 206 266",
  terug: "M206 266 Q150 292 84 232",
  auto: "M322 306 C342 306 344 340 364 332 S380 308 392 306",
};
const pw = (w) => { const p = power(w); return `${p.v} ${p.u}`; };
const min = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const meng = (a, b, t) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)).join(",")})`;
// Stappen in plaats van watts: de lichtjes beginnen pas opnieuw als er echt iets verandert.
const stap = (w) => [50, 300, 800, 2000, 5000].filter((x) => w >= x).length;
const dik = (w) => 2.5 + 11 * Math.sqrt(Math.min(w, 11000) / 11000);
const STERREN = [[40, 60], [92, 118], [150, 52], [196, 132], [246, 84], [318, 58], [352, 140], [402, 92], [458, 62], [486, 150], [120, 176], [430, 176], [286, 150], [60, 200]];

const stil = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Lichtjes die langzaam over een lijn drijven.
function Lichtjes({ pad, kleur, niveau }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current, lijn = document.createElementNS("http://www.w3.org/2000/svg", "path");
    lijn.setAttribute("d", pad);
    const lang = lijn.getTotalLength(), n = 24;
    const plek = (t) => { const p = lijn.getPointAtLength(lang * t); return `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; };
    const frames = Array.from({ length: n + 1 }, (_, i) => ({ transform: plek(i / n), opacity: i === 0 || i === n ? 0 : i === 1 || i === n - 1 ? 0.5 : 1 }));
    const duur = [0, 9000, 7500, 6000, 5000, 4000][niveau], kids = [...el.children];
    if (stil()) { kids.forEach((k, i) => { k.style.transform = plek((i + 0.5) / kids.length); }); return; }
    const spel = kids.map((k, i) => k.animate(frames, { duration: duur, iterations: Infinity, delay: (-i / kids.length) * duur }));
    return () => spel.forEach((a) => a.cancel());
  }, [pad, niveau]);
  return <div ref={ref} style={{ color: kleur }}>{Array.from({ length: niveau + 1 }, (_, i) => <i key={i} className="st-licht" />)}</div>;
}

function Lijn({ d, w, kleur }) {
  return <g fill="none" stroke={kleur} strokeLinecap="round"><path d={d} strokeWidth={dik(w) + 7} opacity=".16" /><path d={d} strokeWidth={dik(w)} opacity=".6" /></g>;
}

function Tekst({ x, naam, waarde, extra, kleur, pal, anker = "middle" }) {
  return (
    <g textAnchor={anker}>
      <text x={x} y={GROND + 28} fontSize="13" fill={pal.zacht}>{naam}</text>
      <text x={x} y={GROND + 52} fontSize="23" fontWeight="600" fill={kleur || pal.ink}>{waarde}{extra && <tspan fontSize="13" fontWeight="500" fill={pal.zacht} dx="6">{extra}</tspan>}</text>
    </g>
  );
}

export default function Stroom({ data, h }) {
  const doos = useRef(), laag = useRef();
  const pal = PALET[useThema().dark ? "donker" : "licht"];
  // De bewegende laag heeft dezelfde maten als de tekening en schaalt net zo mee (alles in beeld, onderkant vast; lucht en grond lopen buiten de tekening door).
  useEffect(() => {
    const maat = () => {
      const { clientWidth: b, clientHeight: g } = doos.current, k = Math.min(b / B, g / H);
      laag.current.style.transform = `translate(${(b - B * k) / 2}px,${g - H * k}px) scale(${k})`;
    };
    const ro = new ResizeObserver(maat);
    ro.observe(doos.current);
    maat();
    return () => ro.disconnect();
  }, []);

  const w = weerVers(data);
  const e = h.energie, c = h.auto, now = Date.now(), live = Boolean(e) && !h.oud;
  const zon = Math.max(0, e?.zon || 0), net = e?.net ?? null, huis = e?.huis ?? null;
  const ca = e?.balans?.laag ? "± " : ""; // zon en huis geschat: de zonmeting loopt achter
  const haalt = net > 20 ? net : 0, levert = net < -20 ? -net : 0;
  const st = c?.soc != null ? laadStatus(c) : null, laadt = st?.bezig && c.laadBron !== "elders" && e?.auto > 100 ? e.auto : 0;

  // Zon op zijn plek tussen op- en ondergang; daarbuiten nacht.
  const l = data?.licht, nu = new Date(now), m = nlHour(now) * 60 + nu.getMinutes();
  const p = l ? (m - min(l.sunrise)) / (min(l.sunset) - min(l.sunrise)) : zon > 20 ? 0.5 : -1;
  const dag = p > 0 && p < 1, hoog = dag ? Math.sin(Math.PI * p) : 0, licht = Math.min(1, hoog / 0.6);
  const zx = 70 + 380 * p, zy = GROND - 8 - 190 * hoog;
  // De straal: een boog van de zon naar het dak.
  const sx = (zx + 265) / 2, sy = Math.min(zy, 236) - 16;
  // Het cijfer van de zon blijft weg van de mast en van de straal: tot de middag boven het dak, vlak rechts van de straal,
  // daarna rechts naast de zon en bij een lage middagzon erboven.
  const ochtend = zx < 265, onder = !ochtend && zy > 180;
  const naast = () => Math.max(250, ...Array.from({ length: 41 }, (_, i) => { const t = i / 40, a = (1 - t) ** 2, b = 2 * t * (1 - t), c2 = t * t; return a * zy + b * sy + c2 * 232 < 192 ? a * zx + b * sx + c2 * 265 + 27 : 0; }));
  const [lx, ly] = ochtend ? [naast(), 163] : onder ? [Math.min(440, zx), Math.min(zy - 62, 148)] : [zx + 32, zy - 6];
  const tint = ([nacht, laagte, top]) => (dag ? meng(laagte, top, licht) : nacht);
  const lucht = [tint(pal.boven), tint(pal.onder)];
  const straal = `M${zx.toFixed(0)} ${zy.toFixed(0)} Q${sx.toFixed(0)} ${sy.toFixed(0)} 265 232`;

  const ramen = huis == null ? 0 : 1 + [250, 500, 1000, 2000, 4000].filter((x) => huis >= x).length;
  const uitZon = huis != null && zon > 20 ? Math.min(1, zon / Math.max(1, huis + laadt)) : 0;
  const kop = !e ? (h.wacht ? "Laden…" : "De Pi is niet bereikbaar") : h.oud ? `Laatst gemeten om ${time(h.oud)}` : net == null ? "De stroommeter geeft niets door"
    : levert ? "Zon over: je levert terug" : uitZon >= 0.97 ? "Alles draait op de zon" : uitZon > 0 ? `${Math.max(1, Math.round(uitZon * 100))}% komt nu van de zon` : laadt ? "Je auto laadt van het net" : "Alles komt nu van het net";

  // Vandaag per uur, als laagjes in de grond.
  const v = h.verbruik?.data?.mode === "live" ? h.verbruik.data : null, today = nlDate(), uren = Array(24).fill(null);
  for (const [t, x] of v?.uren || []) if (nlDate(t) === today) uren[nlHour(t)] = x;
  const max = Math.max(0.4, ...uren), som = v?.dagen?.find((d) => d.date === today), doel = h.doelen?.data?.huis;
  const uitleg = !e ? kop : `${kop}. Zon ${ca}${pw(zon)}, ${levert ? `terug naar het net ${pw(levert)}` : `van het net ${pw(haalt)}`}, huis ${huis == null ? "onbekend" : ca + pw(huis)}${laadt ? `, auto ${pw(laadt)}` : ""}.${w ? ` Buiten ${w.temp} graden, ${WOORD[w.soort]}${w.regen ? `, ${w.regen}` : ""}.` : ""}`;

  return (
    <div className={`st${dag ? "" : " nacht"}`} ref={doos} role="img" aria-label={uitleg}>
      <svg viewBox={`0 0 ${B} ${H}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        <defs>
          <linearGradient id="st-lucht" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lucht[0]} /><stop offset="1" stopColor={lucht[1]} /></linearGradient>
          <linearGradient id="st-grond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={pal.grond[0]} /><stop offset="1" stopColor={pal.grond[1]} /></linearGradient>
        </defs>
        <rect x="-300" y="-400" width={B + 600} height={GROND + 400} fill="url(#st-lucht)" />
        {!dag && <g fill="#fff">{STERREN.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 ? 1 : 1.6} opacity={i % 2 ? 0.45 : 0.8} />)}<path d="M428 78a26 26 0 1 0 24 36 21 21 0 0 1-24-36z" fill={pal.maan} /></g>}
        {dag && <circle cx={zx} cy={zy} r="21" fill={meng("#FFA25C", "#FFD977", licht)} />}
        <path d={`M-300 ${GROND} V300 Q-60 262 90 292 T340 284 T600 280 T830 300 V${GROND}z`} fill={tint(pal.ver)} />
        <path d={`M-300 ${GROND} V314 Q40 296 200 312 T520 306 T830 314 V${GROND}z`} fill={tint(pal.heuvel)} />
        {/* molen in de verte; de wieken zitten in de bewegende laag */}
        <path d="M349 312l4-34h10l4 34zM352 278q6-9 12 0z" fill={pal.draad} />
        <rect x="-300" y={GROND} width={B + 600} height="300" fill="url(#st-grond)" />

        {live && zon > 20 && <Lijn d={straal} w={zon} kleur={pal.zon} />}
        {/* mast */}
        <g fill="none" stroke={pal.draad} strokeWidth="3" strokeLinejoin="round"><path d="M50 326 70 206 90 326M54 300 84 282M57 282 80 262M62 254 76 244M54 300 56 282M46 232h48M54 218h32M70 206v-6" /></g>
        <path d="M46 232Q-10 268-300 250" fill="none" stroke={pal.draad} strokeWidth="1.5" />
        <path d={PAD.net} fill="none" stroke={pal.draad} strokeWidth="1.5" />
        {live && haalt > 0 && <Lijn d={PAD.net} w={haalt} kleur={pal.net} />}
        {live && levert > 0 && <Lijn d={PAD.terug} w={levert} kleur={pal.terug} />}

        {/* huis: hoe meer het vraagt, hoe meer ramen branden */}
        <path d="M212 258h106v68H212z" fill={pal.muur} />
        <path d="M196 262 226 206h78l30 56z" fill={pal.dak} />
        <g fill={live && zon > 20 ? pal.paneelZon : pal.paneel} stroke={live && zon > 20 ? pal.zon : pal.rand} strokeWidth="1">
          {[0, 1, 2, 3].flatMap((i) => [0, 1].map((r) => { const y = 214 + r * 21, x = (a, yy) => 265 + (a - 2) * 17 * (1 + (yy - 206) * 0.0075); return <path key={`${i}${r}`} d={`M${x(i, y) + 1} ${y}H${x(i + 1, y) - 1}L${x(i + 1, y + 18) - 1} ${y + 18}H${x(i, y + 18) + 1}z`} />; }))}
        </g>
        {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={222 + (i % 3) * 32} y={270 + (i > 2 ? 28 : 0)} width="22" height="19" rx="2" fill={[4, 0, 2, 5, 1, 3][i] < ramen ? pal.raam : pal.uit} />)}

        {/* auto */}
        <g opacity={!c || c.home === false ? 0.35 : 1}>
          {laadt > 0 && live && <Lijn d={PAD.auto} w={laadt} kleur={pal.auto} />}
          <path d="M392 318v-13q0-7 8-8l12-2 14-15q3-3 8-3h34q6 0 9 4l10 15q5 2 5 8v14z" fill="#3FBF74" />
          <path d="M419 294l11-12h14v12zM449 282h17q4 0 6 3l6 9h-29z" fill="#0E1738" />
          <g fill="#0A1026" stroke="#93A0C2" strokeWidth="2.5"><circle cx="413" cy="318" r="8.5" /><circle cx="473" cy="318" r="8.5" /></g>
        </g>

        <g fontFamily="Geist, system-ui, sans-serif">
          {live && zon > 20 && <g textAnchor={onder ? "middle" : "start"}><text x={lx} y={ly} fontSize="13" fill={pal.ink}>Zon</text><text x={lx} y={ly + 23} fontSize="23" fontWeight="600" fill={pal.ink}>{ca}{pw(zon)}</text></g>}
          {e && <>
            <Tekst pal={pal} x={34} anker="start" naam={levert ? "Terug naar net" : "Van het net"} waarde={net == null ? "–" : pw(levert || haalt)} kleur={levert ? pal.terug : pal.net} />
            <Tekst pal={pal} x={265} naam="Huis" waarde={huis == null ? "–" : ca + pw(huis)} />
            <Tekst pal={pal} x={486} anker="end" naam={!c || c.soc == null ? "Auto" : c.laadBron === "elders" ? "Auto laadt elders" : c.home === false ? "Auto, weg" : laadt ? `Auto laadt, ${nf(c.soc)}%` : `Auto, ${st.kort}`} waarde={laadt ? pw(laadt) : c?.soc != null ? `${nf(c.soc)}%` : "–"} kleur={laadt ? pal.auto : null} />
          </>}
          {uren.some((x) => x != null) && <>
            {uren.map((x, i) => { const hh = x == null ? 2 : Math.max(3, (x / max) * 34); return <rect key={i} x={34 + i * 18.9} y={442 - hh} width="15.5" height={hh} rx="2" fill={pal.staaf} opacity={x == null ? 0.2 : x === max ? 1 : 0.55} />; })}
            <text x="34" y="460" fontSize="13" fill={pal.zacht}>Huis vandaag per uur</text>
            {som && <text x="486" y="460" fontSize="13" fontWeight="600" fill={pal.ink} textAnchor="end">{nf(som.huis, 1)}{doel ? ` van ${nf(doel, doel % 1 ? 1 : 0)}` : ""} kWh</text>}
          </>}
        </g>
      </svg>
      <div className="st-laag" ref={laag} aria-hidden="true">
        {dag && <span className="st-gloed" style={{ left: zx, top: zy, scale: String(0.55 + 0.45 * hoog) }} />}
        <span className={`st-wiek${haalt ? "" : " rust"}`} style={{ animationDuration: `${[40, 34, 28, 22, 18, 14][stap(haalt)]}s` }} />
        {live && zon > 20 && <Lichtjes key={`z${stap(zon)}`} pad={straal} kleur={pal.zon} niveau={Math.max(1, stap(zon))} />}
        {live && haalt > 0 && <Lichtjes key={`n${stap(haalt)}`} pad={PAD.net} kleur={pal.net} niveau={Math.max(1, stap(haalt))} />}
        {live && levert > 0 && <Lichtjes key={`t${stap(levert)}`} pad={PAD.terug} kleur={pal.terug} niveau={Math.max(1, stap(levert))} />}
        {live && laadt > 0 && <Lichtjes key={`a${stap(laadt)}`} pad={PAD.auto} kleur={pal.auto} niveau={Math.max(1, stap(laadt))} />}
      </div>
      <div className="st-kop"><b>{kop}</b>{w && <span><WeerIco soort={w.soort} />{w.temp}°{w.regen && ` · ${w.regen}`}</span>}</div>
    </div>
  );
}
