package in.sketchsync;

import static in.sketchsync.Check.*;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class Boards {
  final JdbcTemplate db;
  final ObjectMapper json;
  final Live live;

  Boards(JdbcTemplate db, ObjectMapper json, Live live) {
    this.db = db;
    this.json = json;
    this.live = live;
  }

  @GetMapping("/boards")
  List<Map<String, Object>> list(Principal p) {
    return db.queryForList(
        "SELECT b.id,b.title,m.access_level AS permission FROM boards b JOIN members m ON"
            + " b.id=m.board_id WHERE m.account_id=? ORDER BY b.updated_at DESC",
        p.getName());
  }

  @PostMapping("/boards")
  @Transactional
  Map<String, String> create(Principal p, @RequestBody JsonNode body) {
    String id = uuid(), title = text(body, "title", 120), bg = color(body, "background");
    drawing(body.path("objects"));
    String content = Room.encode(body.get("objects"));
    db.update(
        "INSERT INTO boards VALUES (?,?,?,?,0,?)",
        id,
        title,
        bg,
        content,
        System.currentTimeMillis());
    db.update("INSERT INTO members VALUES (?,?,'owner')", id, p.getName());
    return Map.of("id", id);
  }

  @DeleteMapping("/boards/{id}")
  void delete(Principal p, @PathVariable String id) {
    synchronized (live.lock(id)) {
      live.room.owner(id, p.getName());
      db.update("DELETE FROM boards WHERE id=?", id);
      live.kick(id, null, "deleted");
    }
  }

  @GetMapping("/boards/{id}/members")
  List<Map<String, Object>> members(Principal p, @PathVariable String id) {
    live.room.owner(id, p.getName());
    return db.queryForList(
        "SELECT a.id, a.username,a.display_name AS name,m.access_level AS permission FROM members m"
            + " JOIN accounts a ON a.id=m.account_id WHERE m.board_id=?",
        id);
  }

  @PostMapping("/boards/{id}/members")
  void manage(Principal p, @PathVariable String id, @RequestBody JsonNode body) {
    String role = text(body, "role", 10),
        username = text(body, "username", 32).toLowerCase(Locale.ROOT);
    require(Set.of("viewer", "editor", "remove").contains(role), "Invalid permission.");
    synchronized (live.lock(id)) {
      live.room.owner(id, p.getName());
      var rows =
          db.queryForList("SELECT id FROM accounts WHERE username=?", String.class, username);
      require(!rows.isEmpty(), "No account found with that username.");
      String user = rows.getFirst();
      require(!user.equals(p.getName()), "Owner access cannot be changed.");
      if (role.equals("remove"))
        db.update("DELETE FROM members WHERE board_id=? AND account_id=?", id, user);
      else if (db.update(
              "UPDATE members SET access_level=? WHERE board_id=? AND account_id=?", role, id, user)
          == 0) db.update("INSERT INTO members VALUES (?,?,?)", id, user, role);
      live.kick(id, user, role.equals("remove") ? "revoked" : "changed");
    }
  }

  static String digest(String s) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      throw new IllegalStateException(e);
    }
  }

  @PostMapping("/boards/{id}/links")
  Map<String, String> link(Principal p, @PathVariable String id, @RequestBody JsonNode body) {
    live.room.owner(id, p.getName());
    String role = text(body, "role", 10);
    require(Set.of("viewer", "editor").contains(role), "Invalid permission.");
    String token = uuid() + uuid();
    db.update(
        "INSERT INTO board_links VALUES (?,?,?,?)",
        digest(token),
        id,
        role,
        System.currentTimeMillis() + 86400000);
    return Map.of("token", token);
  }

  @DeleteMapping("/boards/{id}/links")
  void cancel(Principal p, @PathVariable String id) {
    live.room.owner(id, p.getName());
    db.update("DELETE FROM board_links WHERE board_id=?", id);
  }

  @PostMapping("/redeem")
  @Transactional
  Map<String, String> redeem(Principal p, @RequestBody JsonNode body) {
    String hash = digest(text(body, "token", 80));
    var links =
        db.queryForList(
            "SELECT * FROM board_links WHERE token_hash=? AND expires_at>? FOR UPDATE",
            hash,
            System.currentTimeMillis());
    require(!links.isEmpty(), "Invitation expired, cancelled or already used.");
    var row = links.getFirst();
    String id = row.get("board_id").toString(), role = row.get("access_level").toString();
    String current = live.room.role(id, p.getName());
    if ("owner".equals(current)) return Map.of("id", id);
    if (current == null) db.update("INSERT INTO members VALUES (?,?,?)", id, p.getName(), role);
    else if (role.equals("editor") && current.equals("viewer"))
      db.update(
          "UPDATE members SET access_level='editor' WHERE board_id=? AND account_id=?",
          id,
          p.getName());
    db.update("DELETE FROM board_links WHERE token_hash=?", hash);
    return Map.of("id", id);
  }

  @GetMapping("/boards/{id}/versions")
  List<Map<String, Object>> versions(Principal p, @PathVariable String id) {
    live.room.access(id, p.getName());
    return db.queryForList(
        "SELECT id,saved_at AS stamp,item_count AS items FROM checkpoints WHERE board_id=? ORDER BY"
            + " saved_at DESC",
        id);
  }

  @GetMapping("/boards/{id}/versions/{key}")
  JsonNode version(Principal p, @PathVariable String id, @PathVariable String key)
      throws Exception {
    live.room.access(id, p.getName());
    var result =
        db.queryForList(
            "SELECT drawing FROM checkpoints WHERE board_id=? AND id=?", String.class, id, key);
    require(!result.isEmpty(), "Checkpoint no longer exists.");
    return json.readTree(result.getFirst());
  }

  @PostMapping("/boards/{id}/versions")
  void saveVersion(Principal p, @PathVariable String id) throws Exception {
    synchronized (live.lock(id)) {
      live.room.checkpoint(id, p.getName());
    }
  }
}
