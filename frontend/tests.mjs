import test from "node:test";
import assert from "node:assert/strict";
import { publicBackendOrigin } from "./vite.config.js";
import { groupPresent } from "./src/presence.js";
import { api } from "./src/api.js";

test("names appear with three people, ignoring duplicate tabs and incomplete peers", () => {
  const peers = {
    tab1: { name: "Alex", accountId: "b" },
    tab2: { name: "Alex", accountId: "b" },
    tab3: {},
  };
  assert.equal(groupPresent("a", peers), false);
  peers.tab3 = { name: "Alex", accountId: "c" };
  assert.equal(groupPresent("a", peers), true);
  delete peers.tab3;
  assert.equal(groupPresent("a", peers), false);
});

test("signup refreshes an expired session once and explains a blocked cookie", async (t) => {
  globalThis.location = { origin: "http://localhost" };
  t.after(() => {
    delete globalThis.location;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push(url.pathname);
    if (url.pathname === "/api/session")
      return Response.json({ csrf: "fresh" });
    if (calls.length === 3 && options.headers["X-CSRF-TOKEN"] === "fresh")
      return Response.json({ id: "new" });
    return Response.json({ error: "Forbidden" }, { status: 403 });
  });
  assert.equal((await api("/signup", {})).id, "new");
  assert.deepEqual(calls, ["/api/signup", "/api/session", "/api/signup"]);
  await assert.rejects(api("/login", {}), /allow cookies/);
  assert.equal(calls.length, 6);
  await assert.rejects(api("/boards", {}), /Forbidden/);
  assert.equal(calls.length, 7);
});
import { starter } from "./src/starter.js";
import {
  applyOperation,
  validateImport,
  translate,
  hit,
  bounds,
  newBoard,
} from "./src/model.js";

test("backend origin supports Vercel, existing Vite settings and local builds", () => {
  assert.equal(publicBackendOrigin({}), "");
  assert.equal(
    publicBackendOrigin({ BACKEND_ORIGIN: " api.example.com/ " }),
    "https://api.example.com",
  );
  assert.equal(
    publicBackendOrigin({
      VITE_BACKEND_ORIGIN: "http://localhost:8080",
      BACKEND_ORIGIN: "https://api.example.com",
    }),
    "http://localhost:8080",
  );
  for (const value of [
    "https://user:pass@api.example.com",
    "https://api.example.com/api",
    "mysql://db.example.com",
  ]) {
    assert.throws(() => publicBackendOrigin({ BACKEND_ORIGIN: value }));
  }
});

