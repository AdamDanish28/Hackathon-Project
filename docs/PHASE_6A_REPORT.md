# PHASE_6A_REPORT.md — Web Frontend Foundation & Java Backend Integration

Date: 3 Dec 2026 · Author: CampusPulse team (implementation session)

## 1. Executive summary

Phase 6A established the web application foundation: the frontend decision was
finalised (HTML5 + CSS3 + Vanilla JavaScript, no frameworks), a Java HTTP server
based on `com.sun.net.httpserver` now serves both the static frontend and a JSON
API, authentication and server-side sessions work end to end, and the browser
was verified live against the real backend. All 203 pre-existing offline
assertions still pass, and 37 new automated integration tests were added and
pass (240 total). Recommendation: **GO for Phase 6B**.

## 2. Architecture changes

- Old: console driver (`CampusPulseApp`) calling managers directly; frontend tool undecided.
- New: browser (HTML/CSS/JS) → HTTP/fetch → `campuspulse.server` (Java) →
  existing managers/models/FileManager/AIAssistant → JSON response → browser.
- All business logic remains in Java. JavaScript handles only presentation,
  interaction, client-side convenience validation and API communication.
- No Spring Boot, Node.js, React/Vue/Angular, database, or external JSON
  library — per the fixed project decisions.
- ARCHITECTURE.md updated (§1 big picture, §2 folder structure, §3 runtime
  flow, §5 AI guidance, §6 new web-server design decisions).

## 3. Files created

| File | Purpose |
|---|---|
| `src/campuspulse/server/CampusPulseServer.java` | HTTP server, static files, security |
| `src/campuspulse/server/ApiRouter.java` | JSON API endpoints, exception mapping |
| `src/campuspulse/server/SessionManager.java` | Sessions (plain array + counter) |
| `src/campuspulse/server/JsonUtil.java` | JSON writer + real flat-object parser |
| `src/campuspulse/server/WebMain.java` | Web app entry point (port arg) |
| `src/campuspulse/server/Phase6ATest.java` | 37 integration tests |
| `frontend/index.html` | App shell + noscript warning |
| `frontend/css/global.css` | Design tokens, base styles, accessibility |
| `frontend/css/layout.css` | Shell, sidebar/topbar/main, responsive |
| `frontend/css/components.css` | Buttons, forms, cards, badges, tables, modals, toasts, loading, empty states |
| `frontend/js/api.js` | Central fetch client (timeouts, errors, CSRF header) |
| `frontend/js/router.js` | Hash-based page router |
| `frontend/js/app.js` | Shell, login, role nav, connection test page |
| `frontend/assets/icons/favicon.svg` | Self-contained icon (no CDN) |
| `run-web.ps1`, `run-web.bat` | One-command build + run |
| `API_CONTRACT.md` | Implemented + proposed endpoints |

## 4. Files modified

- `ARCHITECTURE.md` — web architecture (see §2 of this report)
- `README.md` — one-command run instructions, test list (240 checks), layout
- `TASKS.md` — Phase 6A recorded complete; Q1 resolved; Phase 6B re-scoped
- `TEST_PLAN.md` — §10a Phase 6A results; T-X audit re-run results
- `FRONTEND_INTEGRATION.md` — Phase 6 addendum (transport layer change)
- `export-project.ps1` — includes new files; new safe test placeholder

## 5. Java server implementation

- `com.sun.net.httpserver.HttpServer`, bound to `127.0.0.1`, default port 8080
  (configurable as `WebMain` argument; run scripts accept a port parameter).
- Data loaded ONCE at startup via `FileManager.loadAll(...)` into one shared
  application state (managers). Never re-loaded per request.
- **Concurrency**: all requests run on a single-thread executor. The backend's
  plain arrays + counters are not thread-safe, so requests are queued and
  processed one at a time — arrays and .txt files can never be corrupted by
  concurrent requests. Accepted, documented simplification for this phase.
- Clean shutdown: `stop()` on JVM shutdown hook; port-conflict and data-load
  errors are reported clearly with no stack traces.
- Static files: served from `frontend/` only. Path resolution is checked
  against the frontend root (traversal blocked: `..`, `%2e%2e`, encoded
  variants), and only whitelisted extensions are served (html/css/js/images/
  fonts/txt). `config.txt`, `data/`, `src/`, `.git/` are unreachable —
  verified by automated raw-socket tests and by browser.

## 6. API endpoints implemented

- `GET /api/health` — safe liveness + record counts
- `POST /api/auth/login` — existing `UserManager.login()` (no duplicated auth)
- `POST /api/auth/logout` — invalidates the session
- `GET /api/auth/me` — session check + safe profile (id, name, role,
  roleDescription, menuItems; never the password)

All responses use one envelope (`success`/`message`/`data` or
`success`/`errorCode`/`message`). Custom exceptions map to status codes:
InvalidLogin→401, UnauthorizedAction→403, InvalidFileFormat/malformed JSON→400,
InvalidEventData/StorageFull/other business→409, unknown route→404, wrong
method→405, unexpected→500 (no details leaked). Future endpoints for all
remaining features are documented in API_CONTRACT.md as PROPOSED.

## 7. Session and security implementation

- Session tokens: 128 bits from `SecureRandom`, hex-encoded. Storage: plain
  `String[]`/`User[]`/`long[]` arrays + counter (FOP rule; no HashMap).
- Cookie `CPSESSION`: **HttpOnly** (JS cannot read it), **SameSite=Strict**,
  Path=/, 60-minute expiry (sliding). Logout clears the cookie.
- CSRF: state-changing endpoints (login/logout, future mutations) require the
  `X-Requested-With: XMLHttpRequest` header, which cross-site forms cannot
  send. Verified by automated test T-6A-22.
