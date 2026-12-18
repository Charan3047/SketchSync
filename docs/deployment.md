# Deploy Drawn with Vercel

Use Vercel for the React client and a persistent Java or Docker service for Spring Boot. Browsers connect directly to that service for both HTTP and WebSocket traffic. Keep the MySQL database on a private network accessible to the service.

| Service | Example address | Configuration |
| --- | --- | --- |
| Vercel | `https://board.example.com` | Root Directory `frontend` |
| Spring Boot | `https://api.example.com` | Docker build context `backend` |
| MySQL 8.4 | `mysql.internal:3306` | Dedicated database and user |

Replace the example hosts with your own. Two HTTPS subdomains under the same registered domain let the browser send the existing session cookie with the default `SameSite=Lax` policy.

## 1. Provision the backend

Create a persistent MySQL database and a user with the [required privileges](usage.md#existing-mysql-84-server). The service initializes the tables from [schema.sql](../backend/src/main/resources/schema.sql). A new database starts empty. Local boards can be transferred individually with JSON export and import.

On a host that supports long-running Docker services, select the **backend** directory as the build context and its [Dockerfile](../backend/Dockerfile). This image builds the Java service alone. To build the same image locally, run `docker build -t sketchsync-api ./backend` from the repository root.

Set these variables **in the backend host's settings**.

| Variable | Value |
| --- | --- |
| `DB_URL` | A JDBC URL such as `jdbc:mysql://mysql.internal:3306/sketchsync?sslMode=VERIFY_IDENTITY&connectionTimeZone=UTC`. Use your provider's hostname, trusted CA and TLS settings. |
| `DB_USER`, `DB_PASSWORD` | Credentials for the application database user |
| `FRONTEND_ORIGIN` | One exact browser origin such as `https://board.example.com`, without a path or wildcard |
| `SECURE_COOKIE` | `true` for HTTPS |
| `COOKIE_SAME_SITE` | `lax` for the two subdomains above |
| `PORT` | The HTTP port provided by the host, default `8080` |
| `FORWARD_HEADERS` | `framework` when a trusted proxy sets and sanitizes the forwarded headers |
| `STUN_URL`, `TURN_URL`, `TURN_SECRET` | Optional [voice relay configuration](usage.md#networking-and-voice) |

The Dockerfile binds to all container interfaces. When launching the JAR directly on a managed host, set `BIND_ADDRESS=0.0.0.0` if the host requires it. Use one instance because live sockets and login sessions are held in memory. Enable WebSocket upgrades on `/live/*`, forward `/api/*` and keep both routes uncached. Allow long-lived connections. Configure access controls, sign-in rate limits and database backups before opening registration to the public.

## 2. Import the frontend

1. Push the repository to GitHub. In Vercel, create a project from that repository.
2. Set **Root Directory** to **frontend**. The [project configuration](../frontend/vercel.json) selects Vite, installs dependencies with `npm ci`, runs `npm run build` and publishes `dist`.
3. In **Settings → Environment Variables**, set **`BACKEND_ORIGIN`** for **Production** to the public backend HTTPS origin, such as `https://api.example.com`. Omit `/api` and `/live`. The URL will be visible in the browser. Keep database credentials and TURN secrets on the backend.
4. Deploy, attach the frontend domain, and confirm the backend's `FRONTEND_ORIGIN` matches the address in the browser. Redeploy the frontend after changing its build variables. Restart Spring Boot after changing its settings.

Vite embeds the origin during the build. Existing projects can keep `VITE_BACKEND_ORIGIN`, which takes precedence if both variables have values. With both unset, the client uses its own origin for the local Vite proxy and desktop JAR. [Vercel project roots](https://vercel.com/docs/monorepos) · [Vite environment variables](https://vercel.com/docs/frameworks/frontend/vite#environment-variables)

### Using a vercel.app URL

If the frontend uses `https://your-project.vercel.app` and the backend is on an unrelated domain, set `FRONTEND_ORIGIN` to that exact frontend URL, `COOKIE_SAME_SITE=none` and `SECURE_COOKIE=true`. Drawn marks the secure cross-site session cookie as `Partitioned` so supported browsers can keep a separate session for the board site. Browsers that disallow this cookie can still prevent sign-in and live connections. Use sibling HTTPS subdomains for reliable sessions, or serve the bundled JAR from a single HTTPS origin. Preview URLs have distinct origins and need a matching test backend. [Browser cookie policies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies#controlling_third-party_cookies_with_samesite) · [Spring WebSocket origins](https://docs.spring.io/spring-framework/reference/web/websocket/server.html#websocket-server-allowed-origins)

## 3. Verify the deployment

1. Open the Vercel site. In browser developer tools, check that `GET /api/session` returns HTTP 200 from the API host. Sign in and open a board.
2. Check the WebSocket connection to `wss://api.example.com/live/…`. An HTTP 101 upgrade and the saved cloud indicator confirm the live connection.
3. Use a second browser profile to create a separate account. Invite that user as an editor, draw from both windows, send a chat message and reload. Check that the strokes and message reappear.
4. To verify voice, join the call on two devices with headphones. A TURN relay may be needed across different networks.

If the login form loads but requests fail, check both origin values and the browser's cookie warnings. If login succeeds but the board stays disconnected, check the WebSocket upgrade, the allowed origin and the instance count.
