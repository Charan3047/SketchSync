import { bounds, PAGE } from "./model";
import { makeCanvas, svgExport } from "./drawing";
import { loadImage } from "./images";
export function region(objects) {
  if (!objects.length) return PAGE;
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const o of objects) {
    const a = bounds(o),
      pad = Math.max(45, o.width * 3.5);
    l = Math.min(l, a.x - pad);
    t = Math.min(t, a.y - pad);
    r = Math.max(r, a.x + a.w + pad);
    b = Math.max(b, a.y + a.h + pad);
  }
  return {
    x: Math.floor(l),
    y: Math.floor(t),
    width: Math.ceil(r - l + 2),
    height: Math.ceil(b - t + 2),
  };
}
export async function download(board, fmt, name, area, scale, transparent) {
  const clean = name.trim().replace(/[\\/:*?"<>|]/g, "-") || "SketchSync";
  let blob;
  if (fmt === "json")
    blob = new Blob([JSON.stringify({ ...board, messages: [] })], {
      type: "application/json",
    });
  else if (fmt === "svg")
    blob = new Blob([svgExport(board, area, transparent)], {
      type: "image/svg+xml",
    });
  else {
    if (
      Math.max(area.width, area.height) * scale > 10000 ||
      area.width * area.height * scale * scale > 30000000
    )
      throw Error("Use a smaller area or scale, or export SVG.");
    const sources = new Set(
      board.objects.filter((o) => o.type === "image").map((o) => o.src),
    );
    const images = new Map(
      await Promise.all(
        Array.from(sources, async (src) => [src, await loadImage(src)]),
      ),
    );
    const c = makeCanvas(board, {
      images,
      area,
      scale,
      transparent: transparent && fmt === "png",
    });
    if (fmt === "pdf") {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({
        orientation: c.width > c.height ? "landscape" : "portrait",
        unit: "pt",
        format: [area.width, area.height],
      });
      pdf.addImage(c, "PNG", 0, 0, area.width, area.height);
      blob = pdf.output("blob");
    } else
      blob = await new Promise((resolve) =>
        c.toBlob(resolve, fmt === "jpg" ? "image/jpeg" : "image/png", 0.96),
      );
  }
  if (!blob) throw Error("Export failed. Please try another format.");
  const a = document.createElement("a");
  a.download = clean + "." + fmt;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
