# REQUIREMENTS.md — CampusPulse Project Requirements

Sources: `CampusPulse – FOP Hackathon Project Plan (1).pdf` and
`FOP_Project_Report_Template.pdf`. Nothing here is invented; anything added to fill a
gap is marked **[gap-fill]** and must be confirmed with the lecturer.

## 1. Assignment-level requirements (from the official template)

- **R-A1 Track:** Track 2 — Campus Life & Student Services.
- **R-A2 Backend:** Java only, all logic in Java (classes, business rules, storage, file
  I/O, exceptions, AI calls). We use Java 25.
- **R-A3 Frontend:** any tool; must have a GUI (console-only is rejected); must use the
  Java backend for all processing. **Tool not yet chosen** (open question Q1).
- **R-A4 No Collections:** no `ArrayList`/`HashMap`/etc. to store objects — plain arrays
  with a counter only.
- **R-A5 Inheritance & polymorphism:** at least one hierarchy with overridden methods.
- **R-A6 Custom exceptions:** own exception classes, thrown and caught correctly.
- **R-A7 File I/O:** data saved to text files and reloaded correctly on restart.
- **R-A8 AI feature:** required, must fit the track (ours: announcement extractor etc.).
- **R-A9 Submissions:** one `.zip` (source + data .txt files + run instructions), the
  filled report template (.docx or .pdf), and a 5–7 minute video.
- **R-A10 Naming:** `GroupNo_T2_CampusPulse` (group number is open question Q4).
- **R-A11 Video must cover:** intro, backend code walkthrough (hierarchy, arrays vs
  ArrayList, exceptions, file I/O), implementation (key methods, rules, AI, frontend
  connection), live demo, results (files created, data reloads after restart), error
  handling (each custom exception caught), individual contributions.

## 2. Functional requirements — users and roles

Three roles share one login screen and see different menus.

| ID | Requirement |
|---|---|
| R-U1 | Student: browse, filter by category, and search events; view details; translate events; register and cancel registration; see joined events on My Calendar; set reminders; export calendar (.ics); use Ask CampusPulse; read weekly summary. |
| R-U2 | Club Admin: everything a student can view, plus create, edit and delete **their own club's events** only; use the AI extractor; view the registration list for their events. |
| R-U3 | System Admin: approve or reject pending events; manage users and clubs; view overall stats. |
| R-U4 | Login with ID + password; wrong credentials fail with a clear message (`InvalidLoginException`). |
| R-U5 | Menu items depend on role — built through polymorphism (`user.getMenuItems()`). |

## 3. Functional requirements — screens

| ID | Screen | Contents | Priority |
|---|---|---|---|
| R-S1 | Login | ID + password, routes to the correct role menu | Must |
| R-S2 | Event Feed (student home) | Event cards (category colour, date, venue, seats left), category filter, search box, "This Week" summary at top | Must |
| R-S3 | Event Details | Full info, Register / Cancel, Translate, seats left | Must |
| R-S4 | My Calendar | Month grid (7 columns) of the student's joined events; click a day to list events; upcoming list with countdown; export to calendar (.ics) | Must |
| R-S5 | Create Event (Club Admin) | Manual form + "Paste announcement" box with an **Extract with AI** button that fills the form | Must |
| R-S6 | Admin Panel | Pending events to approve/reject; user list | Must |
| R-S7 | Ask CampusPulse | Chat-style Q&A answered only from stored events | Should |
| R-S8 | Dashboard | Stats: events joined, events by category, busiest clubs | Nice to have |
| R-S9 | Reminder pop-up on start-up | e.g. "Coding Night 2.0 is tomorrow, 8 pm at DK1" | Must (calendar part) |

## 4. Functional requirements — AI features

| ID | Feature | Detail |
|---|---|---|
| R-AI1 | Announcement extractor (**main feature**) | Admin pastes a messy message; AI returns `TITLE\|DATE\|TIME\|VENUE\|CATEGORY\|FEE\|CAPACITY\|DEADLINE\|NOTES`; fields fill the Create Event form for the admin to check and edit before saving. Badly formatted reply → `AIResponseException`. |
| R-AI2 | Auto-category | Label every event: Academic Talk, Workshop, Competition, Sports, Club Activity, Career, Volunteering. Works with the extractor reply and on manually typed events (keyword fallback when AI is down). |
| R-AI3 | Translation | One-click translation of an event into English, Malay or Chinese; names, dates and venues unchanged. |
| R-AI4 | Ask CampusPulse | Java first searches the events array for keyword matches (or the next 20 upcoming events), sends them with the question ("Answer using only these events; if not there, say so"), shows the answer. |
| R-AI5 | Weekly summary | Events in the next 7 days + closing deadlines sent to the AI; a 3–4 line briefing shows at the top of the Event Feed. |
| R-AI6 | Fallback | When AI is unavailable or the reply is malformed, a keyword/rule-based fallback fills what it can; the app keeps working. |
| R-AI7 | AI plumbing | One `AIAssistant` class, `java.net.http.HttpClient`, prompt string → send → read reply → `String.split()`. Provider: ILMUconsole. Model is configurable in `config.txt` (do not assume a specific model). API key never hardcoded. |
| R-AI8 | Privacy | Only announcement text an admin chooses to paste is sent to the AI. No private chats, no passwords. |

