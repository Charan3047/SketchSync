# Using Drawn

- The first login opens a blank board. **Board menu → New from template** creates a separate sample board. On an older board choose **Board menu → Remove template** to keep your strokes, edited notes and chat. Undo restores the sample. **Clear board** removes all drawing objects.
- The vertical toolbar on the right of the canvas provides drawing tools, shapes, text, sticky notes and **Insert image** for PNG, JPG or WebP files. Click the stroke preview at the end of the toolbar for preset colours, thickness and opacity. The pen and highlighter keep separate settings. Press V to select an existing line before changing it.
- For more writing space, press **F** or choose **Board menu → Focus mode**. Keep drawing with your current tool. Press **F**, **Esc** or the top-right exit button to bring the controls back.
- Choose Pen or Highlighter and draw. With three or more people online, names appear beside cursors and above chat messages. Multiple tabs from one account count as one person. Pan horizontally with a sideways trackpad gesture or Shift + mouse wheel. An ordinary vertical wheel gesture zooms. Use the hand to pan in any direction or the fit icon to bring a distant sketch back into view. Select and drag to move objects. A round handle resizes strokes, shapes and images. Double-click notes and text to edit. Press ? for keyboard shortcuts.
- For a tablet, select Pen, then Canvas settings → Pressure sensitivity. Pen-only drawing blocks finger and mouse drawing. Enable it after checking that the browser identifies the stylus as a pen. Pressure depends on device, driver and browser.
- The bottom-left controls provide undo, redo, zoom and fit. Click the percentage to reset to 100%, where one drawing unit is one CSS pixel. The sun/moon button immediately left of Voice switches the workspace and default paper preview locally. **Board menu → Canvas settings** contains the dot grid and pen options.
- Chat starts closed. Click **Board chat** to open it alongside the board, or below it on a phone. Switch to **People** to see who is online. Use the chat button to close or reopen the panel while drawing.
- Share grants existing usernames access immediately. Alternatively, copy a single-use link and send it privately yourself. It expires after 24 hours. The recipient signs in or registers and chooses Join board. No mail provider is used. Owners can revoke unused links, change roles and remove members. Anyone holding an unused link can redeem it, so choose Viewer when editing is unnecessary. Removing a member does not invalidate separate unused links.
- Editors can draw, rename, change the background, clear and restore a board. Viewers can see and export content, chat and join audio. Only the owner controls access and can delete the original. Deletion cascades to its drawing, membership, messages, checkpoints, links and operation receipts.
- The server acknowledges every saved change. Version history retains 12 manual drawing checkpoints per board, independent of short-term undo. Restoring a checkpoint changes the drawing for all participants. Chat loads the most recent 200 messages. Audio is never stored.
- Export PNG, JPG, SVG, PDF or editable JSON. SVG preserves vector paths and embeds rendered text and notes. PDF flattens the drawing. JSON exports include board metadata and omit chat messages. Importing it creates a new private board.

## Database options

See the [quick start](../README.md#quick-start) for build and launch commands. Choose one database for ongoing work. Switching databases does not transfer accounts or existing boards.

### Docker Compose

The MySQL launcher uses Docker Compose v2. It generates a random application password on first use. Keep the generated .env file private and retain it with the database volume. MySQL runs on the internal network with no published database port. The Java container mounts the built `sketchsync.jar` read-only. Check status with `docker compose ps` and logs with `docker compose logs --tail 60 app`. Run `docker compose stop` to stop the service without deleting data. Avoid deleting the volume. Changing the .env password alone cannot change the database user's password once initialized.

To start on another port, add APP_PORT=8081 to .env, run `docker compose up -d` and visit http://localhost:8081. The two launch modes both default to port 8080 and cannot both use it simultaneously.

### Existing MySQL 8.4 server

Create a dedicated UTF-8 database with a database administrator. Replace the sample password with your own generated secret. Keep the setup account limited to this database.

```sql
CREATE DATABASE sketchsync CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'sketchsync'@'localhost' IDENTIFIED BY 'replace-with-random-secret';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
ON sketchsync.* TO 'sketchsync'@'localhost';
```

Run the following in Windows PowerShell from the extracted folder. Supply the same password at the masked prompt. The tables are created automatically. For remote databases configure verified TLS and a host-scoped user.

```powershell
$env:DB_URL = 'jdbc:mysql://localhost:3306/sketchsync?characterEncoding=UTF-8&connectionTimeZone=UTC'
$env:DB_USER = 'sketchsync'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('',(Read-Host 'Database password' -AsSecureString)).Password
java -jar sketchsync.jar
```

Run the JAR directly when using these variables. START-LOCAL.cmd intentionally selects H2. Inspect the schema in backend/src/main/resources/schema.sql. To verify data, query `SELECT id,title,revision,updated_at FROM boards;` and `SELECT COUNT(*) FROM messages;`. Drawing objects are JSON inside the boards table. The remaining tables store accounts, permissions, hashed invite tokens, checkpoints, messages and idempotency receipts.

## Networking and voice

Defaults bind to the local computer. To use separate devices, serve the app at a shared origin on infrastructure you control. Use HTTPS with a trusted certificate and forward WebSocket upgrades on /live/. Keep the database private. A localhost URL will point each recipient at their own computer.

For a host-based reverse proxy, keep the app bound to loopback. Forward the original Host, replace client-supplied forwarded headers, and set FORWARD_HEADERS=framework and SECURE_COOKIE=true. A minimal Caddy example for a domain you own is shown below. Replace the domain and point DNS at that server first.

```
board.example.org {
  reverse_proxy 127.0.0.1:8080
}
```

For a trusted LAN demonstration only, HOST_BIND=0.0.0.0 in the Compose .env publishes port 8080 on all interfaces. With a direct Java run, the equivalent variable is BIND_ADDRESS. Limit access with your firewall. Plain HTTP on a LAN is unsuitable for real credentials, and browsers usually block remote microphone access there. Use the shared HTTPS address for remote sign-in, links and audio.

Click the microphone and choose Join call. Grant microphone permission when prompted. WebRTC carries audio between peers. The authenticated WebSocket routes offers, answers and ICE candidates. Use headphones for a two-device check. For calls across restrictive networks, configure these optional environment variables before starting the server. Only use services under your control or with permission.

- STUN_URL is a stun: URL.
- TURN_URL is a turn: or turns: URL for a TURN service that supports shared-secret temporary credentials.
- TURN_SECRET is the matching server-side shared secret. Do not place it in frontend code. The app issues temporary credentials to authenticated users.

The package includes no hosted relay, domain or public database. Without configured ICE servers, calls depend on direct connectivity. Audio uses a small-group peer mesh. Leave and rejoin if a connectivity change ends the call.

## Operational limits

Intended for a single Spring Boot instance and small groups. Accounts use username/password with BCrypt and session cookies. Restarting the server ends sessions but keeps stored content. The application has open registration and no email verification, password recovery, moderation, or built-in login rate limiting. Before a public launch, configure access controls, rate limits, backups, TLS, monitoring and retention for messages and receipt rows.

The server serializes operations on each board. Concurrent edits of one object use the latest accepted change. A stale whole-board replacement is rejected. During reconnect, editing pauses and unacknowledged operations can replay while the page remains open. Refreshing before acknowledgment may lose unsent changes. There is no offline merge or multi-server event broker. Drawings are capped at 4.5 MB and 10,000 objects. Large boards rewrite the drawing document on each edit. Split large documents and export JSON backups.
