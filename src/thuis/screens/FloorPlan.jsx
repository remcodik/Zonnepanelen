// Plattegrond begane grond (uit het designconcept) met lampknoppen.
import PLAN from "./plan.svg.txt?raw";

export default function FloorPlan({ lamps, selId, onPick, width = 324 }) {
  const height = Math.round((width * 420) / 324);
  const k = width / 324;
  return (
    <div style={{ position: "relative", width, height, margin: "0 auto" }}>
      <svg
        width={width}
        height={height}
        viewBox="-600 150 11500 14900"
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
              left: `${l.x}%`,
              top: `${l.y}%`,
              width: (70 + l.bri * 0.9) * k,
              height: (70 + l.bri * 0.9) * k,
              background: `radial-gradient(circle,${l.c} 0%,${l.c}00 68%)`,
              opacity: `calc(var(--glow) * ${(0.25 + l.bri / 250).toFixed(2)})`,
            }}
          />
        ) : null,
      )}
      {lamps.map((l) => {
        const on = l.on && !l.off;
        const size = (l.entities.length > 1 ? 38 : 32) * Math.max(1, k * 0.9);
        const style = {
          left: `${l.x}%`,
          top: `${l.y}%`,
          width: size,
          height: size,
          ...(l.off
            ? { background: "var(--card)", border: "1.5px dashed var(--pm)" }
            : on
              ? { background: l.c, border: "2px solid rgba(255,255,255,.9)", boxShadow: `0 0 0 4px ${l.c}40,0 0 ${8 + l.bri / 4}px ${l.c}` }
              : { background: "var(--card)", border: "1.5px solid var(--pw)" }),
          ...(l.id === selId ? { outline: "2px solid var(--ink)", outlineOffset: 3 } : {}),
        };
        return (
          <button key={l.id} className="lamp" style={style} onClick={() => onPick(l.id)} aria-label={`${l.name}${l.off ? ", niet bereikbaar" : on ? ", aan" : ", uit"}`}>
            <span className="num" style={{ fontSize: 11, fontWeight: 600, color: "#111" }}>
              {l.entities.length > 1 ? l.entities.length : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
}
