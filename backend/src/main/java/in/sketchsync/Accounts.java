package in.sketchsync;

import static in.sketchsync.Check.*;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.*;
import java.security.Principal;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class Accounts {
  final JdbcTemplate db;
  private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder(11);
  private final String dummy = bcrypt.encode(UUID.randomUUID().toString());

  Accounts(JdbcTemplate db) {
    this.db = db;
  }

  Map<String, Object> user(String id) {
    return db.queryForMap("SELECT id,username,display_name AS name FROM accounts WHERE id=?", id);
  }

  @GetMapping("/session")
  Map<String, Object> session(Principal p, CsrfToken token) {
    var out = new HashMap<String, Object>();
    out.put("csrf", token.getToken());
    if (p != null) {
      out.put("user", user(p.getName()));
      var servers = new ArrayList<Map<String, String>>();
      String stun = System.getenv("STUN_URL"),
          turn = System.getenv("TURN_URL"),
          secret = System.getenv("TURN_SECRET");
      if (stun != null && !stun.isBlank()) servers.add(Map.of("urls", stun));
      if (turn != null && !turn.isBlank() && secret != null && !secret.isBlank()) {
        String login = (System.currentTimeMillis() / 1000 + 43200) + ":" + p.getName();
        try {
          var mac = javax.crypto.Mac.getInstance("HmacSHA1");
          mac.init(
              new javax.crypto.spec.SecretKeySpec(
                  secret.getBytes(java.nio.charset.StandardCharsets.UTF_8), "HmacSHA1"));
          String credential =
              Base64.getEncoder()
                  .encodeToString(
                      mac.doFinal(login.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
          servers.add(Map.of("urls", turn, "username", login, "credential", credential));
        } catch (java.security.GeneralSecurityException ex) {
          throw new IllegalStateException(ex);
        }
      }
      out.put("ice", servers);
    }
    return out;
  }

  @PostMapping({"/signup", "/login"})
  Map<String, Object> access(
      @RequestBody JsonNode body, HttpServletRequest req, HttpServletResponse resp) {
    String username = text(body, "username", 32).toLowerCase(Locale.ROOT);
    require(
        username.matches("[a-z0-9_.-]{3,32}"),
        "Use 3–32 letters, numbers, dots, hyphens or underscores.");
    String password = body.path("password").asText("");
    require(
        password.length() >= 8
            && password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72,
        "Use at least 8 characters and at most 72 bytes for the password.");
    String id;
    if (req.getServletPath().endsWith("/signup")) {
      id = uuid();
      try {
        db.update(
            "INSERT INTO accounts VALUES (?,?,?,?)",
            id,
            username,
            text(body, "name", 28),
            bcrypt.encode(password));
      } catch (DuplicateKeyException e) {
        throw new IllegalArgumentException("Username already in use.");
      }
    } else {
      var list =
          db.queryForList("SELECT id,password_hash FROM accounts WHERE username=?", username);
      if (!bcrypt.matches(
              password, list.isEmpty() ? dummy : list.get(0).get("password_hash").toString())
          || list.isEmpty())
        throw new IllegalArgumentException("Username or password is incorrect.");
      id = list.get(0).get("id").toString();
    }
    var old = req.getSession(false);
    if (old != null) old.invalidate();
    var ctx = SecurityContextHolder.createEmptyContext();
    ctx.setAuthentication(
        new UsernamePasswordAuthenticationToken(
            id, null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    SecurityContextHolder.setContext(ctx);
    new HttpSessionSecurityContextRepository().saveContext(ctx, req, resp);
    return user(id);
  }

  @PostMapping("/profile")
  Map<String, Object> profile(Principal p, @RequestBody JsonNode body) {
    db.update("UPDATE accounts SET display_name=? WHERE id=?", text(body, "name", 28), p.getName());
    return user(p.getName());
  }
}

@RestControllerAdvice
class Errors {
  @ExceptionHandler(IllegalArgumentException.class)
  ResponseEntity<?> invalid(IllegalArgumentException e) {
    return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
  }

  @ExceptionHandler(Denied.class)
  ResponseEntity<?> denied() {
    return ResponseEntity.status(403)
        .body(Map.of("error", "Board unavailable or insufficient permissions."));
  }
}

class Denied extends RuntimeException {}