test("sample board round-trips without sharing identity or chat", () => {
  const b = starter();
  b.messages.push({ text: "Testing" });
  const next = validateImport(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(next.objects, b.objects);
  assert.notEqual(next.id, b.id);
  assert.deepEqual(next.messages, []);
});
test("draw, move, remove and restore", () => {
  const b = newBoard(),
    obj = {
      id: "p",
      type: "pen",
      points: [
        { x: 3, y: -8 },
        { x: 6, y: 12 },
      ],
    };
  const drawn = applyOperation(b, { type: "add", object: obj });
  const moved = applyOperation(drawn, {
    type: "update",
    object: translate(obj, 5, 3),
  });
  assert.equal(hit(moved.objects[0], { x: 8, y: -5 }), true);
  assert.deepEqual(bounds(moved.objects[0]), { x: 8, y: -5, w: 3, h: 20 });
  assert.deepEqual(
    applyOperation(moved, { type: "remove", id: "p" }).objects,
    [],
  );
  assert.deepEqual(
    applyOperation(b, { type: "replace", objects: drawn.objects }).objects,
    [obj],
  );
});
test("invalid drawings rejected", () => {
  let b = starter();
  b.objects[0].fill = "url()";
  assert.throws(() => validateImport(b));
  b = starter();
  b.objects.push(b.objects[0]);
  assert.throws(() => validateImport(b));
});
import { darkPaper, visibleInk } from "./src/theme.js";
test("dark mode respects custom paper and preserves the original ink", () => {
  const b = starter(),
    snapshot = JSON.stringify(b);
  assert.equal(darkPaper("dark", b.background), true);
  assert.equal(darkPaper("light", b.background), false);
  assert.equal(darkPaper("dark", "#c3dfff"), false);
  assert.equal(visibleInk("#282835", true), "#eeeef8");
  assert.equal(visibleInk("#282835", false), "#282835");
  assert.equal(visibleInk("#fbc8dc", true), "#fbc8dc");
  assert.equal(JSON.stringify(b), snapshot);
});
import { withoutTemplate } from "./src/starter.js";
import {
  brushStyle,
  changeBrush,
  loadBrush,
  rememberBrush,
  strokeWidth,
} from "./src/brush.js";
import { paintObject, svgExport } from "./src/drawing.js";
test("blank boards and removing the previous launch artwork keep user content", () => {
  assert.deepEqual(newBoard().objects, []);
  const b = starter();
  const old = JSON.parse(JSON.stringify(b.objects));
  assert.equal(old.length, 16);
  assert.deepEqual(withoutTemplate(old), []);
  const original = old[0];
  const edited = { ...original, id: "changed", text: "Remember to test" };
  const line = { type: "pen", points: [{ x: 0, y: 10 }], id: "custom" };
  const mine = { ...original, id: "mine", tape: false };
  const objects = [...old, line, edited, mine];
  b.messages.push({ text: "Keep me" });
  const clean = applyOperation(b, {
    type: "replace",
    objects: withoutTemplate(objects),
  });
  assert.deepEqual(clean.objects, [line, edited, mine]);
  assert.equal(clean.messages[0].text, "Keep me");
  assert.deepEqual(
    applyOperation(clean, { type: "replace", objects }).objects,
    objects,
  );
});
test("pen and highlighter widths and opacity are independent and survive reload", () => {
  const store = new Map();
  globalThis.localStorage = {
    setItem: (k, v) => store.set(k, v),
    getItem: (k) => store.get(k),
  };
  try {
    let settings = loadBrush();
    settings = changeBrush(settings, "pen", { width: 12, opacity: 0.75 });
    settings = changeBrush(settings, "highlighter", {
      width: 3,
      opacity: 0.85,
    });
    rememberBrush(settings);
    const stored = loadBrush();
    assert.equal(brushStyle(stored, "pen").width, 12);
    assert.equal(brushStyle(stored, "pen").opacity, 0.75);
    assert.equal(brushStyle(stored, "highlighter").width, 3);
    assert.equal(brushStyle(stored, "highlighter").opacity, 0.85);
    assert.equal(stored.pressure, false);
    assert.equal(strokeWidth(stored, { pressure: 0.1 }), 12);
    assert.equal(
      strokeWidth({ ...stored, pressure: true }, { pressure: 1 }),
      12,
    );
  } finally {
    delete globalThis.localStorage;
  }
});
test("uniform stroke uses one paint pass and matches SVG width and opacity", () => {
  for (const type of ["pen", "highlighter"]) {
    for (const width of [1, 4, 24, 64, 128]) {
      const obj = {
        type,
        width,
        color: "#385aab",
        opacity: 0.46,
        points: [
          { x: 12, y: 7 },
          { x: 32, y: 7 },
          { x: 71, y: 7 },
        ],
      };
      const calls = [];
      paintObject(
        {
          save() {},
          restore() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          stroke() {
            calls.push([this.lineWidth, this.globalAlpha]);
          },
        },
        obj,
      );
      assert.deepEqual(calls, [[width, 0.46]]);
      const svg = svgExport({ ...newBoard(), objects: [obj] });
      assert.ok(svg.includes('stroke-width="' + width + '"'));
      assert.ok(svg.includes('opacity="0.46"'));
    }
  }
});
test("pressure path uses the chosen maximum width in SVG", () => {
  const obj = {
    type: "pen",
    pressure: true,
    width: 16,
    color: "#282835",
    opacity: 1,
    points: [
      { x: 5, y: 5, pressure: 1 },
      { x: 30, y: 5, pressure: 0 },
    ],
  };
  const svg = svgExport({ ...newBoard(), objects: [obj] });
  assert.ok(svg.includes("a8 8"));
  assert.ok(svg.includes("a2.4 2.4"));
});
