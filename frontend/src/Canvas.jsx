import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  PAGE,
  bounds,
  hit,
  normalizeShape,
  sessionId,
  translate,
  uid,
} from "./model.js";
import { paintObject } from "./drawing.js";

import { darkPaper } from "./theme.js";
import { region } from "./export";
import { paintCursor } from "./presence.js";
import { loadImage } from "./images.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export default forwardRef(function Canvas(
  {
    board,
    theme,
    tool,
    config,
    zoom,
    setZoom,
    grid,
    selected,
    setSelected,
    commit,
    onText,
    onDevice,
    onCursor,
    peers,
    showNames,
    profile,
    readonly,
  },
  ref,
) {
  const host = useRef(null),
    canvas = useRef(null),
    action = useRef(null),
    draft = useRef(null),
    images = useRef(new Map()),
    penPosition = useRef(null),
    frame = useRef(0),
    view = useRef({ scale: 1, x: 0, y: 0, w: 0, h: 0 }),
    latest = useRef({});
  const [size, setSize] = useState({ w: 900, h: 600 }),
    [pan, setPan] = useState({ x: 0, y: 0 });
  latest.current = {
    board,
    grid,
    selected,
    zoom,
    pan,
    size,
    peers,
    showNames,
    theme,
    profile,
  };
  function draw() {
    const c = canvas.current;
    if (!c) return;

    const { board, grid, selected, zoom, pan, size } = latest.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2),
      w = size.w,
      h = size.h;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    // One board pixel is one CSS pixel at 100%, regardless of screen size.
    const scale = zoom;
    const x = (w - PAGE.width * scale) / 2 + pan.x,
      y = (h - PAGE.height * scale) / 2 + pan.y;
    view.current = { scale, x, y, w, h };
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const dark = darkPaper(latest.current.theme, board.background);
    ctx.fillStyle = dark ? "#181923" : board.background;
    ctx.fillRect(0, 0, w, h);
    if (grid) {
      const gap = Math.max(13, 26 * scale);
      ctx.fillStyle = dark ? "#b2b5db42" : "#80819b47";
      for (let i = x % gap; i < w; i += gap)
        for (let j = y % gap; j < h; j += gap) ctx.fillRect(i, j, 1.55, 1.55);
    }
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.save();
    const current = draft.current,
      hidden =
        action.current?.kind === "erase" ? action.current.removed : new Set();
    const objects = board.objects.filter(
      (o) => !hidden.has(o.id) && !(current && o.id === current.id),
    );
    for (const o of objects) paintObject(ctx, o, dark, images.current);
    if (current) paintObject(ctx, current, dark, images.current);
    const sel =
      current?.id === selected
        ? current
        : board.objects.find((o) => o.id === selected);
    if (sel) {
      const b = bounds(sel),
        pad = 7 / scale;
      ctx.strokeStyle = dark ? "#b49aff" : "#7144eb";
      ctx.lineWidth = 1.4 / scale;
      ctx.setLineDash([5 / scale, 4 / scale]);
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad);
      ctx.setLineDash([]);
      if (sel.points || ["rectangle", "ellipse", "image"].includes(sel.type)) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(b.x + b.w + pad, b.y + b.h + pad, 5 / scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    const participants = Object.entries(latest.current.peers);
    for (const [, peer] of participants) {
      if (peer.preview && Date.now() - peer.last < 3000)
        paintObject(ctx, peer.preview, dark);
    }
    for (const [id, peer] of participants)
      paintCursor(
        ctx,
        id,
        latest.current.showNames ? peer.name : null,
        peer.pos,
        view.current,
      );
    if (latest.current.showNames && action.current?.kind === "draw")
      paintCursor(
        ctx,
        sessionId,
        latest.current.profile,
        penPosition.current,
        view.current,
        true,
      );
    ctx.restore();
  }
  function redraw() {
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        draw();
      });
  }
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    obs.observe(host.current);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    const needed = new Set(
      board.objects.filter((o) => o.type === "image").map((o) => o.src),
    );
    const cache = images.current;
    for (const src of cache.keys()) if (!needed.has(src)) cache.delete(src);
    for (const src of needed) {
      if (cache.has(src)) continue;
      cache.set(src, null);
      loadImage(src)
        .then((image) => {
          if (cache.has(src) && canvas.current) {
            cache.set(src, image);
            redraw();
          }
        })
        .catch(() => {});
    }
  }, [board.objects]);
  useLayoutEffect(() => {
    redraw();
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [board, grid, selected, zoom, pan, size, peers, theme]);
  useEffect(() => {
    Promise.all([
      document.fonts.load('700 42px "Caveat Variable"'),
      document.fonts.load('29px "Patrick Hand"'),
    ]).then(redraw);
  }, []);
  useEffect(() => {
    draft.current = null;
    action.current = null;
    setPan({ x: 0, y: 0 });
    redraw();
  }, [board.id]);
  useImperativeHandle(ref, () => ({
    viewport() {
      return host.current.getBoundingClientRect();
    },
    reset() {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    },
    fit() {
      if (!board.objects.length) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const area = region(board.objects),
        v = view.current;
      const next = clamp(
        Math.min((v.w - 118) / area.width, (v.h - 112) / area.height),
        0.1,
        4,
      );
      setZoom(next);
      setPan({
        x: (PAGE.width / 2 - area.x - area.width / 2) * next,
        y: (PAGE.height / 2 - area.y - area.height / 2) * next,
      });
    },
    visibleArea() {
      const { x, y, w, h, scale } = view.current;
      const left = -x / scale,
        top = -y / scale,
        right = (w - x) / scale,
        bottom = (h - y) / scale;
      return {
        x: left,
        y: top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
      };
    },
  }));
  useEffect(() => {
    const el = canvas.current;
    function wheel(e) {
      e.preventDefault();
      const v = view.current;
      const dx =
        e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.w : 1);
      const dy =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? v.h : 1);
      if (!e.ctrlKey && !e.metaKey && (e.shiftKey || dx !== 0)) {
        setPan((p) => ({
          x: p.x - (e.shiftKey ? dx || dy : dx),
          y: p.y - (e.shiftKey ? 0 : dy),
        }));
        return;
      }
      const rect = el.getBoundingClientRect();
      const old = latest.current.zoom,
        next = clamp(old * Math.exp(-dy * 0.0015), 0.1, 4);
      const f = next / old;
      setPan((p) => ({
        x: (e.clientX - rect.left - v.w / 2) * (1 - f) + p.x * f,
        y: (e.clientY - rect.top - v.h / 2) * (1 - f) + p.y * f,
      }));
      setZoom(next);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function point(e) {
    const r = canvas.current.getBoundingClientRect(),
      v = view.current;
    return {
      x: (e.clientX - r.left - v.x) / v.scale,
      y: (e.clientY - r.top - v.y) / v.scale,
      pressure: e.pointerType === "pen" ? clamp(e.pressure, 0, 1) : 0.5,
      tiltX: e.tiltX || 0,
      tiltY: e.tiltY || 0,
    };
  }

  const findHit = (p) =>
    [...board.objects]
      .reverse()
      .find((o) => hit(o, p, 10 / view.current.scale));
  function down(e) {
    if (action.current || (e.button !== 0 && e.button !== 1)) return;
    onDevice(e.pointerType || "mouse");
    const p = point(e);
    const hand = tool === "pan" || e.button === 1 || readonly;
    if (!hand && config.penOnly && e.pointerType !== "pen") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const id = uid();
    if (hand) {
      action.current = {
        kind: "pan",
        pid: e.pointerId,
        clientX: e.clientX,
        clientY: e.clientY,
        pan,
      };
      return;
    }
    if (tool === "text" || tool === "note") {
      onText(tool, p);
      return;
    }
    if (tool === "select") {
      const selectedObj = board.objects.find((o) => o.id === selected);
      if (
        selectedObj &&
        (selectedObj.points ||
          ["rectangle", "ellipse", "image"].includes(selectedObj.type))
      ) {
        const b = bounds(selectedObj),
          pad = 7 / view.current.scale;
        if (
          Math.hypot(p.x - b.x - b.w - pad, p.y - b.y - b.h - pad) <
          pad * 2
        ) {
          action.current = {
            kind: "resize",
            pid: e.pointerId,
            start: p,
            original: selectedObj,
            b,
          };
          return;
        }
      }
      const obj = findHit(p);
      setSelected(obj?.id || null);
      if (obj)
        action.current = {
          kind: "move",
          pid: e.pointerId,
          start: p,
          original: obj,
        };
      return;
    }
    if (tool === "eraser") {
      const obj = findHit(p);
      action.current = {
        kind: "erase",
        pid: e.pointerId,
        removed: new Set(obj ? [obj.id] : []),
      };
      redraw();
      return;
    }
    setSelected(null);
    const obj = {
      id,
      type: tool,
      color: config.color,
      width: config.width,
      opacity: config.opacity,
    };
    if (["pen", "highlighter", "line", "arrow"].includes(tool)) {
      obj.points = ["line", "arrow"].includes(tool) ? [p, p] : [p];
      obj.pressure =
        config.pressure && e.pointerType === "pen" && tool === "pen";
    } else
      Object.assign(obj, {
        x: p.x,
        y: p.y,
        w: 0,
        h: 0,
        fill: config.fill ? config.fillColor : null,
      });
    action.current = { kind: "draw", pid: e.pointerId, start: p };
    draft.current = obj;
    penPosition.current = p;
    onCursor(p, obj, true);
    redraw();
  }
  function move(e) {
    const p = point(e);
    onCursor(p, action.current?.kind === "draw" ? draft.current : null);
    const a = action.current;
    if (!a || a.pid !== e.pointerId) return;
    if (a.kind === "pan") {
      setPan({
        x: a.pan.x + e.clientX - a.clientX,
        y: a.pan.y + e.clientY - a.clientY,
      });
      return;
    }
    if (a.kind === "resize") {
      const { original: o, b } = a,
        w = Math.max(3, b.w + p.x - a.start.x),
        h = Math.max(3, b.h + p.y - a.start.y);
      draft.current = o.points
        ? {
            ...o,
            points: o.points.map((q) => ({
              ...q,
              x: b.x + ((q.x - b.x) * w) / (b.w || 1),
              y: b.y + ((q.y - b.y) * h) / (b.h || 1),
            })),
          }
        : { ...o, w, h };
    } else if (a.kind === "move") {
      draft.current = translate(a.original, p.x - a.start.x, p.y - a.start.y);
    } else if (a.kind === "erase") {
      const obj = [...board.objects]
        .reverse()
        .find(
          (o) => !a.removed.has(o.id) && hit(o, p, 12 / view.current.scale),
        );
      if (obj) a.removed.add(obj.id);
    } else if (a.kind === "draw") {
      penPosition.current = p;
      const d = draft.current;
      if (d.type === "pen" || d.type === "highlighter") {
        const native = e.nativeEvent,
          events = native.getCoalescedEvents?.() || [];
        const points = events.length ? events.map(point) : [p];
        for (const q of points) {
          const prev = d.points.at(-1);
          if (config.smoothing && Math.hypot(q.x - prev.x, q.y - prev.y) < 0.65)
            continue;
          if (config.smoothing && d.points.length > 1) {
            const before = d.points.at(-2);
            prev.x = (before.x + 2 * prev.x + q.x) / 4;
            prev.y = (before.y + 2 * prev.y + q.y) / 4;
          }
          d.points.push(q);
        }
      } else if (d.points) d.points[1] = p;
      else {
        d.w = p.x - a.start.x;
        d.h = p.y - a.start.y;
      }
    }
    redraw();
  }
  function finish(e, cancel = false) {
    const a = action.current;
    if (!a || a.pid !== e.pointerId) return;
    const d = draft.current;
    onCursor(point(e), null, true);
    action.current = null;
    draft.current = null;
    if (!cancel) {
      if (a.kind === "draw" && d) {
        const o = normalizeShape(d);
        if (o.points || (o.w > 2 && o.h > 2))
          commit({ type: "add", object: o }, { type: "remove", id: o.id });
      } else if ((a.kind === "move" || a.kind === "resize") && d)
        commit(
          { type: "update", object: d },
          { type: "update", object: a.original },
        );
      else if (a.kind === "erase" && a.removed.size) {
        const original = board.objects,
          remaining = original.filter((o) => !a.removed.has(o.id));
        commit(
          { type: "replace", objects: remaining },
          { type: "replace", objects: original },
        );
        setSelected(null);
      }
    }
    redraw();
  }
  return (
    <div className="canvas-host" ref={host}>
      <canvas
        ref={canvas}
        aria-label="Interactive drawing canvas"
        className={"drawing-canvas tool-" + tool}
        onDoubleClick={(e) => {
          if (tool === "select" && !readonly) {
            const p = point(e),
              o = findHit(p);
            if (o && ["note", "text"].includes(o.type)) onText(o.type, p, o);
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finishWrapper}
        onPointerCancel={(e) => finish(e, true)}
      />
    </div>
  );
  function finishWrapper(e) {
    finish(e, false);
  }
});
