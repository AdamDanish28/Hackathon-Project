# PHASE_5_5_REPORT.md — Backend Stabilization and Frontend Readiness

Date: 3 Dec 2026. Scope: comprehensive review, correction and validation of the
Phases 0–5 backend before Phase 6 (frontend). No frontend code was written.

## 1. Issues discovered

1. **`LocalDate.compareTo()` misuse in `Registration.validateReminder`** — used as a
   "days between" value, but it returns only −1/0/1. Consequence: a 3-day reminder
   was rejected for events ANY number of days away; a 1-day reminder was rejected for
   any event less than… everything after today+1; the 1H branch was empty dead code.
2. **T-R17 failing (the one red test)** — the test built an event on hardcoded
   3 Dec 2026, which was "today" at run time; the (then-present) same-day rejection
   fired before the reminder rule, so the expected exception never occurred.
3. **Hardcoded dates throughout `Phase3Test`** — every event sat on fixed 2026 dates;
   tests silently rot as real time passes (several would start failing when 12 Dec
   2026 passed; a few would stop testing what they claim).
4. **Imprecise 1-hour reminder handling** — date-only math cannot express "event at
   20:00 tonight, reminder 1 hour before 19:00"; reminders were judged in whole
   calendar days.
5. **Undocumented same-day rejection in `register()`** — `event.getDate().equals(today)`
   blocked same-day registration although BUSINESS_RULES.md §3 closes only PAST
   events and §3 rule 5 (deadline) governs the cutoff. An undocumented rule, removed.
6. **Tests passing via unrelated exceptions** — T-R16 targeted a PENDING event, so
   `UnauthorizedActionException` fired before the reminder rule; T-R3's expected
   `DeadlinePassedException` came from the same-day check, not the deadline rule.
7. **`searchByKeyword(null)` crashed** with `NullPointerException` (found by new
   invalid-input tests; `""` was also inconsistent).
8. **Seed/demo data had hardcoded 2027 dates** (fine for months, but rot-prone), and
   my first `SeedData` draft emitted `#` comment lines that the real loader reports
   as broken lines — data format has no comment support.
9. **Missing frontend-facing methods** — nothing selected the chatbot's authorised
   event context, the 7-day feed window, or dashboard stats in the backend; the UI
   would have had to duplicate that logic (an architecture violation).

## 2. Root causes

- #1: misunderstanding of `compareTo` semantics (sign, not distance) — a classic
  first-year trap; no test exercised the boundary, so it survived 5 phases.
- #2/#3: writing tests against calendar constants instead of "today + N days";
  no time-injection discipline.
- #4: date-level thinking where the rule ("reminder must fire before the event
  STARTS") is fundamentally a moment-in-time rule.
- #5: a defensive check crept in beyond the documented rules without documentation.
- #6: test data setups that incidentally violated earlier rule-chain stages.
- #7/#8: no null/blank input tests; loader format knowledge not applied to seed files.
- #9: AI features were built standalone (5C) before the screen audit existed.

## 3. Corrections implemented

1. `Registration.validateReminder` rewritten with `LocalDateTime` +
   `java.time.temporal.ChronoUnit.HOURS`: event start = date+time; 1H needs ≥ 1 hour,
   1D ≥ 24 hours, 3D ≥ 72 hours until start; started/past events reject any reminder.
2. T-R17 now creates a today+2 event at 23:00 (always > 48 h away) — the reminder
   rule itself fires; asserts the exact message.
3. All `Phase3Test` dates converted to `LocalDate.now().plusDays/minusDays(...)`
   with the same relative offsets; zero `LocalDate.of(2026…)` remains.
4. Same-day events with a future/not-yet-passed deadline are now registrable
   (rule 4 only rejects past events; rule 6 deadline governs cutoff) — matching the
   documented BUSINESS_RULES.md. Behavior verified both ways by new tests.
5. T-R16 registers against a fresh APPROVED event and asserts the reminder message;
   T-R3's event is today+2 with a deadline 3 days past, so ONLY the deadline rule
   can fire.
6. `EventManager.searchByKeyword` now returns an empty array for null/blank keywords.
7. `SeedData.java` added: generates today-relative fictional data (all roles,
   7 categories, free/paid/competition, PENDING/APPROVED/REJECTED, full event,
   past event, same-day event, existing registrations); never overwrites existing
   files (verified by test); loads cleanly through the real FileManager with zero
   load-report entries.
8. New backend methods (tested): `EventManager.getEventsNext7Days(LocalDate)`,
   `EventManager.getChatbotContext(String, LocalDate)` (APPROVED-only selection
   with keyword match, else next 20 upcoming — the authorisation stays in the
   backend), `EventManager.countByCategory()`, `EventManager.getActiveClubs()`.
9. New `Phase5_5Test` suite (25 checks) covering the precise reminder boundaries
   (1H/1D/3D pass and reject edges, NONE, started events), same-day registration
   both directions, feed/chatbot context authorisation, real 500-event and
   1000-registration storage fills, and null/empty input robustness.

