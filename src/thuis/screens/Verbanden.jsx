import { BeforeAfter } from "../viz.jsx";
// Verbanden — nu nog voorbeelddata (zelfde als het ontwerp). Later uit de
// HA-historie: zon/verbruik per uur, gas per dag, nachtminimum, laadsessies.
const X = (h) => ((h / 24) * 318).toFixed(1), Y = (kw) => (130 - (kw / 5) * 128).toFixed(1);
const BASE = [0.18, 0.15, 0.15, 0.14, 0.15, 0.2, 0.35, 0.6, 0.5, 0.4, 0.35, 0.5, 0.7, 0.45, 0.4, 0.4, 0.5, 0.9, 1.4, 1.1, 0.8, 0.6, 0.4, 0.25, 0.18];

function dayProfile() {
  const zonP = [], useP = [];
  let sz = 0, su = 0, sm = 0, sm0 = 0;
  for (let h = 0; h <= 24; h++) {
    const z = h > 5 && h < 21 ? 4.9 * Math.pow(Math.sin((Math.PI * (h - 5)) / 16), 1.6) : 0;
    const u = BASE[h] + (h >= 11 && h <= 14 ? 3.9 : 0);
    zonP.push(`${X(h)} ${Y(z)}`);
    useP.push(`${X(h)} ${Y(u)}`);
    if (h < 24) {
      sz += z; su += u; sm += Math.min(z, u); sm0 += Math.min(z, BASE[h]);
    }
  }
  const zonLine = "M" + zonP.join(" L");
  return {
    self: Math.round((sm / sz) * 100), autarky: Math.round((sm / su) * 100), self0: Math.round((sm0 / sz) * 100),
    zonLine, zonArea: zonLine + " L318 130 L0 130 Z", useLine: "M" + useP.join(" L"),
    autoBand: `M${X(11)} 4 H${X(14)} V130 H${X(11)} Z`,
  };
}

const GT = [-3, -2, -1, 0, 0, 1, 2, 2, 3, 4, 4, 5, 5, 6, 7, 7, 8, 9, 10, 10, 11, 12, 13, 13, 14, 15, 16, 17, 18, 19];
const GN = [0.3, -0.4, 0.2, 0.5, -0.2, 0.1, -0.3, 0.4, 0, 0.2, -0.5, 0.3, -0.1, 0.4, -0.2, 0.1, 0.3, -0.3, 0.2, -0.1, 0, 0.2, -0.2, 0.1, 0.15, -0.1, 0.1, 0, 0.05, -0.05];
const gx = (t) => (30 + ((t + 5) / 25) * 286).toFixed(1), gy = (m) => (150 - (m / 8) * 144).toFixed(1);
const ML = "JFMAMJJASOND".split("");
const KG = [118, 104, 82, 48, 26, 15, 12, 12, 20, 46, 84, 38], KS = [64, 52, 30, 8, -6, -12, -14, -8, 6, 28, 52, 24];

