// Staafgrafiek van de zonopbrengst, met vorig jaar er doffer naast. Tik op een staaf voor
// de waarde; zonder keuze staat het labeltje bij de laatste. bars: [{ key, label, value, prev?, dim?, title, sub? }]
// begin = staaf die zonder keuze gekozen is; bel = tekst in het labeltje
import { useState } from "react";
import { Maatlijn } from "../viz.jsx";
import { Bel } from "../grafiek.jsx";

const ONDER = 22, BOVEN = 36;

export default function Bars({ bars, height = 200, fmt = (v) => v, maat, begin, bel }) {
  const [sel, setSel] = useState(null);
  const max = Math.max(1, ...bars.flatMap((b) => [b.value || 0, b.prev || 0])), h = (v) => `${((v || 0) / max) * 100}%`;
  const s = bars.find((b) => b.key === (sel ?? begin)) || bars.findLast((b) => b.value != null), i = bars.indexOf(s), duo = bars.some((b) => b.prev != null);
  return (
    <div>
      {s && <div className="va-regel"><span>{s.title || s.label}</span>{s.sub ? <small>{s.sub}</small> : s.prev != null && <small>vorig jaar {fmt(s.prev)}</small>}</div>}
      <div className={`gf-staven${bars.length > 20 ? " dicht" : bars.length > 10 ? " krap" : ""}`} style={{ height, paddingTop: BOVEN }}>
        {maat && <Maatlijn max={max} fmt={maat} onder={ONDER} boven={BOVEN} />}
        {bars.map((b) => (
          <button key={b.key} onClick={() => setSel(b.key)} aria-pressed={b === s} aria-label={`${b.title || b.label}: ${bel ? bel(b) : fmt(b.value)}`}>
            <span className={duo ? "duo" : undefined}>
              {b.prev != null && <i className="vorig" style={{ height: h(b.prev) }} />}
              {b.value != null && <i className={b.dim ? "loopt" : undefined} style={{ height: h(b.value) }} />}
            </span>
            <em>{b.label}</em>
          </button>
        ))}
        {s?.value != null && <Bel x={(i + 0.5) / bars.length} bottom={`calc(${ONDER + 9}px + (100% - ${ONDER + BOVEN}px) * ${(Math.max(s.value, s.prev || 0) / max).toFixed(4)})`}>{bel ? bel(s) : fmt(s.value)}</Bel>}
      </div>
    </div>
  );
}
