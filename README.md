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

## Configuration (AI)

Copy `config.example.txt` to `config.txt` and fill in your ILMU API key, **or** set
the Windows environment variables `ILMU_API_KEY` and `ILMU_MODEL` (env vars win over
the file). Never commit or submit `config.txt`; it is git-ignored. The app runs fine
without any key — AI features fall back to keyword mode automatically.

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