## 4. Files modified

- `src/campuspulse/model/Registration.java` — validateReminder rewritten (fix #1, #4)
- `src/campuspulse/manager/RegistrationManager.java` — same-day rule removed (fix #5)
- `src/campuspulse/manager/EventManager.java` — null-safe search (#7); new
  getEventsNext7Days / getChatbotContext / countByCategory / getActiveClubs (#8)
- `src/campuspulse/Phase3Test.java` — relative dates (#3), T-R16/T-R17/T-R3 fixes (#2, #6)
- `src/campuspulse/SeedData.java` — NEW (Task 5)
- `src/campuspulse/Phase5_5Test.java` — NEW (Task 3)
- `FRONTEND_INTEGRATION.md` — NEW (Task 4)
- `README.md` — NEW (Task 7)
- `TASKS.md`, `TEST_PLAN.md`, `ARCHITECTURE.md` — updated with verified results
- `data/users.txt`, `data/events.txt`, `data/registrations.txt` — regenerated
  demo data (fictional; files were untracked and created by this phase)

## 5. Tests added

- `Phase5_5Test` (25 checks): reminder boundary matrix (9), same-day registration (3),
  feed + chatbot context methods (6), storage limits (2, real fills to 500/1000),
  empty/invalid inputs (5).
- Phase3Test corrections: T-R16 and T-R17 now assert the intended exceptions with
  exact messages; T-R3 now provably tests the deadline rule; T-C4 dates relative.
- SeedData no-overwrite behaviour verified in an isolated directory.

## 6. Complete test results (all offline, 3 Dec 2026)

| Suite | Result |
|---|---|
| Compile (javac, all 38 sources, Java 25) | COMPILE OK |
| Phase 2 smoke (`Main`) | PASS |
| Phase 3 (`Phase3Test`) | **47/47 PASS** (was 46/47) |
| Phase 4 (`Phase4Test`) | 38/38 PASS |
| Phase 5.5 (`Phase5_5Test`) | **25/25 PASS** (new) |
| Phase 5C AI (`Phase5CTest`, simulated) | 42/42 PASS |
| Phase 5D AI failures (`Phase5DTest`, simulated) | 51/51 PASS |
| **Total offline assertions** | **203/203 PASS** (baseline was 177/178) |
| Live AI | not re-run this phase (verified 3 Dec in 5B/5C; ~15 small requests total so far); all Phase 5.5 suites are simulated-only |
| Collections grep over src/ | zero matches |
| API key grep over src/ + docs | zero matches; `config.txt` git-ignored (`git check-ignore`) |

## 7. Remaining known limitations

1. **Password storage is plain text** in users.txt (per the original plan; flagged in
   REQUIREMENTS.md Q6) — acceptable for FOP, noted for the report's privacy section.
2. **`1H` reminder pop-up granularity**: `getUpcomingReminders` fires on the event DAY
   for 1H reminders (date-level); the reminder can be up to ~23 h early or, if the app
   is opened after the event started, missed. True hour-level pop-ups would need a
   background timer in the frontend (documented, deliberately not added — threads are
   out of first-year scope).
3. **Chatbot translation/console encoding**: Chinese text shows as `?` in the Windows
   console only; the GUI will render it correctly.
4. **Live AI edge cases** (real 401/429/timeout) are simulated, not live-tested, to
   protect credits and the API key; the mapping is verified against the official docs.
5. Frontend (Q1) and group number (Q4) remain open decisions (TASKS.md register).

## 8. Frontend integration readiness

All six Phase 6 screens plus the chatbot, dashboard and registration-list screens
have a complete, tested backend contract — see **FRONTEND_INTEGRATION.md**: for each
screen, the exact classes, methods, parameters, return types, possible exceptions,
required data and permissions. The audit found and filled four gaps
(getEventsNext7Days, getChatbotContext, countByCategory, getActiveClubs) and fixed
one crash (null search). The AI wrappers are thread-safe to call from any thread
(ARCHITECTURE.md §5 documents the off-UI-thread rule for the GUI).

## 9. FOP compliance assessment

- All business logic in Java (backend only) — ✅
- Plain arrays + int counters for all object storage; zero Collections usage — ✅
- Inheritance & polymorphism (User and Event hierarchies, overridden
  validateRegistration/getMenuItems/getFeeDisplay) — ✅ (Phase 2 smoke re-verified)
- 13 custom exceptions, each thrown in the backend and caught near the action — ✅
- Text-file persistence, full reload on restart, `|` sanitisation — ✅ (Phase 4 38/38)
- AI failures never crash the app; fallbacks everywhere; drafts never bypass rules — ✅
- Frontend will not duplicate rules: every rule is reachable via a public backend
  method (FRONTEND_INTEGRATION.md audit) — ✅

## 10. Final recommendation

**GO for Phase 6.** All offline tests pass (203/203), the identified bugs are fixed
with regression tests, persistence is verified, credentials are protected, and the
screen-by-screen backend contract is complete and documented. The remaining
limitations are documented and none blocks GUI development.
