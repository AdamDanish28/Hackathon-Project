# Phase 6 Addendum — Web frontend wiring (Phase 6A, 3 Dec 2026)

The original screen↔backend contract below stays valid: every screen still
maps to the SAME manager methods. What changed in Phase 6A is the transport:

- The frontend is **HTML/CSS/vanilla JS** in `frontend/`, served by the
  Java web server (`campuspulse.server`) at http://localhost:8080.
- The UI no longer calls manager methods directly. Each screen calls the
  **HTTP API** (see API_CONTRACT.md) via the central `frontend/js/api.js`
  client; `ApiRouter` maps endpoints to the same backend methods listed
  in the tables below.
- `try/catch CampusPulseException` becomes: `await CampusPulseApi.post(...)`
  and catch the API client error — `err.message` is the SAME user-facing
  message the custom exception produced; show it in a toast/dialog.
- "Save handled inside CampusPulseApp" becomes: `ApiRouter` calls
  `FileManager.saveAll(...)` after each successful mutation endpoint.
- AI wiring is unchanged: the endpoints (proposed in API_CONTRACT.md) will
  call the `...WithFallback` wrappers on the Java side; the browser's fetch
  simply waits with a loading indicator.
- Objects arrive as JSON arrays; render them with a plain `for` loop.
- Start-up: `run-web.ps1` compiles and starts `WebMain`, which loads data
  once and shares it across requests.

Demo logins (fictional, from SeedData): S001/student123, S002/student456,
S003/student789, C001/club123, C002/rovers123, A001/admin123.

---

# FRONTEND_INTEGRATION.md — Phase 6 Screen ↔ Backend Contract (original)

How each planned frontend screen connects to the Java backend. The frontend only
collects input, calls ONE backend method, and shows the result or the exception
message. No business rule lives in the UI. All backend classes are frontend-
independent (no GUI imports).

**General rules for every screen:**
- Wrap backend calls in `try { ... } catch (CampusPulseException e) { show e.getMessage(); }`
  — messages are written for end users (no stack traces, ever).
- AI methods: call the `...WithFallback` versions (never throw) and run them OFF the
  UI thread (see ARCHITECTURE.md §5 — up to 100 s wait). Non-AI methods are instant.
- Objects arrive as plain arrays; display them with a `for` loop.
- After any change (create/edit/delete/register/cancel/approve), saving is already
  handled inside `CampusPulseApp` — the GUI phase wires the same pattern.

**Managers needed by every screen** (built once at start-up in `main`):
`UserManager`, `EventManager`, `RegistrationManager`, `FileManager("data")`,
`AIAssistant` — construction order: AIAssistant → managers → `FileManager.loadAll(...)`
→ login screen.

---

## 1. Login

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Verify ID + password | `UserManager.login(String id, String password)` | `User` (role + name) | `InvalidLoginException` ("Wrong ID or password") |
| Build the role menu | `user.getMenuItems()` | `String[]` | — |
| Role display text | `user.getRoleDescription()` | `String` | — |

Permissions: none needed to attempt login. Demo logins in `data/` (from SeedData):
S001/student123, S002/student456, S003/student789, C001/club123, C002/rovers123,
A001/admin123 (fictional).

## 2. Event Feed (student home)

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Upcoming APPROVED events (sorted) | `EventManager.getUpcomingEvents(LocalDate.now())` | `Event[]` | — |
| "This Week" section | `EventManager.getEventsNext7Days(LocalDate.now())` | `Event[]` | — |
| Weekly summary text (top line) | `AIAssistant.weeklySummaryWithFallback(Event[] next7)` | `String` | never (fallback text) |
| Category filter | `EventManager.filterByCategory(String category)` | `Event[]` | — |
| Search box | `EventManager.searchByKeyword(String keyword)` | `Event[]` (null/blank safe) | — |
| Seats left on a card | `RegistrationManager.seatsLeft(EventManager, Event)` | `int` | — |
| Fee display | `event.getFeeDisplay()` | "Free" / "RM15.00" | — |
| Highlight by interest | `student.highlightEvent(Event)` | `boolean` | — |
| Valid categories for the filter UI | `Event.CATEGORIES` (constant) | `String[7]` | — |

Permissions: feed/search/filters show APPROVED-only data automatically.

