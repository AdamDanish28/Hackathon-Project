# CampusPulse — Campus Events Hub (FOP Project, Track 2)

CampusPulse is a first-year **Fundamentals of Programming** project (Universiti Malaya,
Track 2 — Campus Life & Student Services): club admins paste messy group-chat
announcements, an AI turns them into clean event cards, and students browse, search,
register for and ask questions about events.

Java 25 backend · plain arrays + text-file storage · ILMU AI (GLM) · frontend to be
chosen in Phase 6.

## Compile and run (no build tool needed)

```powershell
# from the project root (Windows PowerShell)
javac -d out src\campuspulse\Main.java src\campuspulse\CampusPulseApp.java src\campuspulse\Phase3Test.java src\campuspulse\Phase4Test.java src\campuspulse\Phase5_5Test.java src\campuspulse\SeedData.java src\campuspulse\ai\*.java src\campuspulse\exception\*.java src\campuspulse\manager\*.java src\campuspulse\model\*.java src\campuspulse\storage\*.java

# create demo data once (never overwrites existing files)
java -cp out campuspulse.SeedData

# run the console app (temporary driver until the GUI exists)
java -cp out campuspulse.CampusPulseApp
```

Demo logins (fictional): S001/student123, S002/student456, S003/student789,
C001/club123, C002/rovers123, A001/admin123.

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
java -cp out campuspulse.ai.Phase5CTest --live  # live AI (uses credits - run rarely)
```

All simulated suites total 203 checks and run offline with zero API credits.

## Project layout

- `src/campuspulse/` — model (inheritance), manager (business rules, plain arrays),
  storage (text files), ai (ILMU client + fallbacks), exception (13 custom classes)
- `data/` — users.txt, events.txt, registrations.txt (`|`-separated, reloaded on start)
- `FRONTEND_INTEGRATION.md` — the Phase 6 screen ↔ backend contract
- `ARCHITECTURE.md`, `CLASS_DESIGN.md`, `BUSINESS_RULES.md`, `REQUIREMENTS.md`,
  `TASKS.md`, `TEST_PLAN.md` — the planning set
- `PHASE_5_5_REPORT.md` — stabilization report (bugs fixed, GO/NO-GO for Phase 6)

## Status

Phases 0–5 complete: the whole backend (no-AI core + AI features + offline fallbacks)
works and is tested. The frontend (GUI) is the remaining phase.
