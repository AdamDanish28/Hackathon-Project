# CampusPulse — Campus Events Hub (FOP Project, Track 2)

CampusPulse is a first-year **Fundamentals of Programming** project (Universiti Malaya,
Track 2 — Campus Life & Student Services): club admins paste messy group-chat
announcements, an AI turns them into clean event cards, and students browse, search,
register for and ask questions about events.

Java 25 backend · plain arrays + text-file storage · ILMU AI (GLM) ·
HTML5/CSS3/vanilla-JS frontend served by a built-in Java web server (Phase 6A).

## Compile and run the web app (the normal way — one command)

```powershell
# from the project root (Windows PowerShell)
powershell -ExecutionPolicy Bypass -File .\run-web.ps1          # default port 8080
powershell -ExecutionPolicy Bypass -File .\run-web.ps1 8090     # custom port
```

or from CMD: `run-web.bat` (optionally `run-web.bat 8090`).

The script compiles everything if needed, starts the Java web server,
loads the existing data and serves the frontend at:

**http://localhost:8080**

Open that URL in any browser. Stop the server with Ctrl+C in the terminal.

Demo logins (fictional): S001/student123, S002/student456, S003/student789,
C001/club123, C002/rovers123, A001/admin123.

The "Connection Test" page in the app's sidebar runs eight live
frontend↔backend checks (health, login, failed login, profile, role,
logout, post-logout rejection, server-unavailable handling).

## Manual compile (what run-web.ps1 does for you)

```powershell
javac -d out src\campuspulse\Main.java src\campuspulse\CampusPulseApp.java src\campuspulse\Phase3Test.java src\campuspulse\Phase4Test.java src\campuspulse\Phase5_5Test.java src\campuspulse\SeedData.java src\campuspulse\ai\*.java src\campuspulse\exception\*.java src\campuspulse\manager\*.java src\campuspulse\model\*.java src\campuspulse\storage\*.java src\campuspulse\server\*.java

java -cp out campuspulse.server.WebMain        # start the web server
# create demo data once (never overwrites existing files)
java -cp out campuspulse.SeedData
```

The old console driver still works for backend testing without a browser:
`java -cp out campuspulse.CampusPulseApp`

## Configuration (AI) — how to set up the API key

Two options; environment variables win over the file:

**Option A — config.txt (per-project file):**
1. Copy `config.example.txt` to `config.txt` in the project root.
2. Open `config.txt` and replace `PUT_YOUR_ILMU_API_KEY_HERE` with your real ILMU
   API key (it starts with `sk-`).
3. Adjust `model=` / `baseUrl=` only if needed (defaults: `ilmu-glm-5.3`,
   `https://api.ilmu.ai/v1`).

**Option B — Windows environment variables (no file needed):**
```powershell
setx ILMU_API_KEY "sk-your-key-here"     # set once; new terminals see it
setx ILMU_MODEL "ilmu-glm-5.3"
```

**Security rules — important:**
- `config.txt` is **git-ignored** and must NEVER be committed, pushed or included
  in the submission zip. Only `config.example.txt` (placeholders) is shared.
- The key is never hardcoded in any `.java` file, never printed in terminal
  output, logs or test reports, and never appears in Git history.
- No key configured? The app still runs fully — every AI feature falls back to
  offline keyword mode (verified by tests).
- Submission zip (Phase 9): include source + `data/*.txt` + README +
  `config.example.txt` — **exclude `config.txt` and the `out/` folder**. If Git is
  used to package, `git archive` respects `.gitignore`-excluded files being absent;
  when zipping manually, double-check the zip contents before submitting.

## Run the tests

```powershell
java -cp out campuspulse.Main                 # Phase 2 model smoke test
java -cp out campuspulse.Phase3Test           # manager rules (47 checks)
java -cp out campuspulse.Phase4Test           # file I/O (38 checks)
java -cp out campuspulse.Phase5_5Test         # reminder/same-day/feed/stability (25)
java -cp out campuspulse.ai.Phase5CTest       # AI features, simulated (42)
java -cp out campuspulse.ai.Phase5DTest       # AI failures/fallbacks, simulated (51)
java -cp out campuspulse.server.Phase6ATest   # web foundation integration (37)
java -cp out campuspulse.server.Phase6BTest   # student web API, AI simulated (53)
java -cp out campuspulse.server.Phase6CTest   # club admin web API, AI simulated (51)
java -cp out campuspulse.server.Phase6DTest   # system admin web API + lifecycle (32)
java -cp out campuspulse.ai.Phase5CTest --live  # live AI (uses credits - run rarely)
```

All offline suites total 376 checks and run with zero API credits.

## Project layout

- `src/campuspulse/` — model (inheritance), manager (business rules, plain arrays),
  storage (text files), ai (ILMU client + fallbacks), exception (13 custom classes),
  server (Java web server + JSON API + sessions, Phase 6A)
- `frontend/` — HTML5/CSS3/vanilla-JS app: app shell, design tokens, reusable
  components, central API client, hash router, login, connection test
- `data/` — users.txt, events.txt, registrations.txt (`|`-separated, reloaded on start)
- `API_CONTRACT.md` — web API endpoints (implemented + proposed)
- `FRONTEND_INTEGRATION.md` — the Phase 6 screen ↔ backend contract
- `ARCHITECTURE.md`, `CLASS_DESIGN.md`, `BUSINESS_RULES.md`, `REQUIREMENTS.md`,
  `TASKS.md`, `TEST_PLAN.md` — the planning set
- `PHASE_5_5_REPORT.md` — stabilization report (bugs fixed, GO/NO-GO for Phase 6)
- `PHASE_6A_REPORT.md` — web foundation report (GO/NO-GO for Phase 6B)
- `PHASE_6B_REPORT.md` — student web interface report (GO/NO-GO for Phase 6C)
- `PHASE_6C_REPORT.md` — club admin web interface report (GO/NO-GO for Phase 6D)
- `PHASE_6D_REPORT.md` — system admin web interface report (GO/NO-GO for Phase 7)

## Status

Phases 0–5 complete: the whole backend (no-AI core + AI features + offline fallbacks)
works and is tested. Phase 6A complete: web foundation. Phase 6B complete: the full
student web interface. Phase 6C complete: the Club Admin interface. Phase 6D complete:
the System Admin interface (dashboard, pending-events approval, all events, user
management, club overview, statistics) — **all three roles now have functional web
interfaces**, 376 offline checks passing. Phase 7 (visual theme, video, submission
package) remains.
