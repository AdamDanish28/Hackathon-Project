# TASKS.md — Development Phases and Checklists

Working dates: 26 Nov – 11 Dec 2026. Core must work by **4 Dec**; 5 Dec is the
Telegram-bonus checkpoint. Mark a box only when it is truly done and tested.

> Note: today is 1 Dec 2026, so the plan's original week-by-week schedule is compressed.
> Phases below are ordered by dependency, not by calendar. Priorities: finish Phases 1–4
> (the whole no-AI core) as fast as possible, then AI, then GUI polish.

## Phase 0 — Project planning (this document set) ✅
- [x] Read both PDFs
- [x] AGENTS.md, REQUIREMENTS.md, ARCHITECTURE.md, BUSINESS_RULES.md, CLASS_DESIGN.md, TASKS.md, TEST_PLAN.md
- [ ] **Decide the frontend tool** (JavaFX is the plan's default; brief allows any) — needed by Phase 6, earlier is better
- [ ] Get the ILMUconsole API key from every team member who will test AI features
- [ ] Ask the lecturer the ObservableList question (only if a Java frontend is chosen)
- [ ] Get the group number (for `G??_T2_CampusPulse.zip`)

## Phase 1 — Project setup
- [x] VS Code: install "Extension Pack for Java" (and JavaFX support if chosen) — **verified 1 Dec 2026**: installed and visible in the VS Code extensions folder (vscode-java-pack 0.31.2 + redhat.java 1.58.0)
- [x] Verify `java -version` shows Java 25 and `javac` compiles a Hello World — **verified 1 Dec 2026**: Temurin OpenJDK 25.0.4.1; `Main.java` compiled with `javac -d out` and ran with `java -cp out campuspulse.Main` (output: "CampusPulse Phase 1 setup OK")
- [x] Create folder skeleton: `src/campuspulse/…` packages, `data/`, `out/` (folders only; classes come in Phase 2) — created with `.gitkeep` placeholders so empty folders survive Git; `.vscode/settings.json` added for Java project recognition
- [x] Create `config.example.txt` (apiKey=, model=ilmucode/ilmu-glm-5.3-flash, baseUrl=) — real `config.txt` stays local; `.gitignore` created to keep `config.txt` and `out/` out of any repo/submission
- [ ] Test the ILMUconsole API with one tiny request (e.g. from VS Code / a small script) to confirm the key works and note **which models the account supports** → set the right model name in config — **blocked**: no API key available yet; needs the user's ILMUconsole key (owner: Adam per plan; TASKS Phase 0 item)
- [ ] Team agreement: naming, ID formats (E001/S001/R001), file formats (as in CLASS_DESIGN.md) — **team action**: confirm at the next group meeting; formats are already written in REQUIREMENTS.md §6

Phase 1 tool findings (1 Dec 2026): Java 25 ✔ (Temurin 25.0.4.1), javac ✔, Git ✔ (2.55.0), **Maven ✘ not installed — not required** (plain `javac`/`java` keeps the project first-year-simple and avoids build-tool complexity; install Apache Maven only if the lecturer requires it). Not a git repository yet — `git init` can be run later for team version control.

## Phase 2 — Models + exceptions (the data heart)
Created classes: all exceptions; User hierarchy; Event hierarchy; Registration; CampusPulseApp stub.
- [x] 13 exception classes (each ~10 lines) — verified: compiled cleanly 1 Dec 2026
- [x] `User` (abstract) + Student / ClubAdmin / SystemAdmin — verified via smoke test
- [x] `Event` (abstract) + FreeEvent / PaidEvent / CompetitionEvent — verified via smoke test
- [x] `Registration` — created with reminder validation (validateReminder) and the 4 reminder constants
- [x] Overridden methods behave differently per subclass (getMenuItems, validateRegistration, getFeeDisplay, getExtraFileField) — verified: T-2a–T-2d all PASS in TEST_PLAN.md
- [x] Compiles cleanly (`javac` via VS Code) — command used: `javac -d out src\campuspulse\exception\*.java src\campuspulse\model\*.java src\campuspulse\Main.java` → COMPILE OK
- [x] Smoke test: create objects of every subclass, call the polymorphic methods, print results — run in `Main.java` (temporary console driver; removed before submission)
- [x] Update TEST_PLAN.md with results for T-2.x cases — done, all marked PASS with date

Note: CLASS_DESIGN.md §3 lists the entry point as `CampusPulseApp`; the temporary smoke-test entry point is `Main.java` in the same package. The rename to `CampusPulseApp` happens when the real entry point is wired up in a later phase (the class name change is recorded here per AGENTS.md). Extra classes beyond the 13 exceptions: none — all 12 model classes and 13 exception classes match CLASS_DESIGN.md exactly.

## Phase 3 — Managers (business logic, arrays + counters)
Created classes: UserManager, EventManager, RegistrationManager.
- [x] Plain arrays + counters everywhere (grep the code for `ArrayList`/`HashMap` — must be zero hits in src/) — **verified 1 Dec 2026: zero matches**
- [x] `login()` with InvalidLoginException — verified (T-U1–T-U3 PASS; same message for wrong ID and wrong password)
- [x] `addEvent/deleteEvent` exactly as the plan's example (shift-left delete) — verified
- [x] Register rule chain: full → deadline → duplicate → clash → type-specific validation — verified (T-R1–T-R17 all PASS except cases noted as Phase 4/GUI in TEST_PLAN.md)
- [x] cancel, seatsLeft, search/filter, past-events, reminders queries — verified
- [x] Temporary console driver in `main` (removed later) to exercise every method and exception — `Phase3Test.java` (47 checks, all PASS) + `Main.java` Phase 2 smoke test still passing
- [x] All T-3.x test cases pass — 47/47 PASS (1 Dec 2026)
- [x] Checkpoint: **the whole backend rule engine works without files, AI or GUI**

Phase 3 notes:
- Bug found and fixed during testing: `Event.validateCommonData()` did not reject past dates (BUSINESS_RULES.md §4); now throws `InvalidEventDataException`. This was a Phase 2 model file change, tightly coupled to this phase's validation tests.
- Design note: `getUpcomingReminders(studentId, today, eventManager)` takes the EventManager as a parameter (CLASS_DESIGN.md originally showed two parameters) because reminder dates must be read from the events themselves. CLASS_DESIGN.md updated accordingly.

## Phase 4 — File I/O (persistence)
Created class: FileManager.
- [x] Save/load users.txt, events.txt, registrations.txt with the exact formats in REQUIREMENTS.md — **verified 1 Dec 2026 (Phase4Test, 38/38 PASS)**
- [x] First-field → subclass selection on load (polymorphism link) — verified: STU/CLUB/SYS and FREE/PAID/COMP all reconstruct the correct subclasses
- [x] `|` in user input replaced with `/` before saving — verified (T-F3)
- [x] Broken line → skipped with `InvalidFileFormatException` report — verified (T-F2): per-line reports; inconsistent registrations (missing student/event) also skipped and reported
- [x] Add → save → **restart program → data reloads** (the demo-critical behaviour) — verified: save with one set of managers, brand-new managers reload identical counts/fields/login/status/payment refs; sample data loads through the real code path (SeedVerify)
- [x] `exportICS()` writes a valid my_calendar.ics (import once into Google Calendar to verify) — backend part verified (valid VEVENT blocks, correct DTSTART/LOCATION, only the student's own events); **TODO before submission: import once into Google Calendar** (human step)
- [x] All T-4.x test cases pass — 38/38, plus Phase 3 (47/47) and Phase 2 re-run with no regressions
- [x] Checkpoint (target: as close to 4 Dec as possible): **every mandatory FOP requirement except AI and GUI now works** ✅ (1 Dec 2026 — 3 days ahead of the 4 Dec core deadline)

Phase 4 extras created:
- `CampusPulseApp.java` — the real entry point (loads data, console login/menu for backend testing until the frontend exists; saves after every change). Demo credentials: S001/student123, C001/club123, A001/admin123 (fictional).
- `data/sample-data.txt` + `seed-data.bat` — fictional sample data (all user roles, free/paid/competition events, pending+approved, existing registrations); the .bat only creates missing files, never overwrites.
- Missing/empty data files = fresh start (no crash); duplicate IDs and unknown references in files are rejected, never silently discarded.

## Phase 5 — AI integration (ILMUconsole)
Created classes: AIAssistant, AIResult, AIFallback.
- [ ] `askAI()` with java.net.http.HttpClient; key + model from config.txt; never in code
- [ ] `extractAnnouncement()` with the fixed TITLE|DATE|... format and robust parsing
- [ ] `categorise()`, `translate()`, `askCampusPulse()`, `weeklySummary()`
- [ ] AIServiceException + AIResponseException → keyword fallback; app keeps working
- [ ] Unknown model → clear error message telling the user to fix config.txt
- [ ] Test with the real announcement sample from the plan (Salam semua!! Jom join Coding Night 2.0…)
- [ ] All T-5.x test cases pass

## Phase 6 — Frontend: core screens (Must list)
Frontend must be decided by now. Classes: ui package, screens 1–6.
- [ ] Login screen (routes per role, shows InvalidLoginException message)
- [ ] Event Feed (cards, category colour, filter, search, This Week summary)
- [ ] Event Details (register/cancel, translate, seats left; every exception → friendly dialog)
- [ ] My Calendar (month GridPane if JavaFX — or the chosen tool's grid; day click; upcoming + countdown; export button; reminder pop-up on login)
- [ ] Create Event (manual form + paste box + "Extract with AI" that fills the form, editable before save)
- [ ] Admin Panel (approve/reject pending; user list)
- [ ] Backend is called via public methods only — verify no rule lives in the UI
- [ ] All T-6.x test cases pass

## Phase 7 — Frontend: extras (Should / Nice)
- [ ] Ask CampusPulse chat screen (Should)
- [ ] Dashboard stats (Nice to have — only if time allows)
- [ ] GUI polish: colours, spacing, empty states
- [ ] [Optional, bonus] Telegram live feed — **5 Dec checkpoint: drop if not end-to-end working**

## Phase 8 — End-to-end testing and fixes
- [ ] Run the full TEST_PLAN.md suite; record pass/fail
- [ ] Test the fallback path with the network off / invalid key / unsupported model
- [ ] Fix everything found; re-run
- [ ] Test data-reload-on-restart one final time

## Phase 9 — Submission package
- [ ] README.md: how to compile and run (exact commands), where to put config.txt
- [ ] Clean up: remove console driver, temp files, out/; ensure no API key anywhere in the source
- [ ] Prepare clean seed data files (a few users/events/registrations incl. one paid and one competition event)
- [ ] Record the 5–7 min video following the plan's 7-step outline (each member presents their part)
- [ ] Fill the report template (all sections, screenshots per feature incl. each exception)
- [ ] Name and zip: `G??_T2_CampusPulse.zip` (source + data .txt + README)
- [ ] Submit before 11 Dec 2026

## Team role suggestion (from the plan's ideas)
- Adam — AIAssistant + AI features (extractor is the headline feature)
- Azzam — calendar, clash check, reminders, .ics export (his extension)
- Thaddeus — dashboard/interests + testing (write TEST_PLAN.md results as he goes)
- Wan Yining — translation + Ask CampusPulse + report drafting
- Everyone — GUI screens split after Phase 5, plus own video segment.
(Adjust freely; record final roles in the report's Individual Contribution table.)

## Open questions register
| # | Question | Owner | Due |
|---|---|---|---|
| Q1 | Frontend tool (JavaFX default) | Team | before Phase 6 |
| Q2 | ObservableList-for-display-only permission | Leader | Phase 1 |
| Q3 | ILMUconsole key + supported models — **key not yet provided; API not yet tested** | Adam | Phase 1 |
| Q4 | Group number | Leader | Phase 9 |
| Q5 | Maven not installed (not required — javac/java is enough) | Team | decide only if lecturer requires a build tool |
