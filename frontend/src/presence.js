const colours = [
  "#b9a5ff",
  "#83ddc4",
  "#ffaaca",
  "#98caff",
  "#ffcc82",
  "#b4d989",
];

export function participantColour(id) {
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  return colours[Math.abs(hash) % colours.length];
}

export function groupPresent(accountId, peers) {
  const people = new Set([accountId]);
  for (const [tab, peer] of Object.entries(peers)) {
    if (peer.name) people.add(peer.accountId || tab);
  }
  return people.size > 2;
}

export function paintCursor(ctx, id, name, pos, view, local = false) {
  if (!pos) return;
  const { scale, x, y, w, h } = view;
  const px = x + pos.x * scale,
    py = y + pos.y * scale;
  if (px < 0 || px > w || py < 0 || py > h) return;
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.scale(1 / scale, 1 / scale);
  ctx.fillStyle = participantColour(id);
  if (!local) {
    const arrow = new Path2D("M0 0L4 17L8 12L14 10Z");
    ctx.strokeStyle = "#282637";
    ctx.lineWidth = 2;
    ctx.fill(arrow);
    ctx.stroke(arrow);
  }
  if (!name) {
    ctx.restore();
    return;
  }
  ctx.font = '600 12px "DM Sans Variable", sans-serif';
  const width = Math.min(168, ctx.measureText(name).width + 14);
  const left = Math.max(-px, Math.min(13, w - px - width));
  const top = py + 36 <= h ? 15 : -25;
  ctx.beginPath();
  ctx.roundRect(left, top, width, 21, 6);
  ctx.fill();
  ctx.fillStyle = "#211e30";
  ctx.textBaseline = "middle";
  ctx.fillText(name, left + 7, top + 11, width - 14);
  ctx.restore();
}
