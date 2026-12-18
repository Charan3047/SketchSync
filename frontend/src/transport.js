import { sessionId, uid, applyOperation } from "./model.js";
import { backendUrl } from "./api.js";

// Keep one authoritative server snapshot and project our unacknowledged edits
// over it. Operations are resent with their original IDs after reconnecting.
export function createTransport(boardId, onEvent) {
  let socket,
    retry,
    stopped = false,
    ready = false,
    confirmed,
    backoff = 400;
  const pending = [];
  const status = () =>
    onEvent({ type: "status", saved: ready && !pending.length, online: ready });
  const render = () =>
    onEvent({
      type: "render",
      board: pending.reduce(
        (b, item) => applyOperation(b, item.payload),
        confirmed,
      ),
    });
  function flush() {
    const item = pending[0];
    if (!ready || !item || item.sent || socket.readyState !== WebSocket.OPEN)
      return;
    item.sent = true;
    socket.send(
      JSON.stringify({
        type: "op",
        requestId: item.requestId,
        base: item.base,
        payload: item.payload,
      }),
    );
  }
  function send(type, payload = {}, target = null) {
    if (type === "op") {
      if (!confirmed || !ready) return;
      if (JSON.stringify(payload).length > 4700000) {
        onEvent({
          type: "rejected",
          error: "Change too large. Split the drawing.",
        });
        return;
      }
      pending.push({
        payload,
        requestId: uid(),
        base: confirmed.revision + pending.length,
      });
      render();
      status();
      flush();
    } else if (ready && socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ type, payload, target }));
  }
  function connect() {
    const uri = backendUrl("/live/" + boardId + "/" + sessionId);
    uri.protocol = uri.protocol === "https:" ? "wss:" : "ws:";
    socket = new WebSocket(uri);
    socket.onmessage = (e) => {
      if (stopped) return;
      const v = JSON.parse(e.data);
      if (v.type === "state") {
        confirmed = v.board;
        ready = true;
        backoff = 400;
        render();
        status();
        flush();
        send("hello");
        return;
      }
      if (["op", "ack", "rejected"].includes(v.type)) {
        if (v.type === "op") {
          confirmed = {
            ...applyOperation(confirmed, v.payload),
            revision: v.revision,
          };
          if (v.sender !== sessionId) onEvent(v);
        }
        if (v.type === "rejected") onEvent(v);
        if (
          (!v.sender || v.sender === sessionId) &&
          pending[0]?.requestId === v.requestId
        )
          pending.shift();
        render();
        status();
        flush();
        return;
      }
      if (["changed", "revoked", "deleted", "expired"].includes(v.type))
        stopped = true;
      onEvent(v);
    };
    socket.onclose = (e) => {
      if (stopped) return;
      ready = false;
      status();
      if (e.code === 1008) {
        stopped = true;
        onEvent({ type: "expired" });
        return;
      }
      if (pending.length) pending[0].sent = false;
      retry = setTimeout(async () => {
        if (stopped) return;
        try {
          const r = await fetch(backendUrl("/api/session"), {
            credentials: "include",
            cache: "no-store",
          });
          if (r.ok && !(await r.json()).user) {
            onEvent({ type: "expired" });
            return;
          }
        } catch {}
        if (!stopped) connect();
      }, backoff);
      backoff = Math.min(8000, backoff * 2);
    };
  }
  connect();
  return {
    send,
    close() {
      stopped = true;
      clearTimeout(retry);
      socket.close();
    },
  };
}
