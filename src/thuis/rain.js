// Buienradar (komende 2 uur) in één zin.
export function rainSummary(rain) {
  const pts = rain?.points || [];
  if (!pts.length) return null;
  const wet = pts.filter((p) => p.mm > 0.1);
  const max = Math.max(0, ...pts.map((p) => p.mm));
  if (!wet.length) return { text: `Droog tot ${pts[pts.length - 1].t}`, max, pts };
  if (pts[0].mm > 0.1) {
    const dry = pts.find((p) => p.mm <= 0.1);
    return { text: dry ? `Regen, droog vanaf ${dry.t}` : "Regen, de komende 2 uur", max, pts, wet: true };
  }
  return { text: `Regen vanaf ${wet[0].t}`, max, pts, wet: true, start: wet[0].t };
}