## 3. Event Details

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Load one event | `EventManager.findById(String id)` | `Event` or `null` | — |
| Register | `RegistrationManager.register(User, EventManager, String eventId, String reminder, String paymentRef, String teamName, int teamSize)` | `Registration` | `EventNotFoundException`, `UnauthorizedActionException`, `DeadlinePassedException`, `EventFullException`, `DuplicateRegistrationException`, `EventClashException`, `InvalidEventDataException` (payment/team/reminder), `StorageFullException` |
| Cancel | `RegistrationManager.cancel(User, String eventId)` | — | `EventNotFoundException` |
| Already registered? | `RegistrationManager.getByStudent(String)` and compare eventIds | `Registration[]` | — |
| Translate | `AIAssistant.translateWithFallback(String eventText, String language)` | `String` | never (original + notice) |
| Reminder choices | `Registration.REMINDER_NONE/1H/1D/3D` constants | — | — |

Permissions: registration is students-only (backend enforces); non-approved events
are rejected. Seats count shown live.

## 4. My Calendar

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Joined events | `RegistrationManager.getByStudent(String studentId)` → loop, `EventManager.findById(reg.getEventId())` | `Registration[]` | — |
| Month grid / day click | same data — group by `event.getDate()` in the UI | — | — |
| Reminders due (login pop-up) | `RegistrationManager.getUpcomingReminders(String studentId, LocalDate today, EventManager)` | `Registration[]` | — |
| Export .ics | `FileManager.exportICS(String studentId, EventManager, RegistrationManager, String path)` | — (writes file) | IO handled internally, returns success flag/messages |
| Countdown | `event.getDate()` + plain date math in the UI | — | — |

Permissions: a student's own registrations only.

## 5. Create Event (Club Admin)

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Paste box → draft | `AIAssistant.extractAnnouncementWithFallback(String announcement)` | `AIResult` (9 String fields; `isFromFallback()`, `getFallbackNote()` for the banner) | never |
| Check draft category | `Event.CATEGORIES` / `Event.isValidCategory(String)` | `boolean` | — |
| Auto-category for typed events | `AIAssistant.categorise(String titleAndDescription)` | `String` (always valid) | never falls back internally |
| Save the event | `EventManager.createEvent(User, Event)` — build `FreeEvent` / `PaidEvent` / `CompetitionEvent` from the (admin-edited) form fields first; use `EventManager.generateEventId()` | `Event` | `UnauthorizedActionException` (not club admin), `InvalidEventDataException` (validation), `StorageFullException` |
| Event ID | `EventManager.generateEventId()` | `String` "E###" | — |
| Deadline validation preview | none — `createEvent` validates everything | — | — |

Permissions: club admins only, own club forced from profile. New events start
PENDING (never auto-approved — the AI draft is a draft).

## 6. System Admin Panel

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Pending list | `EventManager.getPendingEvents()` | `Event[]` | — |
| Approve / reject | `EventManager.setStatus(User, String id, String status)` | — | `UnauthorizedActionException` (only SystemAdmin) |
| User list | `UserManager.getUsers()` + `getUserCount()` | `User[]`, `int` | — |
| Delete user | `UserManager.deleteUser(User actingUser, String id)` | — | `UnauthorizedActionException`, `EventNotFoundException` |
| Search users | `UserManager.searchByName(String)` | `User[]` | — |
| Stats (later, Dashboard) | `EventManager.countByCategory()` → `int[7]` aligned to `Event.CATEGORIES`; `EventManager.getActiveClubs()` → `String[]`; joined count: `RegistrationManager.getByStudent(id).length` | — | — |

## 7. Ask CampusPulse (Phase 7)

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Authorised event context (backend-selected) | `EventManager.getChatbotContext(String question, LocalDate.now())` | `Event[]` (APPROVED only, keyword matches or next 20 upcoming) | — |
| Ask | `AIAssistant.askCampusPulseWithFallback(String question, Event[] context, String[] historyUser, String[] historyAssistant)` | `String` | never (fallback search text) |
| Bounded history | plain `String[]` arrays in the screen, capped at `AIAssistant.MAX_CHAT_HISTORY` (10) | — | — |

Permissions: context is selected inside the backend — students never see
PENDING/REJECTED events through the chatbot.

## 8. Registration List (Club Admin)

| UI needs | Backend call | Returns | Throws |
|---|---|---|---|
| Registrations for own event | `RegistrationManager.getByEvent(String eventId)` | `Registration[]` | — |
| Own events | `EventManager.getEvents()` + filter by `clubAdmin.getClub()` (or `ownsEvent`) | `Event[]` | — |

Permissions: own-club events only (the backend's `ownsEvent` check; the console
driver shows the pattern).

---

## Missing-method audit result (Phase 5.5)

Every method listed above exists and is tested. Gaps found during this audit and
filled in Phase 5.5: `getEventsNext7Days` (weekly summary/This Week), `getChatbotContext`
(chatbot authorisation), `countByCategory` / `getActiveClubs` (dashboard), plus
`searchByKeyword(null)` crash fix. No other screen requires a new backend method.
