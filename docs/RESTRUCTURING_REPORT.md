# Repository Restructuring Report

Date: 4 Dec 2026. This was a **repository restructuring only** — no business
logic, UI, or features were changed. All verification below was actually
performed on this machine after the changes.

## 1. Original directory structure (before)

```
CampusPulse2/
├── .vscode/          settings.json
├── data/             users.txt, events.txt, registrations.txt, sample-data.txt
├── docs/             phase reports (PHASE_5_5 … PHASE_6D), roadmap, gap analysis
├── frontend/         index.html, css/, js/, assets/ (unchanged)
├── out/              compiled classes (generated)
├── src/              Java sources (campuspulse.* packages)
├── .gitignore
├── AGENTS.md
├── API_CONTRACT.md, ARCHITECTURE.md, BUSINESS_RULES.md, CLASS_DESIGN.md,
│   FRONTEND_INTEGRATION.md, REQUIREMENTS.md, TASKS.md, TEST_PLAN.md
├── config.txt, config.example.txt
├── export-project.ps1, run-tunnel.ps1, run-web.bat, run-web.ps1, seed-data.bat
└── README.md
```

## 2. Final directory structure (after)

```
CampusPulse2/
├── .vscode/            settings.json (now points Java source path at backend/src)
├── backend/
│   └── src/campuspulse/  all Java sources, unchanged package structure
├── frontend/           unchanged (index.html, css/, js/, assets/fonts, assets/icons)
├── data/               unchanged (all application records preserved)
├── config/
│   ├── config.example.txt   (placeholders, tracked)
│   └── config.txt           (real key, git-ignored, moved untracked)
├── docs/               all .md documentation (moved from root) + phase reports
│   └── DEPLOYMENT.md, RESTRUCTURING_REPORT.md (new)
├── scripts/
│   ├── run-web.ps1     (updated: script-relative paths, backend/src)
│   ├── run-web.bat     (updated: %~dp0-relative root, backend/src)
│   ├── run-tunnel.ps1  (updated: script-relative root, new help text)
│   ├── seed-data.bat   (updated: %~dp0-relative root)
│   └── export-project.ps1 (updated: new layout include/exclude lists)
├── out/                compiled classes (regenerated, git-ignored)
├── .gitignore          (updated: config/config.txt added)
├── AGENTS.md           (updated: new file locations)
└── README.md           (updated: new layout, commands)
```

## 3. Summary of changes

- Java sources moved `src/` → `backend/src/`. Package declarations and class
  names are unchanged, so **no imports or classpath package names changed**;
  only the source path in compile commands / scripts / settings changed.
- All root-level `.md` documentation moved into `docs/` (they joined the
  phase reports already living there).
- `config.txt` + `config.example.txt` moved into `config/`. `AIAssistant`
  now looks in `config/config.txt` first and falls back to `config.txt` in
  the working directory (so old layouts keep working).
- All five scripts moved into `scripts/` and rewritten to be
  **working-directory independent** (PowerShell: `$PSScriptRoot`; batch:
  `%~dp0` + one `..`).
- `export-project.ps1` include/exclude lists updated for the new layout
  (docs/, scripts/, config/, backend/src), and it now also forbids
  `config/config.txt` anywhere in the archive.
- `.gitignore` updated (`config/config.txt`, `.tools/` note).
- `.vscode/settings.json` gained `"java.project.sourcePaths": ["backend/src"]`.
- README.md, AGENTS.md updated to the new paths and layout.

## 4. Files moved (all via `git mv` unless noted)

| From | To |
|---|---|
| `src/**` (all Java sources + .gitkeep) | `backend/src/**` |
| `API_CONTRACT.md` | `docs/API_CONTRACT.md` |
| `ARCHITECTURE.md` | `docs/ARCHITECTURE.md` |
| `BUSINESS_RULES.md` | `docs/BUSINESS_RULES.md` |
| `CLASS_DESIGN.md` | `docs/CLASS_DESIGN.md` |
| `FRONTEND_INTEGRATION.md` | `docs/FRONTEND_INTEGRATION.md` |
| `REQUIREMENTS.md` | `docs/REQUIREMENTS.md` |
| `TASKS.md` | `docs/TASKS.md` |
| `TEST_PLAN.md` | `docs/TEST_PLAN.md` |
| `config.example.txt` | `config/config.example.txt` |
| `config.txt` (untracked) | `config/config.txt` (plain move) |
| `run-web.ps1` | `scripts/run-web.ps1` |
| `run-web.bat` | `scripts/run-web.bat` |
| `run-tunnel.ps1` (untracked) | `scripts/run-tunnel.ps1` (plain move) |
| `seed-data.bat` | `scripts/seed-data.bat` |
| `export-project.ps1` | `scripts/export-project.ps1` |

## 5. Files renamed

None. No Java class was renamed; no package was renamed.

## 6. Files modified

- `backend/src/campuspulse/ai/AIAssistant.java` — config lookup now
  `config/config.txt` (with `config.txt` fallback) + new small
  `findConfigFile()` helper; user-facing messages mention the new path.
