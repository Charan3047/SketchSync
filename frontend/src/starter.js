import { newBoard, uid } from "./model.js";
const ink = "#272636",
  purple = "#8261f1",
  gold = "#ffcf55";
const star = "M0 -20 Q3 -3 16 0 Q3 2 0 20 Q-3 3 -16 0 Q-3 -3 0 -20Z";
const burst = "M0 28 L-17 8 M11 19 L6 -9 M-12 39 L-35 34";
export const art = {
  rocket: [
    [
      "M-50 41 Q-91 47 -103 88 Q-89 80 -76 84 Q-81 98 -90 111 Q-40 100 -31 61Z",
      "#ff9a49",
    ],
    [
      "M-44 52 Q-71 63 -71 78 Q-62 74 -56 75 L-65 89 Q-39 81 -33 59Z",
      gold,
      "none",
    ],
    ["M-25 -20 Q-73 -27 -100 24 Q-80 14 -53 25 L-23 16Z", purple],
    ["M21 22 Q29 67 -25 103 Q-15 75 -25 59 L-6 28Z", purple],
    [
      "M-57 25 C-30 -46 31 -91 100 -91 C99 -23 52 34 -22 61 Q-46 48 -57 25Z",
      "#fff",
    ],
    ["M37 -78 Q69 -92 100 -91 Q100 -60 88 -29 Q56 -44 37 -78Z", purple],
    ["M-51 11 Q-31 42 -7 54 L-22 61 Q-46 48 -57 25Z", "#b39aff"],
    ["M-48 39 L-76 62 Q-46 57 -20 33 Q-15 22 -25 25 Z", purple],
    ["M7 -20 C7 -51 56 -53 56 -21 C56 11 8 13 7 -20Z", "#ece9ff"],
    ["M16 -21 C16 -41 47 -43 47 -21 C47 0 16 2 16 -21Z", "#85dffa"],
    ["M22 -24 Q23 -31 31 -32", null, "white", 4],
    ["M-14 -37 Q1 -54 21 -63 M73 -21 Q65 -8 59 -2", null, ink, 3],
    ["M-91 51 L-118 68 M-46 106 L-63 127 M-99 107 L-117 125", null, ink, 3],
  ],
  sparkle: [[star, gold, ink, 3]],
  glint: [[star, "#ad92ff", ink, 3]],
  accent: [[burst, null, ink, 4]],
  topLeft: [["M183 104 Q131 5 4 18 M27 1 L3 18 L27 36", null, ink, 4]],
  topRight: [["M4 103 Q63 2 181 17 M157 0 L183 18 L159 36", null, ink, 4]],
  bottomLeft: [["M185 6 Q150 113 5 93 M29 73 L4 93 L26 114", null, ink, 4]],
  bottomRight: [["M4 2 Q48 114 183 93 M161 75 L184 93 L163 114", null, ink, 4]],
  underline: [["M0 12 Q139 -6 318 6 Q150 4 24 22", null, purple, 6]],
  heart: [
    ["M1 14 C-27 -10 -3 -24 4 -9 C15 -25 35 -3 1 14Z", "#ff889a", ink, 3],
  ],
};
export function starter() {
  const board = newBoard("Launch brainstorm"),
    objects = board.objects;
  const add = (o) =>
    objects.push({ id: uid(), color: ink, width: 4, opacity: 1, ...o });
  const note = (x, y, rotation, fill, text) =>
    add({
      type: "note",
      x,
      y,
      w: 294,
      h: 222,
      rotation,
      fill,
      text,
      fontSize: 29,
      tape: true,
    });
  const sketch = (kind, cx, cy, w, h, rotation = 0, ox = 0, oy = 0) =>
    add({
      type: "art",
      kind,
      x: cx - w / 2,
      y: cy - h / 2,
      w,
      h,
      rotation,
      ox,
      oy,
    });
  note(199, 142, -5, "#ffea93", "Research\nTalk to users\nMap pain points");
  note(1108, 136, 5, "#fbc8dc", "Design\nSketch wireframes\nBuild a prototype");
  note(
    197,
    609,
    4,
    "#bfead9",
    "Development\nSet up the repo\nBuild core features",
  );
  note(
    1114,
    606,
    -5,
    "#c3dfff",
    "Marketing\nCreate a landing page\nPlan social posts",
  );
  sketch("topLeft", 617, 299, 190, 118, 0, -95, -59);
  sketch("topRight", 995, 282, 190, 118, 0, -95, -59);
  sketch("bottomLeft", 613, 713, 190, 120, 0, -95, -60);
  sketch("bottomRight", 986, 713, 190, 120, 0, -95, -60);
  sketch("rocket", 800, 402, 244, 232, 0, 0, -17);
  sketch("sparkle", 652, 373, 36, 44);
  sketch("glint", 912, 454, 36, 44);
  sketch("sparkle", 958, 405, 36, 44);
  sketch("accent", 179, 124, 60, 56, -5, 10, -12);
  sketch("heart", 1427, 584, 40, 40, 16);
  add({
    type: "text",
    text: "Project launch",
    fontSize: 72,
    hand: true,
    x: 584,
    y: 526,
    w: 432,
    h: 94,
    rotation: -3,
  });
  sketch("underline", 797, 620, 333, 32, -2, -159, -9);
  return board;
}
export function drawArt(ctx, o, dark = false) {
  ctx.translate(o.x + o.w / 2 + (o.ox || 0), o.y + o.h / 2 + (o.oy || 0));
  for (const [d, fill, stroke = ink, w = 4.5] of art[o.kind]) {
    const path = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (stroke !== "none") {
      const floatingLine =
        !fill && (o.kind !== "rocket" || d.startsWith("M-91"));
      ctx.strokeStyle =
        dark && floatingLine && stroke === ink ? "#eeeef8" : stroke;
      ctx.lineWidth = w;
      ctx.stroke(path);
    }
  }
}

// Old boards have random object IDs. Match only original template content and
// styling, once per sample item. Keep edited notes, duplicates and user strokes.
const originals = starter().objects;
export function withoutTemplate(objects) {
  const remaining = new Set(originals);
  return objects.filter((item) => {
    if (!(item.type === "art" || item.tape || item.hand)) return true;
    for (const sample of remaining) {
      if (
        Object.keys(sample).every(
          (k) => k === "id" || k === "x" || k === "y" || sample[k] === item[k],
        )
      ) {
        remaining.delete(sample);
        return false;
      }
    }
    return true;
  });
}
