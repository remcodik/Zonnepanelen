// Wat een lamp kan: live uit HA (supported_color_modes), anders uit het type in thuis-config.
const COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];
export function lampCaps(lamp) {
  const m = lamp.modes;
  if (m?.length) {
    const color = m.some((x) => COLOR_MODES.includes(x));
    const ct = m.includes("color_temp");
    return { color, ct, dim: color || ct || m.includes("brightness") || m.includes("white") };
  }
  const t = lamp.type;
  return { color: t === "color", ct: t === "color" || t === "ct", dim: t !== "plug" };
}