- `backend/src/campuspulse/ai/Phase5BTest.java`,
  `Phase5DTest.java` — message strings only.
- `scripts/run-web.ps1`, `scripts/run-web.bat`, `scripts/seed-data.bat`,
  `scripts/run-tunnel.ps1`, `scripts/export-project.ps1` — see above.
- `.gitignore`, `.vscode/settings.json`, `AGENTS.md`, `README.md`.
- New files: `docs/DEPLOYMENT.md`, `docs/RESTRUCTURING_REPORT.md`.

## 7. Files removed

**None were deleted as part of this restructuring.** Git status already
showed pre-existing deletions made before this task (assignment PDFs,
`design-references/**/code.html`, a stray `null` file) — those were left
exactly as the user left them. The `out/` folder was regenerated (deleted
and recompiled) during verification only.

## 8. Updated commands

| Action | Command |
|---|---|
| Run web app | `powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1` (or `scripts\run-web.bat`), optional port arg |
| Manual compile | `javac -d out backend\src\campuspulse\...` (full list in README/DEPLOYMENT) |
| Start server only | `java -cp out campuspulse.server.WebMain [port]` |
| Seed data | `scripts\seed-data.bat` or `java -cp out campuspulse.SeedData` |
| Tests | unchanged (`java -cp out campuspulse...`) |

## 9. Tunnel commands

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1 -Port 8090
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1 -Provider ngrok
```

## 10. Export commands

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-project.ps1
powershell -ExecutionPolicy Bypass -File scripts\export-project.ps1 -Destination "C:\somewhere"
```

## 11. Test results (all performed after restructuring)

Baseline (before restructuring): full compile OK; Phase 3/4/5.5/6A/6B/6C/6D/7/8
suites all passed.

After restructuring:

| Test | Result |
|---|---|
| Full `javac` compile from `backend/src` | OK |
| Phase 3 (47 checks) | PASS |
| Phase 4 file I/O (38) | PASS |
| Phase 5.5 stabilization (25) | PASS |
| Phase 6A web foundation (37) | PASS |
| Phase 6B student API (53) | PASS |
| Phase 6C club admin API (51) | PASS |
| Phase 6D system admin API (32) | PASS |
| Phase 7 login (24) | PASS |
| Phase 8 student web (26) | PASS |
| Server start + `/api/health` | PASS (6 users, 9 events, 6 registrations loaded) |
| Login (S001), events feed, calendar via HTTP | PASS |
| Register for paid event (with payment ref) + cancel | PASS (data restored afterwards) |
| Static assets (css, fonts, favicon, all js) | PASS (200) |
| Path traversal (`/../config/config.txt`, `..%5C`) | BLOCKED (expected) |
| AI `/api/ai/ask` with `config/config.txt` key | PASS (real reply, `fromFallback: false`) |
| Browser: login page, sign-in, event feed, calendar | PASS (visual layout intact) |
| `scripts\run-web.ps1` from a foreign working directory | PASS (compiles + serves) |
| `scripts\seed-data.bat` logic on isolated copy | PASS (3 files created; real data untouched) |
| `scripts\export-project.ps1` | PASS (118-file zip; no config.txt/out/.git/.vscode; secret scan clean) |
| `scripts\run-tunnel.ps1` pre-check + cloudflared start | PASS (app detected, tunnel started, stopped immediately — no public tunnel left open) |

Unverified: full student/club/admin UI walkthrough beyond the pages exercised
above; `run-web.bat` end-to-end (its compile/start logic is identical to the
verified `.ps1` path; only the wrapper syntax differs).

## 12. Remaining issues / notes

- `data/events.txt` / `data/registrations.txt` show small diffs vs HEAD —
  these were **pre-existing uncommitted changes** (deletions of E001/R001)
  made before this task and were deliberately preserved.
- `design-references/` is absent from the working tree (deleted before this
  task). Nothing in `backend/` or `frontend/` references it; all runtime
  fonts/icons the app needs live in `frontend/assets/`, so restoring or
  permanently removing the folder cannot affect the application.
- `docs/FRONTEND_BACKEND_GAP_ANALYSIS.md` and
  `docs/REVISED_FRONTEND_ROADMAP.md` are empty placeholders (pre-existing).
- Legacy fallback: `AIAssistant` still accepts a `config.txt` in the working
  directory for compatibility.

## 13. Academic requirements

All preserved and re-verified: backend logic 100% Java; plain arrays +
int counters for all stores (untouched); inheritance and polymorphism
untouched; 13 custom exceptions untouched; text-file I/O in `data/`
untouched (records preserved); ILMU AI integration works (live call
verified) with the fallback path still tested; the web GUI is unchanged and
frontend↔backend communication works through the Java server only. No
database, no new dependencies, no frameworks, no collections, no renamed
classes.

## 14. Design-references independence

Confirmed: the application neither compiles against nor serves anything
from `design-references/`. The web server's static root is `frontend/`
only; every font/icon used at runtime is inside `frontend/assets/`.
