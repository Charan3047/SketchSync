# Verification

## Drawn signup and collaboration checks

Use an isolated database for these checks. For the split deployment test, serve the frontend and API on separate sites, set the exact frontend origin and enable secure cookies with `SameSite=None`.

1. Open three separate Chrome profiles with third-party cookies restricted. Check the session cookie for the `Partitioned` flag. Register a different account in each profile. Clear the third profile's session cookie after opening the form and before submitting. The expired request should recover once and open the workspace.
2. Confirm chat starts closed and pen settings contain seven preset colours. Check the wordmark and board icon in light and dark mode.
3. Share one board with the other two users as editors. Join one at a time. With two people, check that remote pointers appear without labels. With three, verify cursor names and chat senders. After one leaves, the labels should disappear. Reload with chat open and confirm it starts closed.

The executable was built with Java 21, Maven and the Vite production build. The React model tests passed. Server integration tests ran on MySQL Community Server 8.4 and file-backed H2 in MySQL mode.

Verified with independent HTTP sessions and WebSocket clients:
- Signup and login, access denial before sharing, one-use invite redemption and prevention of reuse.
- Viewer drawing rejection, chat sender attribution, editor access, role changes, immediate removal and logout disconnection.
- Event delivery, duplicate operation suppression, stale full-board replacement rejection, checkpoint save and retrieval.
- Template round-trip through the actual frontend transport, simulated pressure stroke, disconnect while drawing, queued title and chat delivery, owner deletion.
- Server restart followed by login and recovery of both saved drawings and chat.

Canvas update checks
- A new board is empty. Removing the original 16 template objects preserves user strokes, edited notes and chat.
- Simulated width-slider and pointer events produce a 12 px pen, 2 px highlighter and 10 px line. The canvas and SVG rendering checks cover widths from 1 to 128 px.
- On both databases the client keeps a socket open through two 10-second presence intervals, removes the sample and reloads the saved stroke widths, opacity and chat after reconnecting.

## Windows verification on 17 December 2026

The local JAR matched the CanvasFix hash. It ran on Java 25 with a disposable file-backed H2 database and a separate loopback port. All eight frontend tests, the WebSocket transport suite and the two-session integration suite passed. After a server restart, signing in recovered the board title, both drawings and chat.

Headless Chrome exercised the bundled interface using two isolated browser profiles.

- A new account and an explicitly created board both opened blank. **New from template** created a separate board with 16 sample objects.
- Selecting a 12 px pen stroke with V, dragging its width slider and clicking Undo once restored 12 px. **Remove template** removed all 16 sample objects and kept both user strokes and chat. Undo and Redo restored and removed the sample. After reload, the pen was 12 px at 75% opacity and the highlighter was 2 px at 40%.
- An editor in the second profile drew a stroke and sent a message. The owner could select that stroke and read the message before reloading. Both persisted after reload.
- The browser downloaded PNG, JPG, SVG, PDF and JSON. The checks covered the raster and PDF file signatures, the pen width in SVG, and the drawing objects and empty chat list in JSON.

Docker Desktop’s Linux engine was unavailable during this run. The Windows MySQL launcher, physical pen pressure and audio playback between devices remain pending.

## Repeat the automated tests

Use a throwaway database. These tests create accounts and boards. Start the app at http://127.0.0.1:8080. Use Python 3.11+ and Node 22 or 24.

1. In frontend, run npm ci and npm test.
2. In tests, run npm ci and node client.mjs.
3. Install the Python test dependency with python -m pip install -r requirements.txt.
4. In PowerShell, set $env:TEST_RUN = [guid]::NewGuid().ToString('N').Substring(0,8). On Linux/macOS use export TEST_RUN=$(openssl rand -hex 4).
5. Run python integration.py. Restart the server on the same database. In the same test terminal run python integration.py restart.
6. For another host or port set SKETCHSYNC_URL to the full base URL without a trailing slash.

Manual checks: use two separate browser profiles. Draw a pressure stroke, change roles during a session, export each format, restore a version and check the result after a reload. For voice use two devices, HTTPS, headphones and a configured relay when required.
