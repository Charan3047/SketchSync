// End-to-end contract test for the actual browser transport and editable template.
// Use an isolated test database. The script creates a unique test identity.
import { WebSocket as WS } from "ws";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { starter, withoutTemplate } from "../frontend/src/starter.js";
import { createTransport } from "../frontend/src/transport.js";
const origin = process.env.SKETCHSYNC_URL || "http://127.0.0.1:8080";
globalThis.location = { origin, protocol: new URL(origin).protocol };
const nativeFetch = globalThis.fetch;
let cookie = "",
  csrf = "";
async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch(origin + "/api" + path, {
    method,
    body: JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      "X-CSRF-TOKEN": csrf,
    },
  });
  assert.equal(r.ok, true, path + " returned " + r.status);
  const s = r.headers
    .getSetCookie()
    .filter((x) => x.startsWith("JSESSIONID="))
    .pop();
  if (s) cookie = s.split(";")[0];
  const text = await r.text(),
    data = text && JSON.parse(text);
  if (data.csrf) csrf = data.csrf;
  return data;
}
let sockets = [];
// Reconnect checks the session with a relative URL and the browser's cookie.
globalThis.fetch = (url, options = {}) =>
  nativeFetch(new URL(url, origin), {
    ...options,
    headers: { Cookie: cookie, ...options.headers },
  });
globalThis.WebSocket = class extends WS {
  constructor(url) {
    super(url, { origin, headers: { Cookie: cookie } });
    sockets.push(this);
  }
};
await api("/session");
const identity = {
  username: "test_" + randomUUID().slice(0, 12),
  name: "Sample",
  password: randomUUID(),
};
await api("/signup", identity);
const { user } = await api("/session");
assert.equal(user.name, identity.name);
const template = starter();
const { id } = await api("/boards", template);
assert.equal((await api("/boards"))[0].permission, "owner");
let view,
  ready = false,
  errors = [];
const channel = createTransport(id, (e) => {
  if (e.type === "render") view = e.board;
  if (e.type === "status") ready = e.saved;
  if (e.type === "rejected") errors.push(e.error);
});
async function until(fn) {
  const limit = Date.now() + 8000;
  while (!fn()) {
    if (Date.now() > limit) throw Error("Timed out waiting for the server");
    await new Promise((r) => setTimeout(r, 30));
  }
}
try {
  await until(() => ready);
  assert.deepEqual(view.objects, template.objects);
  // A state can arrive just before a failing hello closes the connection.
  // Exercise two normal presence intervals before making the first edit.
  for (let i = 0; i < 2; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    assert.equal(sockets.length, 1, "Connection restarted during presence");
    assert.equal(ready, true);
    channel.send("here", { name: identity.name, viewer: false });
  }
  assert.equal(view.permission, "owner");
  const stroke = {
    id: randomUUID(),
    type: "pen",
    width: 5,
    color: "#123456",
    opacity: 1,
    pressure: true,
    points: [
      { x: 10, y: 20, pressure: 0.3 },
      { x: 14, y: 36, pressure: 0.6 },
    ],
  };
  channel.send("op", { type: "add", object: stroke });
  await until(() => ready);
  assert.equal(sockets.length, 1);
  console.log("PASS 20 seconds of uninterrupted presence and an acknowledged stroke");
  channel.send("op", { type: "meta", patch: { title: "Recovered" } });
  channel.send("op", { type: "chat", message: { text: "Ready" } });
  sockets.at(-1).terminate();
  await until(() => sockets.length >= 2 && ready);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(sockets.length, 2);
  assert.equal(ready, true);
  assert.deepEqual(errors, []);
  assert.equal(view.title, "Recovered");
  assert.equal(view.messages.length, 1);
  assert.deepEqual(view.objects.at(-1), stroke);
  console.log(
    "PASS browser transport, launch template, pressure stroke, queue and mid-edit reconnect",
  );
  channel.send("op",{type:"replace",objects:withoutTemplate(view.objects)});
  await until(()=>ready);
  assert.deepEqual(view.objects,[stroke]);
  const updated={...stroke,width:18,opacity:0.6,pressure:false};
  const highlighter={...updated,id:randomUUID(),type:"highlighter",width:3,opacity:0.82};
  channel.send("op",{type:"update",object:updated});
  channel.send("op",{type:"add",object:highlighter});
  await until(()=>ready);
  sockets.at(-1).terminate();
  await until(()=>sockets.length===3 && ready);
  assert.deepEqual(view.objects,[updated,highlighter]);
  assert.equal(view.messages.length,1);
  assert.deepEqual(errors,[]);
  console.log("PASS template removal and pen/highlighter widths, opacity and chat after reload");
} finally {
  channel.close();
}
await api("/boards/" + id, undefined, "DELETE");
assert.equal((await api("/boards")).length, 0);
console.log("PASS owner delete and list refresh");