- Passwords never leave the server; responses contain no password (tested).
- The ILMU API key is only read server-side by `AIAssistant`; the server never
  reads, logs, or returns it; `config.txt` is not servable (tested + browser-
  verified). No live AI requests were made during this phase.
- Sessions do not survive a restart (documented limitation, acceptable).

## 8. Frontend architecture

- Plain HTML/CSS/JS, no build step, no CDNs — all assets local.
- `api.js`: the single fetch layer (GET/POST/PUT/DELETE, JSON bodies, 15 s
  timeout via AbortController, friendly network-error messages, envelope
  validation). No other file calls fetch.
- `router.js`: hash-based routing with per-page cleanup.
- `app.js`: application shell (sidebar + topbar + main), role-based navigation
  (from the backend's role — hiding items is convenience only; Java enforces
  real authorization), temporary login page, and the live connection-test page.
- XSS defence: all user content is rendered with `textContent`, never
  `innerHTML`. Server-side JSON escaping doubles the protection.
- Responsive: sidebar collapses under 900px with a menu toggle and backdrop.

## 9. Design system overview

Tokens in `css/global.css`: primary/secondary/accent colours, background,
surface, text and border colours, success/warning/error, typography (system
font stack), spacing scale, radii, shadows, sidebar width, topbar height,
transition durations — all CSS custom properties. Components in
`components.css`: primary/secondary/destructive buttons, inputs, dropdowns,
search bars, cards, event cards, status badges, nav items, modals, toasts,
loading spinners, tables, empty states, alerts. Accessibility: skip link,
focus-visible outlines, aria labels, keyboard-navigable controls.

## 10. Existing regression test results (3 Dec 2026, clean recompile)

| Suite | Result |
|---|---|
| Phase 2 smoke (`Main`) | PASS |
| Phase 3 (`Phase3Test`) | 47/47 PASS |
| Phase 4 (`Phase4Test`) | 38/38 PASS |
| Phase 5.5 (`Phase5_5Test`) | 25/25 PASS |
| Phase 5C (`Phase5CTest`) | 42/42 PASS |
| Phase 5D (`Phase5DTest`) | 51/51 PASS |
| **Total** | **203/203 PASS** |

## 11. New integration test results

`Phase6ATest` (isolated temp data, no real user data touched, no AI calls):
**37/37 PASS** — server startup, static serving (html/css), 404/405 handling,
directory traversal (raw socket + encoded), config.txt/data/exe blocking,
secret-leak checks, JSON escaping/round-trip/malformed rejection, health,
login (valid/invalid/missing fields/malformed body/CSRF-missing), HttpOnly
cookie, session restore, role from backend, invalid token, no cookie,
**expiration** (via test hook), concurrent sessions, logout, post-logout
rejection, sequential request stability.

## 12. Browser testing results (manual, 3 Dec 2026)

- Page, CSS, JS all load from the Java server; no console errors except the
  two expected 401s (session-restore probe while logged out, and the
  deliberate failed-login / post-logout checks on the connection-test page).
- Login as S001: welcome toast, correct Student navigation, placeholder pages.
- Connection Test page: **all 8 live checks PASS** (health, successful login,
  failed login 401, profile, role recognition, logout, post-logout rejection,
  unreachable-server handling).
- `http://localhost:8080/config.txt` → 404 JSON (browser-verified).
- Responsive layout verified (sidebar collapse, menu toggle).
- Keyboard: skip link, focus outlines, tab-through login form verified.
- Not performed: multi-browser matrix, screen-reader pass (Phase 8).

## 13. Instructions to run

```powershell
# from the project root
powershell -ExecutionPolicy Bypass -File .\run-web.ps1        # or run-web.bat
# open http://localhost:8080  (custom port: run-web.ps1 8090)
# login: S001/student123, C001/club123, or A001/admin123
# run "Connection Test" from the sidebar for the live checks
```

Tests: `java -cp out campuspulse.server.Phase6ATest` (plus all the phase
suites in README.md). Safe ZIP export: `powershell -ExecutionPolicy Bypass
-File .\export-project.ps1` (verified: 82 files, no config.txt/.git/out,
new files included).

## 14. Remaining limitations

1. Single request thread: a slow request queues others (fine now; AI
   endpoints in 6B need a separate AI executor — see ARCHITECTURE.md §5).
2. Sessions lost on server restart (documented, accepted).
3. Only 4 API endpoints implemented (by design; the rest are Phase 6B).
4. Placeholder screens for all features; login screen is temporary.
5. No HTTPS/CSRF tokens — acceptable for a localhost course project;
   X-Requested-With header provides the CSRF defence for this context.
6. Browser testing limited to one Chromium-based browser; no automated
   browser suite yet.
7. AI features are not yet wired to endpoints (no live AI calls made or
   needed in this phase; key untouched — hash verified before/after).

## 15. FOP compliance assessment

- Plain arrays + counters for all stores, including sessions ✔
- No Collections storing application objects (grep re-run incl. server pkg) ✔
- Inheritance/polymorphism untouched and still used (roles, event types) ✔
- Custom exceptions preserved; the server maps them to HTTP/JSON instead of
  stack traces ✔
- Text-file storage unchanged; data files never exposed via HTTP ✔
- API key never hardcoded, never served, never printed ✔
- HttpClient remains the only outbound internet path (AIAssistant) ✔
- First-year style: no lambdas/streams/reflection in new Java code;
  the frontend uses plain JS functions and for-loops ✔

## 16. GO / NO-GO recommendation for Phase 6B

**GO.** The foundation is complete and verified: the app compiles, all 240
offline checks pass, the server starts with one command, the browser
communicates with the real Java backend, authentication/sessions work, and
private files are provably unreachable. Phase 6B can build the feature
screens against API_CONTRACT.md.
