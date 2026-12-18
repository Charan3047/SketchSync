package in.sketchsync;

import static in.sketchsync.Check.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.*;
import java.util.*;
import java.util.concurrent.*;
import org.springframework.boot.web.servlet.ServletListenerRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.handler.*;
import org.springframework.web.socket.server.support.HttpSessionHandshakeInterceptor;

@Component
class Live extends TextWebSocketHandler {
  record Peer(String board, String user, String tab, String session, WebSocketSession ws) {}

  final Room room;
  private final ObjectMapper json;
  private final Map<String, Peer> peers = new ConcurrentHashMap<>();
  private final Object[] locks = new Object[128];

  Live(Room room, ObjectMapper json) {
    this.room = room;
    this.json = json;
    Arrays.setAll(locks, i -> new Object());
  }

  Object lock(String board) {
    return locks[Math.floorMod(board.hashCode(), locks.length)];
  }

  @Bean
  ServletListenerRegistrationBean<HttpSessionListener> sessionExpiry() {
    return new ServletListenerRegistrationBean<>(
        new HttpSessionListener() {
          public void sessionDestroyed(HttpSessionEvent event) {
            for (var p : peers.values())
              if (p.session.equals(event.getSession().getId())) {
                synchronized (lock(p.board)) {
                  drop(p, "expired");
                }
              }
          }
        });
  }

  private void send(Peer p, JsonNode msg) {
    try {
      if (p.ws.isOpen()) p.ws.sendMessage(new TextMessage(msg.toString()));
    } catch (Exception ex) {
      try {
        p.ws.close();
      } catch (Exception ignored) {
      }
    }
  }

  private void drop(Peer p, String why) {
    send(p, json.createObjectNode().put("type", why));
    peers.remove(p.ws.getId());
    try {
      p.ws.close(CloseStatus.POLICY_VIOLATION);
    } catch (Exception ignored) {
    }
    relay(p, json.createObjectNode().put("type", "bye").put("sender", p.tab), null);
  }

  void kick(String board, String user, String why) {
    for (var p : peers.values())
      if (p.board.equals(board) && (user == null || user.equals(p.user))) drop(p, why);
  }

  private void relay(Peer from, ObjectNode msg, String target) {
    for (var p : peers.values())
      if (p.board.equals(from.board)
          && !p.tab.equals(from.tab)
          && (target == null || p.tab.equals(target))) send(p, msg);
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession ws) throws Exception {
    String[] parts = ws.getUri().getPath().split("/");
    String sid =
        (String) ws.getAttributes().get(HttpSessionHandshakeInterceptor.HTTP_SESSION_ID_ATTR_NAME);
    if (ws.getPrincipal() == null
        || sid == null
        || parts.length != 4
        || !parts[3].matches("[a-zA-Z0-9_-]{8,64}")) {
      ws.close(CloseStatus.POLICY_VIOLATION);
      return;
    }
    Peer p =
        new Peer(
            parts[2],
            ws.getPrincipal().getName(),
            parts[3],
            sid,
            new ConcurrentWebSocketSessionDecorator(ws, 8000, 10_000_000));
    synchronized (lock(p.board)) {
      try {
        if (peers.values().stream().anyMatch(q -> q.tab.equals(p.tab) && q.board.equals(p.board)))
          throw new Denied();
        var state = room.snapshot(p.board, p.user);
        peers.put(ws.getId(), p);
        send(p, json.createObjectNode().put("type", "state").set("board", state));
      } catch (Denied e) {
        drop(p, "revoked");
      }
    }
  }

  @Override
  public void afterConnectionClosed(WebSocketSession ws, CloseStatus status) {
    var p = peers.remove(ws.getId());
    if (p != null)
      synchronized (lock(p.board)) {
        relay(p, json.createObjectNode().put("type", "bye").put("sender", p.tab), null);
      }
  }

  @Override
  protected void handleTextMessage(WebSocketSession ws, TextMessage raw) throws Exception {
    Peer p = peers.get(ws.getId());
    if (p == null) return;
    synchronized (lock(p.board)) {
      if (!peers.containsKey(ws.getId())) return;
      JsonNode event = json.readTree(raw.getPayload());
      try {
        String type = text(event, "type", 24);
        JsonNode payload = event.path("payload");
        if (type.equals("op")) {
          String rid = text(event, "requestId", 64);
          var out = room.apply(p.board, p.user, rid, payload, event.path("base").asLong(-1));
          if (out == null)
            send(p, json.createObjectNode().put("type", "ack").put("requestId", rid));
          else {
            out.put("sender", p.tab);
            send(p, out);
            relay(p, out, null);
          }
          return;
        }
        if (raw.getPayloadLength() > 65536) return;
        var msg = json.createObjectNode().put("type", type).put("sender", p.tab);
        switch (type) {
          case "cursor" -> {
            point(payload.path("pos"));
            var cursor = msg.putObject("payload");
            cursor.set("pos", payload.get("pos"));
            if (payload.hasNonNull("preview") && !"viewer".equals(room.access(p.board, p.user))) {
              var preview = payload.path("preview");
              object(preview);
              cursor.set("preview", preview);
            } else cursor.putNull("preview");
          }
          case "hello", "here" -> {
            String role = room.access(p.board, p.user);
            String name = room.displayName(p.user);
            msg.putObject("payload")
                .put("accountId", p.user)
                .put("viewer", role.equals("viewer"))
                .put("name", name);
          }
          case "bye",
              "voice:join",
              "voice:present",
              "voice:leave",
              "voice:description",
              "voice:ice" ->
              msg.set("payload", payload);
          default -> {
            return;
          }
        }
        String target = event.path("target").asText(null);
        if (type.equals("voice:description") || type.equals("voice:ice")) {
          if (target == null) return;
        }
        relay(p, msg, target);
      } catch (Denied | IllegalArgumentException e) {
        var out =
            json.createObjectNode()
                .put("type", "rejected")
                .put("requestId", event.path("requestId").asText())
                .put(
                    "error",
                    e instanceof Denied ? "Editing requires editor access." : e.getMessage());
        send(p, out);
      }
    }
  }
}