## 5. Functional requirements — calendar (Azzam's extension)

- R-C1 Registering puts the event on the student's calendar automatically (calendar is
  built from `registrations.txt` + `events.txt`; no new storage).
- R-C2 Clash check: cannot join an event overlapping one already joined
  (`EventClashException`, message names the clashing event).
- R-C3 Reminder choices: none, 1 hour, 1 day, 3 days before; saved with the registration;
  checked on start-up (pop-up).
- R-C4 Export joined events to `my_calendar.ics` (standard iCalendar text) importable by
  Google/Outlook/phone calendars.
- R-C5 Cancelling removes the event from the calendar; an event date change is reflected
  automatically (calendar always reads from the event).

## 6. Data requirements

| ID | Requirement |
|---|---|
| R-D1 | Files: `users.txt` (`TYPE\|ID\|Name\|Password\|Extra`, e.g. `STU\|S001\|Adam Danish\|pass123\|FSKTM;coding,sports`, `CLUB\|C001\|PEKOM Admin\|club456\|PEKOM`), `events.txt` (`TYPE\|ID\|Title\|Club\|Date\|Time\|Venue\|Category\|Capacity\|Deadline\|Status\|Extra\|Description`, extra = `PAID: 15.00` or `COMP: 2;4;RM500` or `-`), `registrations.txt` (`RegID\|StudentID\|EventID\|Date\|Extra`). |
| R-D2 | Field separator `|`; user-typed `|` replaced with `/` before saving. |
| R-D3 | First field of each line selects the subclass (`STU`→Student, `PAID`→PaidEvent) — links file I/O to polymorphism. |
| R-D4 | Broken line during load → `InvalidFileFormatException`, skip the line and report it. |
| R-D5 | Every change is saved so data survives restart (demo requirement). |
| R-D6 | Capacity limits: max 500 events, 500 users, 1000 registrations (StorageFullException). **[gap-fill]** — plan shows arrays of 500; the registration limit is a planning assumption. |

## 7. Non-functional requirements

- N1 First-year-friendly, clear, commented code; simple `for` loops for array work.
- N2 Backend fully decoupled from the frontend (frontend decision pending).
- N3 Error messages are human-readable; every custom exception is caught somewhere.
- N4 App never crashes because of AI or file problems.
- N5 Core must work by **4 Dec 2026**; final submission **11 Dec 2026**.

## 8. Requirements NOT in scope

- Live WhatsApp/Gmail reading (no API / too large for 15 days).
- Live streaming, real-time networking, mobile app, push reminders, friend matching.
- Academic notices, Telegram live feed (bonus only, drop at the 5 Dec checkpoint if not ready).
- Databases — storage is text files only.

## 9. Open questions / contradictions

| ID | Item | Status |
|---|---|---|
| Q1 | Frontend tool not chosen (plan says JavaFX desktop GUI; user says undecided; brief allows any GUI). | **Open — must decide before Phase 5.** Backend is built frontend-free so this does not block Phases 1–4. |
| Q2 | Ask lecturer: "May we use JavaFX's ObservableList only to show items on screen, while all data is stored in plain arrays?" | Open — ask in Phase 1, only matters if a Java frontend is chosen. |
| Q3 | AI provider decision is now **ILMUconsole** (resolves the plan's Gemini-vs-Claude question). Model must be configurable. | Resolved by user decision; API key access still to be verified in Phase 1. |
| Q4 | Group number for the submission file name. | Open — needed only for final submission. |
| Q5 | How does ILMUconsole map to the plan's `TITLE\|DATE\|...` fixed-line reply format? The AIAssistant must parse robustly and use the fallback on malformed replies. | Handled by design (AIResponseException + fallback); test with real API in Phase 1. |
| Q6 | Password storage in users.txt is plain text (per plan). Fine for FOP, but flag in the report's privacy discussion. **[gap-fill]** acknowledgement. |
