# TEST_PLAN.md — Test Cases for All Features and Exceptions

How to run: during Phases 2–5 use the temporary console driver in `main()` to call
backend methods directly. From Phase 6, repeat the same cases through the GUI.
Write the actual result in the **Result** column after each run. A case passes only
when the app does exactly what is expected (including the exact exception behaviour).

## 1. Login / users (T-U)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-U1 | Login with existing student ID + correct password | Returns the Student object; student menu | |
| T-U2 | Login with existing ID + wrong password | `InvalidLoginException`, message "Wrong ID or password" | |
| T-U3 | Login with ID that does not exist | `InvalidLoginException`, same message (does not reveal which part was wrong) | |
| T-U4 | Club Admin logs in | Sees student view + club admin menu items | |
| T-U5 | System Admin logs in | Sees admin menu items (approve, manage users) | |
| T-U6 | Add a 501st user | `StorageFullException` | |

## 2. Model / polymorphism (T-2)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-2a | Create Student, ClubAdmin, SystemAdmin; call `getMenuItems()` | Each returns a different, correct menu | **PASS (1 Dec 2026, smoke test)**: STUDENT/CLUB_ADMIN/SYSTEM_ADMIN each printed its own menu |
| T-2b | Create FreeEvent, PaidEvent, CompetitionEvent; call `getFeeDisplay()` | "Free", "RM15.00", competition variant | **PASS**: "Free" / "RM15.00" / "Competition - prize RM500" |
| T-2c | Call `validateRegistration()` on each event type with the same registration | Free passes; Paid without payment ref fails; Competition without team fails | **PASS**: Free accepted; Paid threw "Payment reference is required…"; Competition threw "A team name is required…" |
| T-2d | `getExtraFileField()` per type | "-", "PAID: 15.00", "COMP: 2;4;RM500" | **PASS**: exact values printed |

Extra Phase 2 checks (not in original plan, run in the same smoke test): event validation passed for a valid event; blank title rejected with clear message; overlaps() correct for same time / overlapping 2h window / different day. Collections audit: zero `ArrayList`/`HashMap`/etc. matches in src/.

## 3. Event lifecycle / permissions (T-P)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-P1 | Student tries to create an event | `UnauthorizedActionException` | |
| T-P2 | Club Admin (PEKOM) creates an event with club "PEKOM" | Event created with status PENDING | |
| T-P3 | Club Admin (PEKOM) creates an event for club "OTHER" | `UnauthorizedActionException` (club forced from profile) | |
| T-P4 | Club Admin (PEKOM) edits/deletes another club's event | `UnauthorizedActionException` | |
| T-P5 | System Admin approves a pending event | Status → APPROVED; students can now see it | |
| T-P6 | System Admin rejects an event | Status → REJECTED; students never see it | |
| T-P7 | Student lists events | Only APPROVED, non-past events appear | |
| T-P8 | Event date passes | Event appears under Past Events automatically | |
| T-P9 | Student tries to approve an event | `UnauthorizedActionException` | |

## 4. Event validation (T-V)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-V1 | Create event with blank title | `InvalidEventDataException` | |
| T-V2 | Blank venue / capacity 0 / capacity negative | `InvalidEventDataException` each time | |
| T-V3 | Date in the past (e.g. yesterday) | `InvalidEventDataException` | |
| T-V4 | Invalid date string "32/13/2026" | `InvalidEventDataException` | |
| T-V5 | Deadline after the event date | `InvalidEventDataException` | |
| T-V6 | Category not in the 7 allowed values | `InvalidEventDataException` | |

## 5. Registration rules (T-R)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-R1 | Student registers for an open event with seats | Registration saved; seats left decreases by 1; event appears on My Calendar | |
| T-R2 | Register when registrations = capacity | `EventFullException` | |
| T-R3 | Register after the deadline | `DeadlinePassedException` | |
| T-R4 | Register a second time for the same event | `DuplicateRegistrationException` | |
| T-R5 | Register for an event overlapping one already joined (same date, same time) | `EventClashException` naming the clashing event | |
| T-R6 | Paid event without payment reference | `InvalidEventDataException` ("Payment reference required") | |
| T-R7 | Paid event with payment reference | Registration confirmed; reference stored in the file | |
| T-R8 | Competition with team size below min (e.g. 1 when min 2) | `InvalidEventDataException` | |
| T-R9 | Competition with team size above max (e.g. 5 when max 4) | `InvalidEventDataException` | |
| T-R10 | Competition with valid team (size 3, name given) | Registration confirmed | |
| T-R11 | Register for a non-existent event ID | `EventNotFoundException` | |
| T-R12 | Register for a PENDING event | `UnauthorizedActionException` | |
| T-R13 | Cancel an existing registration | Removed; seats left back up; event leaves My Calendar | |
| T-R14 | Cancel a registration that does not exist | `EventNotFoundException` ("registration not found") | |
| T-R15 | 1001st registration | `StorageFullException` | |
| T-R16 | Reminder not in {none, 1h, 1d, 3d} | `InvalidEventDataException` | |
| T-R17 | Reminder "3 days" for an event in 2 hours | `InvalidEventDataException` (reminder after start) | |

