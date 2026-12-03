# ARCHITECTURE.md — System Architecture and Folder Structure

## 1. Big picture

CampusPulse is one desktop application with two clearly separated layers:

```
+-----------------------------------------------------------+
|  FRONTEND (tool not decided yet)                          |
|  Screens: Login, Event Feed, Event Details, My Calendar,  |
|  Create Event, Admin Panel, Ask CampusPulse, Dashboard    |
+-----------------------------+-----------------------------+
                              |  calls public methods only
                              v
+-----------------------------------------------------------+
|  BACKEND (Java 25)  -- no GUI imports, fully testable     |
|                                                             |
|  UserManager / EventManager / RegistrationManager          |
|     |            |                |                        |
|     v            v                v                        |
|  User[]       Event[]        Registration[]   (arrays +   |
|  userCount    eventCount     regCount          counters)   |
|     |            |                |                        |
|     +------------+----------------+---------+              |
|                                      |                     |
|  FileManager (save/load .txt)  <-----+                     |
|                                                             |
|  AIAssistant (HttpClient -> ILMUconsole) + keyword         |
|  fallback                                                  |
+-----------------------------------------------------------+
        |                                    |
        v                                    v
   data/*.txt files                   ILMUconsole API
   users.txt events.txt               (model from config.txt,
   registrations.txt                  key from config.txt)
```

Key rules:

- The **backend holds every rule** (validation, registration logic, permissions).
  The frontend only collects input, calls one backend method, and displays the result
  or the error message. If a second frontend were swapped in, nothing in the backend changes.
- The backend **never imports** JavaFX/Swing/anything GUI. It could even run with a
  temporary console "driver" for early testing (removed before submission).
- The **AIAssistant is the only class that talks to the internet**. It always returns
  a result or throws `AIServiceException`/`AIResponseException`; callers fall back to
  keyword logic.

## 2. Package / folder structure

Created in phases (see TASKS.md): the folders appear when the first class of that
phase is written, not all at once.

```
CampusPulse2/
├── AGENTS.md, REQUIREMENTS.md, ARCHITECTURE.md, BUSINESS_RULES.md,
│   CLASS_DESIGN.md, TASKS.md, TEST_PLAN.md        (this planning set)
├── README.md            (how to compile & run)
├── FRONTEND_INTEGRATION.md  (Phase 6 screen ↔ backend contract)
├── PHASE_5_5_REPORT.md  (stabilization report, GO/NO-GO for Phase 6)
├── config.example.txt   (template: apiKey=, model=, baseUrl=)  [Phase 1]
├── config.txt           (real key — NEVER committed/submitted) [user creates]
├── data/                                       [Phase 2]
│   ├── users.txt
│   ├── events.txt
│   └── registrations.txt
├── src/
│   └── campuspulse/
│       ├── CampusPulseApp.java      (main entry; wires managers, loads files) [Phase 2]
│   ├── SeedData.java            (generates today-relative demo data; never overwrites) [Phase 5.5]
│   ├── Phase5_5Test.java        (stabilization tests) [Phase 5.5]
│       ├── model/                   (data + inheritance)              [Phase 2]
│       │   ├── User.java            (abstract)
│       │   ├── Student.java
│       │   ├── ClubAdmin.java
│       │   ├── SystemAdmin.java
│       │   ├── Event.java           (abstract)
│       │   ├── FreeEvent.java
│       │   ├── PaidEvent.java
│       │   ├── CompetitionEvent.java
│       │   └── Registration.java
│       ├── manager/                 (business logic, arrays + counters) [Phase 3]
│       │   ├── UserManager.java
│       │   ├── EventManager.java
│       │   └── RegistrationManager.java
│       ├── storage/                                                [Phase 4]
│       │   └── FileManager.java
│       ├── ai/                                                     [Phase 5]
│       │   ├── AIAssistant.java
│       │   ├── AIResult.java        (simple holder for parsed fields)
│       │   └── AIFallback.java      (keyword category/date guessing)
│       ├── exception/               (created alongside their users)   [Phase 2/3]
│       │   ├── CampusPulseException.java   (parent of all)
│       │   ├── InvalidLoginException.java
│       │   ├── UnauthorizedActionException.java
│       │   ├── InvalidEventDataException.java
│       │   ├── EventFullException.java
│       │   ├── DeadlinePassedException.java
│       │   ├── DuplicateRegistrationException.java
│       │   ├── EventNotFoundException.java
│       │   ├── EventClashException.java
│       │   ├── StorageFullException.java
│       │   ├── InvalidFileFormatException.java
│       │   ├── AIServiceException.java
│       │   └── AIResponseException.java
│       └── ui/                     (chosen frontend; empty until decided) [Phase 6+]
└── out/                            (compiled .class output — never submitted)
```

