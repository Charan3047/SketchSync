package in.sketchsync;

import static in.sketchsync.Check.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class Room {
  private final JdbcTemplate db;
  private final ObjectMapper json;

  Room(JdbcTemplate db, ObjectMapper json) {
    this.db = db;
    this.json = json;
  }

  static String encode(JsonNode nodes) {
    var value = nodes.toString();
    require(
        value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 4500000,
        "Drawing exceeds 4.5 MB. Split it into several boards.");
    return value;
  }

  public String displayName(String account) {
    return db.queryForObject("SELECT display_name FROM accounts WHERE id=?", String.class, account);
  }

  String role(String id, String account) {
    return db
        .queryForList(
            "SELECT access_level FROM members WHERE board_id=? AND account_id=?",
            String.class,
            id,
            account)
        .stream()
        .findFirst()
        .orElse(null);
  }

  String access(String id, String account) {
    String role = role(id, account);
    if (role == null) throw new Denied();
    return role;
  }

  void owner(String id, String account) {
    if (!"owner".equals(role(id, account))) throw new Denied();
  }

  @Transactional(rollbackFor = Exception.class)
  public void checkpoint(String id, String account) throws Exception {
    if (access(id, account).equals("viewer")) throw new Denied();
    String data = db.queryForObject("SELECT drawing FROM boards WHERE id=?", String.class, id);
    db.update(
        "INSERT INTO checkpoints VALUES (?,?,?,?,?)",
        uuid(),
        id,
        System.currentTimeMillis(),
        data,
        json.readTree(data).size());
    var keys =
        db.queryForList(
            "SELECT id FROM checkpoints WHERE board_id=? ORDER BY saved_at DESC", String.class, id);
    for (int i = 12; i < keys.size(); i++)
      db.update("DELETE FROM checkpoints WHERE id=?", keys.get(i));
  }

  ObjectNode snapshot(String id, String account) throws Exception {
    String permission = access(id, account);
    var b = db.queryForMap("SELECT * FROM boards WHERE id=?", id);
    ObjectNode out =
        json.createObjectNode()
            .put("id", id)
            .put("permission", permission)
            .put("title", b.get("title").toString())
            .put("background", b.get("background").toString())
            .put("revision", ((Number) b.get("revision")).longValue())
            .put("updatedAt", ((Number) b.get("updated_at")).longValue());
    out.set("objects", json.readTree(b.get("drawing").toString()));
    var messages =
        db.queryForList(
            "SELECT m.revision AS id,m.account_id AS author,a.display_name AS name,m.body AS body,m.sent_at AS stamp FROM"
                + " messages m JOIN accounts a ON a.id=m.account_id WHERE m.board_id=? ORDER BY"
                + " m.revision DESC LIMIT 200",
            id);
    Collections.reverse(messages);
    var list = out.putArray("messages");
    for (var m : messages)
      list.addObject()
          .put("id", m.get("id").toString())
          .put("authorId", m.get("author").toString())
          .put("name", m.get("name").toString())
          .put("text", m.get("body").toString())
          .put("time", ((Number) m.get("stamp")).longValue());
    return out;
  }

  // A receipt and the board change commit together. Replaying a request after a
  // lost acknowledgement cannot duplicate a chat message or apply an old move.
  @Transactional(rollbackFor = Exception.class)
  public ObjectNode apply(String id, String user, String requestId, JsonNode op, long base)
      throws Exception {
    String level = access(id, user), type = text(op, "type", 12);
    if (level.equals("viewer") && !type.equals("chat")) throw new Denied();
    long prev =
        db.queryForObject("SELECT revision FROM boards WHERE id=? FOR UPDATE", Long.class, id);
    if (db.queryForObject(
            "SELECT COUNT(*) FROM receipts WHERE board_id=? AND account_id=? AND op_id=?",
            Integer.class,
            id,
            user,
            requestId)
        > 0) return null;
    long rev = prev + 1, now = System.currentTimeMillis();
    ObjectNode result = json.createObjectNode().put("type", type);
    switch (type) {
      case "chat" -> {
        String msg = text(op.path("message"), "text", 2000);
        String name =
            db.queryForObject("SELECT display_name FROM accounts WHERE id=?", String.class, user);
        db.update("INSERT INTO messages VALUES (?,?,?,?,?)", id, rev, user, msg, now);
        result
            .putObject("message")
            .put("id", Long.toString(rev))
            .put("authorId", user)
            .put("text", msg)
            .put("time", now)
            .put("name", name);
      }
      case "meta" -> {
        var patch = op.path("patch");
        var changed = result.putObject("patch");
        if (patch.has("title")) {
          var title = text(patch, "title", 120);
          db.update("UPDATE boards SET title=? WHERE id=?", title, id);
          changed.put("title", title);
        }
        if (patch.has("background")) {
          String bg = color(patch, "background");
          db.update("UPDATE boards SET background=? WHERE id=?", bg, id);
          changed.put("background", bg);
        }
        require(!changed.isEmpty(), "Invalid board settings.");
      }
      case "add", "update", "remove", "replace" -> {
        ArrayNode nodes;
        if (type.equals("replace")) {
          require(base == prev, "The drawing changed. Review and try again.");
          drawing(op.path("objects"));
          nodes = (ArrayNode) op.get("objects");
          result.set("objects", nodes);
        } else {
          nodes =
              (ArrayNode)
                  json.readTree(
                      db.queryForObject("SELECT drawing FROM boards WHERE id=?", String.class, id));
          var obj = op.path("object");
          if (!type.equals("remove")) object(obj);
          String key = text(type.equals("remove") ? op : obj, "id", 80);
          int found = -1;
          for (int i = 0; i < nodes.size(); i++)
            if (nodes.get(i).path("id").asText().equals(key)) {
              found = i;
              break;
            }
          if (type.equals("remove")) {
            if (found != -1) nodes.remove(found);
            result.put("id", key);
          } else {
            if (type.equals("add")) {
              require(found < 0 && nodes.size() < 10000, "Duplicate item or board full.");
              nodes.add(obj);
            } else {
              require(found >= 0, "That object has been removed.");
              nodes.set(found, obj);
            }
            result.set("object", obj);
          }
        }
        db.update("UPDATE boards SET drawing=? WHERE id=?", encode(nodes), id);
      }
      default -> throw new IllegalArgumentException("Unsupported operation.");
    }
    db.update("UPDATE boards SET revision=?, updated_at=? WHERE id=?", rev, now, id);
    db.update("INSERT INTO receipts VALUES (?,?,?)", id, user, requestId);
    var envelope =
        json.createObjectNode().put("type", "op").put("revision", rev).put("requestId", requestId);
    envelope.set("payload", result);
    return envelope;
  }
}
