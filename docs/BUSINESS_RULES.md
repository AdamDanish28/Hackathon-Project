# BUSINESS_RULES.md — User Permissions and Validation Rules

All rules are enforced **in the backend**, never only in the GUI. Each rule states who
it applies to, the check, and which exception is thrown when it fails.

## 1. User permissions by role

### Student
| Action | Allowed? |
|---|---|
| Browse, filter, search, view, translate events (Approved only) | Yes |
| Register / cancel own registration | Yes |
| View My Calendar, set reminders, export .ics | Yes |
| Ask EVA, read weekly summary | Yes |
| Create, edit or delete events | **No** → `UnauthorizedActionException` |
| View other students' registrations | **No** → `UnauthorizedActionException` |
| Approve events / manage users | **No** → `UnauthorizedActionException` |

### Club Admin
| Action | Allowed? |
|---|---|
| Everything a Student can do (view side) | Yes |
| Create events | Yes — **only for their own club**; club taken from their profile, not from the form |
| Edit / delete events | Yes — **only events belonging to their own club**; otherwise `UnauthorizedActionException` |
| Use AI extractor (paste announcement) | Yes |
| View registration lists for their own events | Yes |
| Approve events / manage users | **No** → `UnauthorizedActionException` |

### System Admin
| Action | Allowed? |
|---|---|
| Approve / reject pending events | Yes |
| Manage users and clubs | Yes |
| View overall stats / dashboard | Yes |
| Everything a Student can do (view side) | Yes |
| Create club events | **No** (not a club member) → `UnauthorizedActionException` |

## 2. Event lifecycle

1. Only a Club Admin can create an event, and only for their own club.
   **Exception (Phase 8):** a Student may submit an INDEPENDENT event
   request (`EventManager.submitEventRequest`) with club forced to
   `INDEPENDENT` and their ID recorded as submitter. The request enters
   the normal PENDING queue; only the submitting student and System
   Admins can see it until it is approved.
2. A Club Admin publishes directly to `APPROVED`. Every administrator assigned to
   that club can manage its events. Editing a published event preserves publication.
3. System Admins approve or reject student requests and legacy pending items.
   They can also reject a live club event as a moderation action.
4. **Students only see APPROVED events** (feed, search, details, AI answers).
5. Events whose date has passed move to **Past Events** automatically (status check on
   load and on display — no manual action).

## 3. Registration rules (checked in `RegistrationManager.register(...)`)

