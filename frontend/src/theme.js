// The view theme is local to each browser. It never changes shared board data.
export const themeKey = "sketchsync.appearance";
export function initialTheme() {
  try {
    const mode = localStorage.getItem(themeKey);
    if (mode === "dark" || mode === "light") return mode;
  } catch {
    // Blocked storage still allows a session-only preference.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches
    ? "dark"
    : "light";
}
export function darkPaper(theme, background) {
  return theme === "dark" && background.toLowerCase() === "#ffffff";
}
export function visibleInk(color, dark) {
  if (!dark) return color;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const brightness = 0.21 * rgb[0] + 0.72 * rgb[1] + 0.07 * rgb[2];
  if (brightness >= 100) return color;
  if (Math.max(...rgb) - Math.min(...rgb) < 24) return "#eeeef8";
  return (
    "#" +
    rgb
      .map((channel) =>
        Math.round(135 + 0.47 * channel)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
