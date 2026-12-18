import { strokeWidth } from "./brush.js";
import { visibleInk } from "./theme.js";
import { drawArt, art } from "./starter.js";
import { bounds, PAGE } from "./model.js";

function path(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}
export function arrowHead(points, width) {
  const b = points.at(-1),
    a = points[0],
    angle = Math.atan2(b.y - a.y, b.x - a.x),
    s = Math.max(13, width * 3);
  return [
    {
      x: b.x - s * Math.cos(angle - Math.PI / 6),
      y: b.y - s * Math.sin(angle - Math.PI / 6),
    },
    b,
    {
      x: b.x - s * Math.cos(angle + Math.PI / 6),
      y: b.y - s * Math.sin(angle + Math.PI / 6),
    },
  ];
}
export function wrappedLines(ctx, text, width) {
  const rows = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > width) {
        rows.push(line);
        line = word;
      } else line = next;
    }
    rows.push(line);
  }
  return rows;
}
function pressurePath(ctx, o) {
  const p = o.points;
  // Fill the pressure envelope once so overlapping pen samples do not
  // accumulate extra opacity at joins. All subpaths wind clockwise.
  ctx.beginPath();
  let previous;
  for (const point of p) {
    const r = strokeWidth(o, point) / 2;
    ctx.moveTo(point.x + r, point.y);
    ctx.arc(point.x, point.y, r, 0, Math.PI * 2);
    if (previous) {
      const dx = point.x - previous.x,
        dy = point.y - previous.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 0) {
        const nx = -dy / distance,
          ny = dx / distance;
        const r0 = strokeWidth(o, previous) / 2;
        ctx.moveTo(previous.x + nx * r0, previous.y + ny * r0);
        ctx.lineTo(previous.x - nx * r0, previous.y - ny * r0);
        ctx.lineTo(point.x - nx * r, point.y - ny * r);
        ctx.lineTo(point.x + nx * r, point.y + ny * r);
        ctx.closePath();
      }
    }
    previous = point;
  }
  ctx.fill();
}
export function paintObject(ctx, o, dark = false, images) {
  if (dark && o.type !== "note" && o.type !== "art") {
    const color = visibleInk(o.color, true);
    if (color !== o.color) o = { ...o, color };
  }
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = o.width || 3;
  ctx.globalAlpha = o.opacity ?? 1;
  if (o.rotation) {
    const cx = o.x + o.w / 2,
      cy = o.y + o.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate((o.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  if (o.type === "image") {
    const image = images?.get(o.src);
    if (image) ctx.drawImage(image, o.x, o.y, o.w, o.h);
  } else if (o.type === "art") {
    drawArt(ctx, o, dark);
  } else if (o.type === "pen" || o.type === "highlighter") {
    const p = o.points;
    if (!p?.length) {
      ctx.restore();
      return;
    }
    if (!o.pressure || o.type === "highlighter") {
      if (p.length === 1) {
        ctx.beginPath();
        ctx.arc(p[0].x, p[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        path(ctx, p);
        ctx.stroke();
      }
    } else {
      pressurePath(ctx, o);
    }
  } else if (o.type === "line" || o.type === "arrow") {
    path(ctx, o.points);
    ctx.stroke();
    if (o.type === "arrow") {
      path(ctx, arrowHead(o.points, o.width));
      ctx.stroke();
    }
  } else if (o.type === "rectangle" || o.type === "ellipse") {
    const b = bounds(o);
    ctx.beginPath();
    if (o.type === "rectangle") ctx.rect(b.x, b.y, b.w, b.h);
    else
      ctx.ellipse(
        b.x + b.w / 2,
        b.y + b.h / 2,
        Math.max(0.1, b.w / 2),
        Math.max(0.1, b.h / 2),
        0,
        0,
        Math.PI * 2,
      );
    if (o.fill) {
      ctx.fillStyle = o.fill;
      ctx.fill();
    }
    ctx.stroke();
  } else if (o.type === "text" || o.type === "note") {
    const { x, y, w, h } = o;
    if (o.type === "note") {
      ctx.save();
      ctx.shadowOffsetY = 6;
      ctx.shadowBlur = 11;
      ctx.shadowColor = "#36201320";
      ctx.fillStyle = o.fill || "#ffea93";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
      ctx.restore();
      if (o.tape) {
        ctx.fillStyle = "#e2ddd2ae";
        ctx.fillRect(x + w / 2 - 57, y - 14, 114, 31);
      }
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.textBaseline = "middle";
    ctx.fillStyle = o.color;
    if (o.type === "note" && o.tape) {
      const [title, ...items] = o.text.split("\n");
      ctx.font = '700 45px "Caveat Variable", cursive';
      ctx.fillText(title, x + 27, y + 53, w - 54);
      ctx.strokeStyle = o.color;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(x + 26, y + 81);
      ctx.quadraticCurveTo(
        x + 91,
        y + 76,
        x + Math.min(w - 25, 31 + ctx.measureText(title).width),
        y + 79,
      );
      ctx.stroke();
      ctx.font = '29px "Patrick Hand", cursive';
      items.forEach((row, i) => {
        const by = y + 119 + i * 45;
        ctx.beginPath();
        ctx.arc(x + 31, by, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(row, x + 48, by, w - 67);
      });
    } else if (o.hand) {
      ctx.textAlign = "center";
      ctx.font = "700 " + o.fontSize + 'px "Caveat Variable", cursive';
      ctx.fillText(o.text, x + w / 2, y + h / 2, w - 3);
    } else {
      const pad = o.type === "note" ? 20 : 0,
        size = o.fontSize || 28;
      ctx.font = size + 'px "Patrick Hand", sans-serif';
      ctx.textBaseline = "top";
      wrappedLines(ctx, o.text || "", w - pad * 2).forEach((line, i) =>
        ctx.fillText(line, x + pad, y + pad + i * size * 1.35, w - pad * 2),
      );
    }
  }
  ctx.restore();
}
export function paintPage(
  ctx,
  board,
  { grid = false, transparent = false, images } = {},
) {
  if (!transparent) {
    ctx.fillStyle = board.background || "#fff";
    ctx.fillRect(-100000, -100000, 200000, 200000);
  }
  if (grid) {
    ctx.fillStyle = "#9cb0b180";
    for (let x = 24; x < PAGE.width; x += 24)
      for (let y = 24; y < PAGE.height; y += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
      }
  }
  for (const o of board.objects) paintObject(ctx, o, false, images);
}
export function makeCanvas(
  board,
  { scale = 1, transparent = false, area = PAGE, images } = {},
) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(area.width * scale);
  c.height = Math.ceil(area.height * scale);
  const ctx = c.getContext("2d");
  ctx.scale(scale, scale);
  ctx.translate(-(area.x || 0), -(area.y || 0));
  paintPage(ctx, board, { transparent, images });
  return c;
}
const escapeXml = (s) =>
  String(s).replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c],
  );
export function svgExport(board, area = PAGE, transparent = false) {
  const p = (pts) => pts.map((v) => v.x + "," + v.y).join(" ");

  const content = board.objects
    .map((o) => {
      const base =
        'stroke="' +
        escapeXml(o.color) +
        '" stroke-width="' +
        o.width +
        '" fill="none" stroke-linejoin="round" stroke-linecap="round"';
      const start = '<g opacity="' + o.opacity + '">',
        end = "</g>";
      let s = "";
      if (o.type === "image") {
        s = `<image x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" preserveAspectRatio="none" href="${escapeXml(o.src)}"/>`;
      } else if (o.type === "art") {
        const cx = o.x + o.w / 2,
          cy = o.y + o.h / 2;
        s =
          '<g transform="translate(' +
          cx +
          " " +
          cy +
          ") rotate(" +
          (o.rotation || 0) +
          ") translate(" +
          (o.ox || 0) +
          " " +
          (o.oy || 0) +
          ')">' +
          art[o.kind]
            .map(
              ([d, f, c = "#272636", w = 4.5]) =>
                '<path d="' +
                d +
                '" fill="' +
                (f || "none") +
                '" stroke="' +
                c +
                '" stroke-width="' +
                w +
                '" stroke-linecap="round" stroke-linejoin="round"/>',
            )
            .join("") +
          "</g>";
      } else if (o.type === "note" || o.type === "text") {
        const pad = 48,
          c = document.createElement("canvas");
        c.width = (o.w + pad * 2) * 2;
        c.height = (o.h + pad * 2) * 2;
        const ctx = c.getContext("2d");
        ctx.scale(2, 2);
        ctx.translate(pad - o.x, pad - o.y);
        paintObject(ctx, o);
        s =
          '<image x="' +
          (o.x - pad) +
          '" y="' +
          (o.y - pad) +
          '" width="' +
          c.width / 2 +
          '" height="' +
          c.height / 2 +
          '" href="' +
          c.toDataURL() +
          '"/>';
      } else if (o.points) {
        if (o.type === "pen" && o.pressure) {
          // Use the same tapered geometry for vector and raster output.
          const commands = [];
          const writer = {
            beginPath() {},
            fill() {},
            moveTo(x, y) {
              commands.push(`M${x} ${y}`);
            },
            lineTo(x, y) {
              commands.push(`L${x} ${y}`);
            },
            closePath() {
              commands.push("Z");
            },
            arc(x, y, r) {
              commands.push(
                `a${r} ${r} 0 1 1 ${-2 * r} 0a${r} ${r} 0 1 1 ${2 * r} 0`,
              );
            },
          };
          pressurePath(writer, o);
          s =
            '<path fill="' +
            escapeXml(o.color) +
            '" d="' +
            commands.join(" ") +
            '"/>';
        } else
          s =
            o.points.length === 1
              ? '<circle cx="' +
                o.points[0].x +
                '" cy="' +
                o.points[0].y +
                '" r="' +
                o.width / 2 +
                '" fill="' +
                o.color +
                '"/>'
              : '<polyline points="' + p(o.points) + '" ' + base + "/>";
        if (o.type === "arrow")
          s +=
            '<polyline points="' +
            p(arrowHead(o.points, o.width)) +
            '" ' +
            base +
            "/>";
      } else if (o.type === "rectangle" || o.type === "ellipse") {
        const b = bounds(o),
          fill = o.fill || "none",
          sty =
            'stroke="' +
            o.color +
            '" stroke-width="' +
            o.width +
            '" fill="' +
            fill +
            '"';
        s =
          o.type === "rectangle"
            ? '<rect x="' +
              b.x +
              '" y="' +
              b.y +
              '" width="' +
              b.w +
              '" height="' +
              b.h +
              '" ' +
              sty +
              "/>"
            : '<ellipse cx="' +
              (b.x + b.w / 2) +
              '" cy="' +
              (b.y + b.h / 2) +
              '" rx="' +
              b.w / 2 +
              '" ry="' +
              b.h / 2 +
              '" ' +
              sty +
              "/>";
      }
      return start + s + end;
    })
    .join("");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    area.width +
    '" height="' +
    area.height +
    '" viewBox="' +
    (area.x || 0) +
    " " +
    (area.y || 0) +
    " " +
    area.width +
    " " +
    area.height +
    '">' +
    (transparent
      ? ""
      : '<rect x="' +
        (area.x || 0) +
        '" y="' +
        (area.y || 0) +
        '" width="' +
        area.width +
        '" height="' +
        area.height +
        '" fill="' +
        board.background +
        '"/>') +
    content +
    "</svg>"
  );
}