| # | Rule | Exception thrown |
|---|---|---|
| 1 | Event must exist | `EventNotFoundException` |
| 2 | Event must be APPROVED | `UnauthorizedActionException` (rule BR-2: pending/rejected events are not open) |
| 3 | Event must not be in the past | `DeadlinePassedException` (past events are closed) |
| 4 | Registrations < capacity (seats left) | `EventFullException` (message shows seats left = 0) |
| 5 | Now ≤ registration deadline | `DeadlinePassedException` |
| 6 | Student not already registered | `DuplicateRegistrationException` |
| 7 | No time clash with an event already on the student's calendar | `EventClashException` (message names the clashing event) |
| 8 | Paid events: a **payment reference** must be provided before the registration is confirmed (stored in the registration's Extra field) | `InvalidEventDataException` ("Payment reference required for paid event") |
| 9 | Competitions: a **team name** and **team size** within the event's allowed range (e.g. min 2, max 4) must be provided | `InvalidEventDataException` |
| 10 | Reminder choice must be one of: none, 1 hour, 1 day, 3 days | `InvalidEventDataException` |

Cancellation rules:
- Can cancel only a registration that exists and belongs to that student
  (`EventNotFoundException` used for "registration not found" — message says which).
- Cancelling removes the event from the calendar; seats become available again.

## 4. Event data validation (checked when creating/editing an event)

| Field | Rule | Exception |
|---|---|---|
| Title | Not blank | `InvalidEventDataException` |
| Date | Valid format (yyyy-MM-dd) and in the future at creation | `InvalidEventDataException` |
| Time | Valid format (HH:mm, 24h) | `InvalidEventDataException` |
| Venue | Not blank | `InvalidEventDataException` |
| Capacity | ≥ 1 | `InvalidEventDataException` |
| Category | One of: Academic Talk, Workshop, Competition, Sports, Club Activity, Career, Volunteering, Community / Social | `InvalidEventDataException` (auto-category may fill it, but it must end valid) |
| End time | Optional HH:mm; when unset, events are assumed 2h long for clash checks | `InvalidEventDataException` |
| Deadline | Valid date, not after the event date | `InvalidEventDataException` |
| Fee (paid events) | ≥ 0 | `InvalidEventDataException` |
| Team range (competitions) | min ≥ 1, max ≥ min, and team size submitted at registration within [min, max] | `InvalidEventDataException` |
| Club | Must equal the creating Club Admin's club | `UnauthorizedActionException` |

## 5. Login rules

| # | Rule | Exception |
|---|---|---|
| 1 | ID must exist in users.txt | `InvalidLoginException` ("Wrong ID or password") |
| 2 | Password must match | `InvalidLoginException` ("Wrong ID or password") — same message both ways, so we don't reveal which part was wrong |
| 3 | Successful login returns the User object; the frontend builds the role menu from it | — |
| 4 | The login text may be a user ID **or** a UM email (`@` selects email matching); emails match case-insensitively; accounts without an email never match an email login (Phase 7) | `InvalidLoginException` (same message) |

### 5a. Self-service registration rules (Phase 7 login page)

| # | Rule | Exception |
|---|---|---|
| 1 | Full name is required | `InvalidEventDataException` |
| 2 | Email must be a plausible UM address (local part + `@…um.edu.my`, e.g. `user@siswa.um.edu.my`) | `InvalidEventDataException` |
| 3 | Email must not belong to an existing account | `InvalidEventDataException` ("An account with this email already exists") |
| 4 | Password must be at least 6 characters | `InvalidEventDataException` |
| 5 | Role must be `STUDENT` or `CLUB_ADMIN` — System Admin accounts can never be self-created | `InvalidEventDataException` |
| 6 | Storage limit still applies (max 500 users) | `StorageFullException` |
| 7 | The user ID is generated by the backend (`S###`/`C###`, next free number) — never accepted from the form | — |
| 8 | A new club admin's club name is derived from the email local part (`pekom@um.edu.my` → `PEKOM`); a System Admin can manage it later | — |
| 9 | Registration saves immediately to `users.txt` (email as the 6th `|`-separated field) and logs the new user in | — |

## 6. Reminder rules

- A reminder can only be set for an **upcoming** event.
- The reminder time must be **before the event starts** (a "1 day" reminder for an event
  in 2 hours makes no sense → `InvalidEventDataException`).
- On start-up, due reminders produce a pop-up per upcoming event, e.g.
  "Coding Night 2.0 is tomorrow, 8 pm at DK1".

## 7. Storage and file rules

| # | Rule | Exception |
|---|---|---|
| 1 | Max 500 events (`Event[500]` + `eventCount`) | `StorageFullException` |
| 2 | Max 500 users (`User[500]` + `userCount`) | `StorageFullException` |
| 3 | Max 1000 registrations (`Registration[1000]` + `registrationCount`) | `StorageFullException` |
| 4 | IDs are unique within their file (E001, S001, R001 …; new IDs generated as next number) | `InvalidEventDataException` on collision |
| 5 | A `|` typed by a user is replaced with `/` before saving | — |
| 6 | A broken line during load is skipped and reported | `InvalidFileFormatException` (caught in FileManager) |

## 8. AI rules

| # | Rule |
|---|---|
| 1 | Only the announcement text an admin chooses to paste is sent to the AI. No passwords, no other personal data. |
| 2 | The AI reply for the extractor must match the fixed format `TITLE\|DATE\|TIME\|VENUE\|CATEGORY\|FEE\|CAPACITY\|DEADLINE\|NOTES` — otherwise `AIResponseException` → keyword fallback. |
| 3 | Ask EVA answers only from events stored in the app ("If the answer is not there, say so") — never invents events. |
| 4 | Translation keeps names, dates and venues unchanged. |
| 5 | AI failure of any kind never crashes the app: fallback → the admin/user finishes the task manually. |
| 6 | API key and model come from `config.txt`; never hardcoded. |

## 9. Rule → exception quick reference

| Exception | Thrown when (business rule) |
|---|---|
| `InvalidLoginException` | Wrong ID or password at login |
| `UnauthorizedActionException` | Role does an action outside its permissions; club admin touches another club's event; student registers for a non-approved event |
| `InvalidEventDataException` | Blank/invalid event fields, invalid reminder, missing payment reference, bad team details |
| `EventFullException` | Registrations have reached capacity |
| `DeadlinePassedException` | Registration after the deadline; registering for a past event |
| `DuplicateRegistrationException` | Student already registered for the event |
| `EventNotFoundException` | Event/registration ID not found on delete/search |
| `EventClashException` | New event overlaps an event already on the student's calendar |
| `StorageFullException` | An array is full |
| `InvalidFileFormatException` | A .txt line is broken during loading |
| `AIServiceException` | No internet / API error |
| `AIResponseException` | AI reply not in the expected format |

Note: the plan's 12 business rules are all covered here — permissions (rules 1–2),
capacity/deadline/duplicate (3–5), payment (6), competition team (7), past events (8),
required fields (9), login (10), clash (11), reminders (12).

## Student Account v2

- Students update only their own account. Changing a password requires the
  current password. Profile, theme, language, reminder default, notification
  preferences and read state persist across visits.
- A web cancellation releases the seat and removes the event from the active
  calendar. The student's cancelled tab retains the entry. Cancelled entries
  do not count for capacity, clashes or active registration totals.
- A student can see their own payment references and teams in registration
  history. Those values are excluded from public event and admin lists.
- The optional competition price is per team and defaults to zero for legacy
  events. Registration records a booking. The app does not collect fees.
- The v2 proposal form requires a lead organizer, UM contact address,
  expected attendance of 5?500, a description, and a valid start/end range.
  The Java request endpoint retains compatibility with older callers.

## Club Admin v1

- Club event edits publish immediately when the event is live. New registrations and Club Admin-added participants use the same Java registration rules.
- Deleting an event with no registration records removes it. An event with records moves to CANCELLED, archives active registrations, and is excluded from new registration and calendars.
- Removing a participant requires a reason. The event and participant histories persist. Rescheduling can flag a conflict without cancelling either registration.
- Fees and submitted references record external arrangements. CampusPulse shows the submitted reference and the club handles verification and refunds.
- Club admins edit description and contact. System Admins manage name, faculty and administrator assignments.