## 6. Calendar (T-C)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-C1 | Student registers for 2 events on different days | Both appear on the correct month-grid days | |
| T-C2 | Click a day with events | That day's events are listed | |
| T-C3 | Upcoming list | Joined future events with countdown | |
| T-C4 | Start the app when a reminder (1 day) is due | Pop-up, e.g. "Coding Night 2.0 is tomorrow, 8 pm at DK1" | |
| T-C5 | Export calendar → open my_calendar.ics | Valid iCal text; imports into Google Calendar with correct date/time/location | |
| T-C6 | Admin changes an event's date; student opens My Calendar | Event shows on the new date (read from the event) | |
| T-C7 | Cancel a registration | Event no longer on the calendar; seats left restored | |

## 7. File I/O / persistence (T-F)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-F1 | Add a user/event/registration, close the program, restart | All three reload exactly (counts and fields) | |
| T-F2 | Manually corrupt one line in events.txt, restart | Line skipped, `InvalidFileFormatException` reported, other data loads | |
| T-F3 | Save text containing `\|` (e.g. "Talk\|Q&A") | Saved as `/`; reloads without breaking the format | |
| T-F4 | File line with type PAID | A `PaidEvent` object is created (subclass selection works) | |
| T-F5 | File line with type COMP | A `CompetitionEvent` object is created | |
| T-F6 | Delete an event, restart | It is still gone after reload | |

## 8. Search / filter / summary (T-S)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-S1 | Search "coding" | Events with matching title/description appear (approved, non-past only) | |
| T-S2 | Filter category "Workshop" | Only workshop events | |
| T-S3 | Search with no match | Empty result, friendly message (no crash) | |
| T-S4 | Seats-left display | Correct number after each register/cancel | |

## 9. AI features (T-AI)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-AI1 | Extract the plan's sample announcement ("Salam semua!! Jom join Coding Night 2.0 this Fri 12/12 8pm kat DK1 FSKTM. Free food!! Limited 60 pax je, daftar sebelum Wed ya") | Form filled: title Coding Night 2.0, 12/12/2026 20:00, DK1 FSKTM, Workshop, Free, 60, deadline 10/12, notes free food | |
| T-AI2 | AI reply with wrong number of fields (simulate) | `AIResponseException` → fallback fills what it can; admin completes manually | |
| T-AI3 | Network off / invalid key | `AIServiceException` → keyword fallback; app keeps working; no crash | |
| T-AI4 | Model name in config.txt not supported by the account | Clear error message (fix config), fallback active | |
| T-AI5 | Missing config.txt entirely | App starts in fallback mode with a notice | |
| T-AI6 | Translate an event to Malay and to Chinese | Translated text shown; names/dates/venues unchanged | |
| T-AI7 | Ask "Any free events this weekend?" with a matching event stored | Answer names only real stored events, e.g. "Coding Night 2.0 (Fri 12/12, DK1) is free; registration closes Wed 10/12" | |
| T-AI8 | Ask a question with no matching data | AI says the answer is not in the event list (no invented events) | |
| T-AI9 | Weekly summary with events in the next 7 days | 3–4 line briefing at the top of the Event Feed | |
| T-AI10 | Auto-category on a manually typed event | One of the 7 valid categories | |
| T-AI11 | Fallback categorise "pertandingan hackathon" | Competition | |

## 10. GUI end-to-end (T-G, from Phase 6)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-G1 | Full happy path: admin pastes announcement → AI fills form → admin checks + publishes → sysadmin approves → student filters, translates, registers | Event visible and registered end to end | |
| T-G2 | Every backend error shows a dialog with the exception message (no stack trace, no crash) | e.g. full event, duplicate, clash, wrong login | |
| T-G3 | Restart the app after GUI changes | Data reloads (video step 5) | |
| T-G4 | Each of the 8 screens opens and navigates back without errors | No unhandled exceptions | |
| T-G5 | Wrong login attempt in GUI | Clear message, login screen stays | |
| T-G6 | Register button twice quickly on the last seat | Exactly one registration; second attempt gets EventFullException | |

## 11. Coding-restriction self-audit (T-X)

| ID | Check | Expected | Result |
|---|---|---|---|
| T-X1 | Search all of src/ for `ArrayList`, `LinkedList`, `HashMap`, `HashSet`, `TreeMap`, `Vector` | Zero matches storing application objects (UI display lists, if permitted, must be display-only) | |
| T-X2 | Every manager store is `Type[] + int count` | Yes | |
| T-X3 | Search src/ for the API key string | Not found anywhere in code (only config.txt, which is not submitted) | |
| T-X4 | Backend imports no GUI packages | Yes | |
| T-X5 | All 13 custom exceptions are thrown somewhere AND caught somewhere | Yes (checklist for the video's error-handling section) | |

## 12. Pre-submission checklist
- All cases above pass or are consciously accepted as known issues (documented)
- Screenshot every T-G2/T-AI error case for the report's section 4
- Record the video following the plan's outline (walkthrough → demo → errors → reload)
- Zip named `G??_T2_CampusPulse` with source + data + README, no API key inside