## 3. Runtime flow

Start-up:
1. `main()` creates `AIAssistant` (reads `config.txt`: API key, model, base URL).
2. `FileManager` loads users, events, registrations into the managers' arrays;
   broken lines are skipped with a report (`InvalidFileFormatException` caught in FileManager).
3. Login screen appears → `UserManager.login(id, password)` returns the `User` object
   or throws `InvalidLoginException`.
4. The role menu is built from `user.getMenuItems()` (polymorphism).
5. Reminder check runs: `RegistrationManager.getUpcomingReminders(user, now)` → pop-up.

Normal operation (example — Register):
- Frontend button → `RegistrationManager.register(studentId, eventId, reminder)`
  → checks capacity, deadline, duplicates, clash (each via the event's own
  `validateRegistration(...)`, polymorphism) → throws the right custom exception,
  or adds to the `Registration[]` array, saves via `FileManager`, and returns.
- The frontend catches `CampusPulseException` and shows `getMessage()` in a dialog.

Shutdown / every mutation:
- `FileManager.save(users, userCount, events, eventCount, registrations, regCount)`
  rewrites the three .txt files (simple and safe for this scale).

## 4. AI integration design (ILMUconsole)

- One class, `AIAssistant`, with one private helper `askAI(String prompt) -> String`:
  builds the JSON request body, POSTs with `java.net.http.HttpClient`, reads the reply
  text, returns it. All five AI features call `askAI` with different prompts and then
  parse with `String.split()`.
- Provider confirmed (Phase 5A, 3 Dec 2026): the ILMU API at
  `https://api.ilmu.ai/v1` is OpenAI-compatible (chat completions at
  `baseUrl + "/chat/completions"`). The account supports `ilmu-glm-5.3` (selected)
  and `ilmu-glm-5.3-flash`; verified live with one tiny request.
- Configuration (never hardcoded):
  - `config.txt` keys: `apiKey=`, `model=`, `baseUrl=`.
  - Environment variables as an alternative/override: `ILMU_API_KEY`, `ILMU_MODEL`
    (both set on the team Windows machines). Precedence for Phase 5B:
    env variable if set, else config.txt value; AI is enabled only if a key is found.
  - If no key is found, AI features are disabled gracefully (fallback mode) and
    the app still runs.
- Every call is guarded: network/HTTP error → `AIServiceException`; reply not in the
  expected format → `AIResponseException`. Both trigger the keyword fallback.
- Fallback layer (Phase 5D, 3 Dec 2026): every feature has a never-throwing wrapper —
  `extractAnnouncementWithFallback()` (keyword/pattern extraction, draft flagged
  `fromFallback` with a `fallbackNote`), `translateWithFallback()` (original text +
  "temporarily unavailable" notice, not cached so retries work), `askCampusPulseWithFallback()`
  (plain keyword search over the authorised events with a notice),
  `weeklySummaryWithFallback()` (plain-Java count + event list). `categorise()`
  falls back to keywords on any AI failure. The throwing versions remain for callers
  that want to handle failures themselves.

## 5. How the frontend should call AI (Phase 6 guidance — not implemented yet)

AI calls take up to ~100 seconds (request timeout). A GUI must never wait for them on
the UI thread, or the window freezes. Recommended approach when the frontend is built:

1. Call the **WithFallback wrapper methods** (they never throw), not the throwing ones.
2. Run the call **off the UI thread** — in JavaFX terms: a background task/service
   (e.g. `Task<String>`) or, if the chosen framework forces threads, a plain
   `java.lang.Thread` that calls the backend and hands the String result back to the
   UI thread for display. The backend itself stays single-threaded and unchanged.
3. Show a small "AI working…" indicator while waiting; the wrapper's result text
   (or its fallback notice) replaces it when done.
4. All non-AI backend calls (login, search, register, save) are fast and stay on the
   UI thread as normal.

The backend needs no changes for this — the wrappers are already safe to call from
any thread (no shared mutable state except the translation cache, which is only
appended to).

## 6. Why this design is safe for the pending frontend decision

Because the frontend decision (JavaFX vs Swing vs web) is open, the backend is written
so that **nothing depends on it**: plain method calls in and plain values/exceptions out.
When the decision is made (Phase 6), only the `ui/` package changes. The plan's default
choice is JavaFX (calls backend methods directly); the brief allows any GUI tool.

## 7. What is deliberately NOT in the architecture

- No Collections storage, no database, no multithreading (except what HttpClient does
  internally), no build framework beyond `javac`/VS Code — kept first-year-simple.
- No Telegram bot in the core; if the bonus is attempted, it would be an extra class in
  `ai/` or a small `telegram/` package that only creates drafts, decided after the
  5 Dec checkpoint.
