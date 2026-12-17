// Plattegrond begane grond met lampknoppen. Vult de breedte van zijn kaart.
// plan.svg.txt bevat de hele plattegrond (ook berging/carport, voor later);
// het beeld toont alleen het huis, want daar hangen de lampen.
// Lampposities in thuis-config.js staan in % van het oude volle beeld; hier omgerekend.
import { useEffect, useRef, useState } from "react";
import PLAN from "./plan.svg.txt?raw";

const FULL = { x: -600, y: 150, w: 11500, h: 14900 };
const VIEW = { x: -420, y: 150, w: 7690, h: 14900 };
const px = (x) => ((FULL.x + (x / 100) * FULL.w - VIEW.x) / VIEW.w) * 100;
const py = (y) => ((FULL.y + (y / 100) * FULL.h - VIEW.y) / VIEW.h) * 100;

function useWidth(max) {
  const ref = useRef();
  const [w, setW] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.min(max, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [max]);
  return [ref, w];
}

export default function FloorPlan({ lamps, selId, onPick, maxWidth = 640, maxHeight = Infinity }) {
  const [ref, cw] = useWidth(maxWidth);
  const width = Math.min(cw, Math.floor((maxHeight * VIEW.w) / VIEW.h));
  const height = Math.round((width * VIEW.h) / VIEW.w);
  const k = width / 340;
  return (
    <div ref={ref} style={{ width: "100%" }}>
      {width > 0 && (
        <div style={{ position: "relative", width, height, margin: "0 auto" }}>
          <svg
            width={width}
            height={height}
            viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
            style={{ position: "absolute", inset: 0, fontFamily: "Geist,Inter,sans-serif" }}
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: PLAN }}
          />
          {lamps.map((l) =>
            l.on && !l.off ? (
              <span
                key={`p${l.id}`}
                className="pool"
                style={{
                  left: `${px(l.x)}%`,
                  top: `${py(l.y)}%`,
                  width: (80 + l.bri * 1.1) * k,
                  height: (80 + l.bri * 1.1) * k,
                  background: `radial-gradient(circle,${l.c} 0%,${l.c}00 68%)`,
                  opacity: `calc(var(--glow) * ${(0.25 + l.bri / 250).toFixed(2)})`,
                }}
              />
            ) : null,
          )}
          {lamps.map((l) => {
            const on = l.on && !l.off;
            const group = l.entities.length > 1;
            // Bolletjes schalen mee met de plattegrond: klein op een kleine kaart, groter op het wandscherm.
            const s = Math.min(1.4, Math.max(0.5, k));
            const size = Math.round((group ? 40 : 34) * s);
            const style = {
              left: `${px(l.x)}%`,
              top: `${py(l.y)}%`,
              width: size,
              height: size,
              ...(l.off
                ? { background: "var(--card)", border: "1.5px dashed var(--pm)" }
                : on
                  ? { background: l.c, border: "2px solid rgba(255,255,255,.9)", boxShadow: `0 0 0 ${Math.round(4 * s)}px ${l.c}40,0 0 ${Math.round((8 + l.bri / 4) * s)}px ${l.c}` }
                  : { background: "var(--card)", border: "1.5px solid var(--pw)" }),
              ...(l.id === selId ? { outline: "2.5px solid var(--ink)", outlineOffset: 3 } : {}),
            };
            return (
              <button key={l.id} className="lamp" style={style} onClick={() => onPick(l.id)} aria-label={`${l.name}${l.off ? ", niet bereikbaar" : on ? ", aan" : ", uit"}`}>
                {group && (
                  <span className="num" style={{ fontSize: Math.max(8, Math.round(11 * s)), fontWeight: 700, color: on ? "#111" : "var(--mute)" }}>
                    {on ? `${l.onCount}/${l.entities.length}` : l.entities.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
