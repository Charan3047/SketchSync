# Drawn

Drawn is a collaborative whiteboard for sketching ideas, planning projects and talking through a design. Start on a private, blank canvas and invite others whenever you need a second pair of eyes.

[Quick start](#quick-start) · [User guide](docs/usage.md) · [Deployment](docs/deployment.md) · [Testing](TESTING.md)

![The optional Launch brainstorm board with four sticky notes, a live cursor and the chat sidebar](docs/assets/workspace.png)

## What you can do

- **Draw together.** See strokes and cursors in real time. Names appear when three or more people are online. Use a mouse, touch screen or stylus with optional pressure sensitivity.
- **Build a board.** Combine sketches, highlights, shapes, images and sticky notes. Press **F** for focus mode or switch between light and dark themes.
- **Invite collaborators.** Add a username or create a single-use link. Give each person editor or viewer access, chat on the board and join a WebRTC voice call.
- **Save and share work.** Restore a checkpoint or export a board as PNG, JPG, SVG, PDF or editable JSON. Importing JSON creates a new private board.

## Quick start

From a fresh clone, open a terminal in the repository root, beside `compose.yaml`. Install **Node.js 22 or 24**, **JDK 21**, **Maven 3.9+** and **Docker Desktop** with Linux containers. The first build creates `sketchsync.jar` from source.

### Windows PowerShell

```powershell
.\scripts\rebuild.cmd
.\scripts\START-MYSQL.cmd
```

### macOS and Linux

```sh
sh scripts/rebuild.sh
sh scripts/start-mysql.sh
```

Open [localhost:8080](http://localhost:8080) and create an account. Choose **Board menu → New from template** to try the example in the screenshot. Open a second browser profile, register another account and use **Share → Editor** to invite it.

The MySQL launcher creates a private `.env` file on first use. Keep it with the Docker volume. Run `docker compose stop` to stop the app and database. For later sessions, run the start script again. Stop the app before rebuilding its JAR.

**Want a local demo?** After the build, run `.\scripts\START-LOCAL.cmd` on Windows or `java -jar sketchsync.jar` on macOS and Linux. This uses a separate H2 database under `data/`. Both modes default to port 8080.

## How it works

| Component | Responsibility |
| --- | --- |
| React 19, Vite, Bootstrap and Canvas 2D | Drawing, selection, themes, pointer input and exports |
| Spring Boot 3.5 and Spring Security | Accounts, sessions, invitations, access control and checkpoints |
| WebSockets and WebRTC | Live board updates, presence, chat and peer-to-peer voice |
| MySQL 8.4 or H2 | Accounts, board documents, permissions, chat and saved versions |

The client draws immediately and queues changes until the server acknowledges them. Spring Boot orders operations per board and records request IDs so retries can safely reconnect. One running server holds live sessions and routes messages between participants.

## Repository layout

```text
frontend/       React application, Vite configuration and model tests
backend/        Spring Boot service, database schema and Dockerfile
scripts/        Windows and Unix build and launch scripts
tests/          Node.js and Python integration clients
docs/           User guide, deployment instructions and screenshots
.github/        GitHub Actions build and live editing checks
compose.yaml    Local app and MySQL services
```

## Development

Start the packaged app on port 8080. In another terminal, run the following from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Its development proxy forwards `/api` and `/live` to Spring Boot. Run `npm test` in `frontend/` for the model and drawing tests. Use a disposable database for [integration tests](TESTING.md).

## Deploying with Vercel

Import the repository into Vercel and select **`frontend`** as the Root Directory. Host **one Spring Boot instance** with HTTPS and WebSocket support, and connect it to a persistent MySQL database. The [deployment guide](docs/deployment.md) covers the backend Dockerfile, environment variables, session cookies and a two-browser verification.
