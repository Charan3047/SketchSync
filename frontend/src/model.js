// The shared board model is deliberately JSON-serializable for the Java backend.
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export const PAGE = { width: 1600, height: 1000 };

export const sessionId = uid();
export function newBoard(title = "Untitled board") {
  return {
    id: uid(),
    title,
    background: "#ffffff",
    objects: [],
    messages: [],
    updatedAt: Date.now(),
  };
}
export function bounds(o) {
  const p = o.points || [
    { x: o.x, y: o.y },
    { x: o.x + (o.w || 0), y: o.y + (o.h || 0) },
  ];
  if (o.type === "text" || o.type === "note")
    return { x: o.x, y: o.y, w: o.w || 240, h: o.h || 70 };
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const pt of p) {
    x = Math.min(x, pt.x);
    y = Math.min(y, pt.y);
    r = Math.max(r, pt.x);
    b = Math.max(b, pt.y);
  }
  return { x, y, w: r - x, h: b - y };
}
export function translate(o, dx, dy) {
  return {
    ...o,
    x: (o.x || 0) + dx,
    y: (o.y || 0) + dy,
    ...(o.points
      ? { points: o.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) }
      : {}),
  };
}
const distanceSegment = (p, a, b) => {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = dx * dx + dy * dy;
  const t = l
    ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l))
    : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
export function hit(o, p, tolerance = 10) {
  if (o.points) {
    const a = o.points;
    return a.some(
      (v, i) =>
        distanceSegment(p, v, a[Math.max(0, i - 1)]) <=
        tolerance + (o.width || 2) / 2,
    );
  }
  const b = bounds(o);
  return (
    p.x >= b.x - tolerance &&
    p.x <= b.x + b.w + tolerance &&
    p.y >= b.y - tolerance &&
    p.y <= b.y + b.h + tolerance
  );
}
export function normalizeShape(o) {
  if (!("w" in o)) return o;
  return {
    ...o,
    x: o.x + Math.min(0, o.w),
    y: o.y + Math.min(0, o.h),
    w: Math.abs(o.w),
    h: Math.abs(o.h),
  };
}
export function applyOperation(board, op) {
  let objects = board.objects;
  if (op.type === "add")
    objects = [...objects.filter((o) => o.id !== op.object.id), op.object];
  if (op.type === "update")
    objects = objects.map((o) => (o.id === op.object.id ? op.object : o));
  if (op.type === "remove") objects = objects.filter((o) => o.id !== op.id);
  if (op.type === "replace") objects = op.objects;
  if (op.type === "chat")
    return {
      ...board,
      messages: [
        ...(board.messages || []).filter((m) => m.id !== op.message.id),
        op.message,
      ],
      updatedAt: Date.now(),
    };
  if (op.type === "meta")
    return { ...board, ...op.patch, updatedAt: Date.now() };
  return { ...board, objects, updatedAt: Date.now() };
}
// Never trust imported data. Reject invalid structure and cap file size in UI.
export function validateImport(raw) {
  if (!raw || !Array.isArray(raw.objects) || raw.objects.length > 10000)
    throw new Error("Invalid SketchSync board.");
  const finite = (n) =>
    typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 100000;
  const hex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  const types = [
    "pen",
    "highlighter",
    "line",
    "arrow",
    "rectangle",
    "ellipse",
    "text",
    "note",
    "art",
    "image",
  ];
  const seen = new Set();
  const objects = raw.objects.map((o) => {
    if (
      !o ||
      !types.includes(o.type) ||
      typeof o.id !== "string" ||
      seen.has(o.id) ||
      !hex(o.color) ||
      !finite(o.width) ||
      o.width < 1 ||
      o.width > 128 ||
      !finite(o.opacity) ||
      o.opacity < 0 ||
      o.opacity > 1
    )
      throw new Error("Invalid drawing element.");
    if (
      o.type === "art" &&
      ![
        "rocket",
        "accent",
        "sparkle",
        "glint",
        "topLeft",
        "topRight",
        "bottomLeft",
        "bottomRight",
        "heart",
        "underline",
      ].includes(o.kind)
    )
      throw new Error("Invalid artwork.");
    for (const key of ["rotation", "ox", "oy", "fontSize"])
      if (o[key] !== undefined && !finite(o[key]))
        throw new Error("Invalid drawing property.");
    if (
      o.points !== undefined &&
      !["pen", "highlighter", "line", "arrow"].includes(o.type)
    )
      throw new Error("Unexpected stroke.");
    if (["note", "text"].includes(o.type) && (o.w > 4000 || o.h > 100000))
      throw new Error("Note too large.");
    seen.add(o.id);
    if (
      o.type === "image" &&
      (typeof o.src !== "string" ||
        o.src.length > 950000 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(o.src))
    )
      throw new Error("Invalid board image.");
    if (["pen", "highlighter", "line", "arrow"].includes(o.type)) {
      if (
        !Array.isArray(o.points) ||
        !o.points.length ||
        o.points.length > 100000 ||
        !o.points.every(
          (p) =>
            finite(p.x) &&
            finite(p.y) &&
            (p.pressure === undefined ||
              (finite(p.pressure) && p.pressure >= 0 && p.pressure <= 1)),
        )
      )
        throw new Error("Invalid stroke.");
    } else if (![o.x, o.y, o.w, o.h].every(finite) || o.w < 0 || o.h < 0)
      throw new Error("Invalid shape.");
    if (
      ["text", "note"].includes(o.type) &&
      (typeof o.text !== "string" || o.text.length > 2000)
    )
      throw new Error("Invalid text.");
    if (o.fill != null && !hex(o.fill)) throw new Error("Invalid fill.");
    return o;
  });
  return {
    ...newBoard(
      typeof raw.title === "string"
        ? raw.title.slice(0, 100)
        : "Imported board",
    ),
    background: hex(raw.background) ? raw.background : "#ffffff",
    objects,
  };
}
