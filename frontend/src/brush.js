const cacheKey = "sketchsync.brush.v2";
const base = { color: "#282835", width: 4, opacity: 1 };
export function loadBrush() {
  let prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem(cacheKey)) || {};
  } catch {}
  function read(values, fallback) {
    return {
      color: /^#[0-9a-f]{6}$/i.test(values?.color)
        ? values.color
        : fallback.color,
      width:
        Number.isInteger(values?.width) &&
        values.width >= 1 &&
        values.width <= 128
          ? values.width
          : fallback.width,
      opacity:
        Number.isFinite(values?.opacity) &&
        values.opacity >= 0.01 &&
        values.opacity <= 1
          ? values.opacity
          : fallback.opacity,
    };
  }
  return {
    ...read(prefs, base),
    highlighter: read(prefs.highlighter, {
      color: "#ffbf35",
      width: 20,
      opacity: 0.32,
    }),
    pressure: prefs.pressure === true,
    smoothing: prefs.smoothing !== false,
    penOnly: false,
    fill: false,
    fillColor: "#c3dfff",
  };
}
export function rememberBrush(settings) {
  try {
    localStorage.setItem(cacheKey, JSON.stringify(settings));
  } catch {}
}
export function brushStyle(settings, tool) {
  return tool === "highlighter"
    ? { ...settings, ...settings.highlighter }
    : settings;
}
export function changeBrush(settings, tool, patch) {
  if (tool !== "highlighter") return { ...settings, ...patch };
  return { ...settings, highlighter: { ...settings.highlighter, ...patch } };
}
export function strokeWidth(o, point) {
  return o.pressure ? o.width * (0.3 + 0.7 * (point.pressure ?? 0.5)) : o.width;
}