export default function Verbanden() {
  const dp = dayProfile();
  const pts = GT.map((t, i) => ({ x: gx(t), y: gy(Math.max(0.4, Math.max(0.55, 0.42 * (16 - t)) + GN[i] * 0.6)) }));
  const fit = `M${gx(-3)} ${gy(7.98)} L${gx(14.7)} ${gy(0.55)} L${gx(20)} ${gy(0.55)}`;
  const ks = 0.55;
  return (
    <>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="mute" style={{ fontSize: 12 }}>Zon tegen verbruik · zonnige junidag</span>
          <h2 className="h2b">Hoeveel zon gebruik je zelf?</h2>
        </div>
        <div className="grid2">
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="num" style={{ fontSize: 34, fontWeight: 500, color: "var(--sun)", lineHeight: 1 }}>{dp.self}%</span>
            <span className="mute" style={{ fontSize: 12 }}>eigen verbruik van je zon</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="num" style={{ fontSize: 34, fontWeight: 500, lineHeight: 1 }}>{dp.autarky}%</span>
            <span className="mute" style={{ fontSize: 12 }}>van je verbruik uit eigen zon</span>
          </div>
        </div>
        <svg width="100%" viewBox="0 0 318 150" role="img" aria-label="Dagcurve zonnestroom en verbruik">
          <path d="M0 130 H318" style={{ stroke: "var(--line)" }} strokeWidth="1" />
          <path d="M0 66 H318" style={{ stroke: "var(--line)" }} strokeWidth="1" strokeDasharray="2 4" />
          <path d={dp.zonArea} style={{ fill: "var(--sunf)" }} opacity=".22" />
          <path d={dp.zonLine} fill="none" style={{ stroke: "var(--sunf)" }} strokeWidth="2" />
          <path d={dp.useLine} fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="2" strokeLinejoin="round" />
          <path d={dp.autoBand} style={{ fill: "var(--car)" }} opacity=".28" />
          <text x="2" y="62" fontSize="10" style={{ fill: "var(--mute)" }}>2,5 kW</text>
        </svg>
        <div className="mute" style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginTop: -8 }}>
          {["00", "06", "12", "18", "24"].map((t) => <span key={t} className="num">{t}</span>)}
        </div>
        <div className="legend">
          <span><i style={{ width: 10, height: 3, background: "var(--sunf)" }} />zon</span>
          <span><i style={{ width: 10, height: 3, background: "var(--ink)" }} />verbruik</span>
          <span><i style={{ width: 10, background: "var(--car)", opacity: 0.5 }} />auto laadt</span>
        </div>
        <BeforeAfter a={dp.self0} b={dp.self} la="zonder auto" lb="auto op zon" />
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="mute" style={{ fontSize: 12 }}>Gas per dag tegen buitentemperatuur</span>
          <h2 className="h2b">Elke graad kouder: +0,4 m³</h2>
        </div>
        <svg width="100%" viewBox="0 0 318 170" role="img" aria-label="Spreidingsdiagram gas tegen temperatuur">
          <path d="M30 150 H316 M30 6 V150" style={{ stroke: "var(--line)" }} strokeWidth="1" />
          <path d={fit} fill="none" style={{ stroke: "var(--gas)" }} strokeWidth="2" strokeDasharray="5 4" />
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" style={{ fill: "var(--gas)" }} opacity=".75" />)}
          <text x="26" y="12" fontSize="10" textAnchor="end" style={{ fill: "var(--mute)" }}>8</text>
          <text x="36" y="14" fontSize="10" style={{ fill: "var(--mute)" }}>m³ gas per dag</text>
          <text x="26" y="153" fontSize="10" textAnchor="end" style={{ fill: "var(--mute)" }}>0</text>
          <text x="30" y="166" fontSize="10" style={{ fill: "var(--mute)" }}>−5 °C</text>
          <text x="173" y="166" fontSize="10" textAnchor="middle" style={{ fill: "var(--mute)" }}>7,5 °C</text>
          <text x="316" y="166" fontSize="10" textAnchor="end" style={{ fill: "var(--mute)" }}>20 °C</text>
        </svg>
        <p className="note">Boven ~16 °C stopt de vloerverwarming en blijft alleen warm water over. Het gas komt uit je slimme meter (via HomeWizard), de temperatuur van Open-Meteo.</p>
      </div>

      <div className="grid2">
        <div className="tile" style={{ gap: 8 }}>
          <span className="k">Sluipverbruik</span>
          <span className="num" style={{ fontSize: 28, fontWeight: 500, lineHeight: 1 }}>142<span className="mute" style={{ fontSize: 14 }}> W</span></span>
          <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 30 }}>
            {[148, 142, 139, 151, 144, 140, 142].map((v, i) => <span key={i} style={{ flex: 1, borderRadius: 2, background: "var(--grid)", opacity: 0.75, height: Math.round(((v - 110) / 41) * 30) }} />)}
          </div>
          <span className="s">≈ 1.240 kWh per jaar, laagste nachtwaarde</span>
        </div>
        <div className="tile" style={{ gap: 8 }}>
          <span className="k">Laden op zon</span>
          <span className="num" style={{ fontSize: 28, fontWeight: 500, lineHeight: 1 }}>61<span className="mute" style={{ fontSize: 14 }}>%</span></span>
          <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 30 }}>
            {[2, 4, 18, 35, 52, 61, 58, 49, 30, 12, 3, 1].map((v, i) => <span key={i} style={{ flex: 1, borderRadius: 2, background: "var(--sunf)", height: Math.max(2, Math.round((v / 61) * 30)), opacity: i === 5 ? 1 : 0.55 }} />)}
          </div>
          <span className="s">in juni, in december bijna 0%</span>
        </div>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span className="mute" style={{ fontSize: 12 }}>Energiekosten per maand</span>
          <h2 className="h2b">2026 t/m november: €767</h2>
        </div>
        <div style={{ position: "relative", height: 150 }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 118, borderTop: "1px solid var(--line)" }} />
          <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "repeat(12,minmax(0,1fr))", gap: 5 }}>
            {ML.map((l, i) => {
              const sp = Math.max(0, KS[i]) * ks, sn = Math.max(0, -KS[i]) * ks, g = KG[i] * ks, op = i === 11 ? 0.4 : 1;
              return (
                <div key={i} style={{ position: "relative", height: "100%" }}>
                  <span style={{ position: "absolute", left: 0, right: 0, borderRadius: "3px 3px 0 0", background: "var(--gas)", opacity: op, bottom: 32 + sp, height: g }} />
                  <span style={{ position: "absolute", left: 0, right: 0, background: "var(--grid)", opacity: op, ...(KS[i] >= 0 ? { bottom: 32, height: sp } : { bottom: 32 - sn, height: sn, borderRadius: "0 0 3px 3px" }) }} />
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(12,minmax(0,1fr))", gap: 5, marginTop: -6 }}>
          {ML.map((l, i) => <span key={i} className="mute" style={{ fontSize: 11, textAlign: "center" }}>{l}</span>)}
        </div>
        <div className="legend">
          <span><i style={{ background: "var(--gas)" }} />gas</span>
          <span><i style={{ background: "var(--grid)" }} />stroom</span>
          <span>laden: vergoed, niet meegeteld</span>
          <span>stroom onder de lijn = je kreeg geld terug</span>
        </div>
        <p className="note">In de zomer zakt stroom onder nul: je levert meer terug dan je gebruikt. Vanaf 2027 verdwijnt dat voordeel grotendeels.</p>
      </div>
    </>
  );
}
