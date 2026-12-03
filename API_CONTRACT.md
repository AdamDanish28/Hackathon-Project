# API_CONTRACT.md — CampusPulse Web API

Phase 6A. The single contract between the HTML/CSS/JavaScript frontend
and the Java backend. Every endpoint below runs on the Java
`com.sun.net.httpserver` server (same origin as the frontend, default
`http://localhost:8080`).

## Response envelope (all endpoints)

Success (HTTP 2xx):

```json
{ "success": true, "message": "Request completed successfully", "data": null }
```

Error (4xx/5xx):

```json
{ "success": false, "errorCode": "INVALID_INPUT", "message": "A required field is missing" }
```

## HTTP status codes used

| Code | Meaning | Trigger |
|---|---|---|
| 200 | Success | successful GET/POST (login, logout, me, health) |
| 400 | Invalid input | malformed JSON, missing fields, missing CSRF header |
| 401 | Not authenticated | bad credentials, missing/expired/logged-out session |
| 403 | Forbidden | valid session but the role may not do this |
| 404 | Not found | unknown API route or unknown static file |
| 405 | Method not allowed | e.g. GET /api/auth/login |
| 409 | Business-rule conflict | custom business exceptions (full, deadline, clash...) |
| 500 | Unexpected server error | internal error (no details leaked) |
| 503 | Service unavailable | session store full |

## Authentication

- `POST /api/auth/login` sets an **HttpOnly, SameSite=Strict** cookie
  `CPSESSION` (128-bit SecureRandom token, 60-minute lifetime, server-side
  storage in a plain array + counter).
- The cookie is sent automatically by the browser; JavaScript never reads
  it, and the password is never stored or returned by the API.
- All **state-changing** endpoints require the `X-Requested-With:
  XMLHttpRequest` header (sent by our API client; cross-site forms cannot
  send it) — the CSRF defence. Endpoints without it are rejected with 400.
- Sessions are invalidated by `POST /api/auth/logout` and expire when the
  server restarts (accepted Phase 6A limitation).

---

## Implemented endpoints (Phase 6A)

### GET /api/health

| | |
|---|---|
| Purpose | Safe "is the server alive" check |
| Role required | none (public) |
| Request | no body |
| Response data | `{"userCount":6,"eventCount":9,"registrationCount":4,"activeSessions":0}` |
| Backend methods | `UserManager.getUserCount()`, `EventManager.getEventCount()`, `RegistrationManager.getRegistrationCount()`, `SessionManager.getSessionCount()` |
| Errors | 405 if method ≠ GET |

### POST /api/auth/login

| | |
|---|---|
| Purpose | Log a user in, create a session |
| Role required | none (public) |
| Request | `{"id":"S001","password":"student123"}` |
| Response data | safe profile (see below) |
| Backend methods | `UserManager.login(id, password)` (the ONLY authentication logic — nothing is duplicated), `SessionManager.createSession(user)` |
| Errors | 400 `INVALID_INPUT` (missing fields / malformed JSON / missing CSRF header), 401 `INVALID_LOGIN`, 503 `SERVICE_UNAVAILABLE` |

Response data (safe profile — password NEVER included):

```json
{ "id": "S001", "name": "Aiman Hakim", "role": "STUDENT",
  "roleDescription": "Student - browse, search, register and ask CampusPulse",
  "menuItems": ["Event Feed", "My Calendar", "Ask CampusPulse"] }
```

### POST /api/auth/logout

| | |
|---|---|
| Purpose | Invalidate the current session |
| Role required | any logged-in user (also succeeds when not logged in) |
| Request | `{}` |
| Response data | `null` |
| Backend methods | `SessionManager.removeSession(token)` |
| Errors | 405 if method ≠ POST; 400 without the CSRF header |

### GET /api/auth/me

| | |
|---|---|
| Purpose | Restore/verify the session and fetch the safe profile |
| Role required | any logged-in user |
| Request | no body (session cookie required) |
| Response data | safe profile (same shape as login) |
| Backend methods | `SessionManager.getUser(token)` |
| Errors | 401 `AUTH_REQUIRED` (no cookie / unknown token / expired / logged out), 405 if method ≠ GET |

---

## Implemented endpoints (Phase 6B, 3 Dec 2026)

All student-facing endpoints below are implemented, tested (Phase6BTest,
53 checks) and documented with their real request/response shapes.

### GET /api/events

| | |
|---|---|
| Purpose | Event feed: search + filters (APPROVED only) |
| Role required | any logged-in user |
| Query params | `q` (keyword), `category`, `when=upcoming/past` (default upcoming), `fee=free/paid` |
| Response data | JSON array of event objects: id, title, club, category, date, time, venue, feeDisplay, deadline, capacity, status, highlight, type, (description omitted; teamMin/teamMax/prize for competitions, fee for paid) |
| Backend methods | `EventManager.getUpcomingEvents/getPastEvents/searchByKeyword`, `filterByCategory` (feed re-filters the status/date-filtered set), `Student.highlightEvent` |
| Errors | 401 AUTH_REQUIRED, 405 |

### GET /api/events/{id}

| | |
|---|---|
| Purpose | One approved event's details |
| Role required | any logged-in user |
| Response data | event fields + description + `seatsLeft` + `myRegistration` (the student's own registration or null; payment/team fields are NEVER included) |
| Backend methods | `EventManager.findById`, `RegistrationManager.seatsLeft`, `getByStudent` |
| Errors | 401, 404 NOT_FOUND (unknown id OR not approved - students cannot learn pending events exist), 405 |

### POST /api/registrations

| | |
|---|---|
| Purpose | Register for an event (the full Java rule chain) |
| Role required | STUDENT (403 otherwise) |
| Request | `{"eventId","reminder","paymentRef","teamName","teamSize"}` (type-specific fields optional for other types) |
| Response data | the new registration (safe fields), HTTP 201 |
| Backend methods | `RegistrationManager.register(...)` - ALL rules run in Java: approval, past, capacity, deadline, duplicate, clash, reminder, payment/team (polymorphism). Then `FileManager.saveAll` |
| Errors | 400 INVALID_INPUT (missing eventId / malformed / CSRF), 401, 403 (non-student / not approved), 409 BUSINESS_RULE (full/deadline/duplicate/clash/payment/team/reminder), 503 |

### DELETE /api/registrations/{eventId}

| | |
|---|---|
| Purpose | Cancel the logged-in student's own registration |
| Role required | STUDENT |
| Response data | null |
| Backend methods | `RegistrationManager.cancel(user, eventId)` (ownership enforced in Java), then `FileManager.saveAll` |
| Errors | 400, 401, 403, 404 (no such own registration), 405 |

### GET /api/calendar

| | |
|---|---|
| Purpose | The student's calendar + upcoming list |
| Role required | STUDENT |
| Response data | `{registrations:[...joined with event fields], upcoming:[...+countdownDays], remindersDue}` |
| Backend methods | `RegistrationManager.getByStudent`, `getUpcomingReminders` |
| Errors | 401, 403, 405 |

### PUT /api/calendar/reminder

| | |
|---|---|
| Purpose | Change a reminder on the student's own registration |
| Role required | STUDENT |
| Request | `{"eventId","reminder":"NONE/1H/1D/3D"}` |
| Backend methods | `Registration.validateReminder(event)` (Java validates; a failed change is rolled back), `FileManager.saveAll` |
| Errors | 400, 401, 403, 404 (not registered), 409 (invalid reminder) |

### GET /api/calendar/export.ics

| | |
|---|---|
| Purpose | Download the student's calendar as iCalendar |
| Role required | STUDENT |
| Response | `text/calendar` file download (NOT JSON) |
| Backend methods | `FileManager.exportICS(studentId, tempFile, em, rm)` (the existing tested implementation) |
| Errors | 401, 403, 405 |

### GET /api/me/profile

| | |
|---|---|
| Purpose | Safe profile (id, name, role, roleDescription, interests for students) |
| Role required | any logged-in user (password NEVER included) |
| Errors | 401, 405 |

### GET /api/me/dashboard

| | |
|---|---|
| Purpose | Student statistics |
| Role required | STUDENT |
| Response data | `{registeredCount, upcomingCount, myCategories{}, campusCategories{}}` |
| Backend methods | computed in Java over the arrays; `EventManager.countByCategory` |
| Errors | 401, 403, 405 |

### POST /api/ai/translate

| | |
|---|---|
| Purpose | Translate an approved event's text (English/Malay/Chinese) |
| Role required | any logged-in user |
| Request | `{"eventId","language"}` |
| Response data | `{eventId, language, text, fromFallback}` |
| Backend methods | `AIAssistant.translateWithFallback` (never throws; caches per event+language server-side) |
| Notes | runs on the dedicated AI thread; the language list comes from `AIAssistant.LANGUAGES` |
| Errors | 400, 401, 404 (unknown/unapproved event), 405 |

### POST /api/ai/ask

| | |
|---|---|
| Purpose | Ask CampusPulse chatbot |
| Role required | any logged-in user |
| Request | `{"question"}` |
| Response data | `{answer, fromFallback}` |
| Backend methods | `EventManager.getChatbotContext(question, today)` (Java selects the authorised APPROVED events), `AIAssistant.askCampusPulseWithFallback` with the session's server-side chat history (capped at 10, plain arrays) |
| Errors | 400, 401, 405 |

### GET /api/ai/weekly-summary

| | |
|---|---|
| Purpose | Weekly briefing for the Event Feed |
| Role required | any logged-in user |
| Response data | `{text, fromFallback, cached}` |
| Backend methods | `EventManager.getEventsNext7Days(today)`, `AIAssistant.weeklySummaryWithFallback`; result cached 10 minutes server-side so page re-renders do not spend API credits |
| Errors | 401, 405 |

---

## Proposed endpoints (NOT implemented — Phase 6C/6D)

Status: PROPOSED. Club Admin and System Admin screens come next.
(The former Phase 6A student proposals — events, registrations,
calendar, translate, ask, weekly summary — are all IMPLEMENTED now,
see the sections above.)

All follow the same envelope, cookie session and CSRF-header rules.
Role names match `User.getRole()`: STUDENT, CLUB_ADMIN, SYSTEM_ADMIN.

| Method & path | Purpose | Role | Backend method (existing) | Status |
|---|---|---|---|---|
| POST /api/events | Create event (from AI draft or form) | CLUB_ADMIN | `EventManager.createEvent(user, event)` | PROPOSED |
| PUT /api/events/{id} | Edit own club's event | CLUB_ADMIN | `EventManager.updateEvent(user, event)` | PROPOSED |
| DELETE /api/events/{id} | Delete own club's event | CLUB_ADMIN | `EventManager.deleteEvent(id)` | PROPOSED |
| GET /api/my-events | Own club's events | CLUB_ADMIN | `EventManager.getByClub(club)` | PROPOSED |
| GET /api/events/{id}/registrations | Registration list for own event | CLUB_ADMIN | `RegistrationManager.getByEvent(id)` | PROPOSED |
| GET /api/admin/pending | Pending events queue | SYSTEM_ADMIN | `EventManager.getPendingEvents()` | PROPOSED |
| POST /api/admin/events/{id}/approve | Approve event | SYSTEM_ADMIN | `EventManager.setStatus(user, id, APPROVED)` | PROPOSED |
| POST /api/admin/events/{id}/reject | Reject event | SYSTEM_ADMIN | `EventManager.setStatus(user, id, REJECTED)` | PROPOSED |
| GET /api/admin/users | User management list | SYSTEM_ADMIN | `UserManager.getUsers()` | PROPOSED |
| DELETE /api/admin/users/{id} | Delete user | SYSTEM_ADMIN | `UserManager.deleteUser(user, id)` | PROPOSED |
| POST /api/ai/extract | AI announcement → event draft | CLUB_ADMIN | `AIAssistant.extractAnnouncementWithFallback(text)` | PROPOSED |
| POST /api/ai/categorise | AI category suggestion | CLUB_ADMIN | `AIAssistant.categoriseWithFallback(title, desc)` | PROPOSED |
| POST /api/ai/translate | Translation | any | `AIAssistant.translateWithFallback(text, lang)` | PROPOSED |
| POST /api/ai/ask | Ask CampusPulse chatbot | STUDENT | `AIAssistant.askCampusPulseWithFallback(question, events)` | PROPOSED |
| GET /api/ai/weekly-summary | Weekly summary | any | `AIAssistant.weeklySummaryWithFallback(events)` | PROPOSED |
| GET /api/stats/dashboard | Dashboard statistics | SYSTEM_ADMIN | counts over manager arrays | PROPOSED |

Notes for implementation (Phase 6B+):

- AI endpoints are slow (up to ~100 s). The server must not block its
  single request thread for ordinary traffic while an AI call runs;
  Phase 6B should either run AI calls on a second dedicated executor
  thread (state is read-only during AI calls) or document queuing.
- `registration`/`event` mutations must call `FileManager.saveAll(...)`
  after success, as the console app does today.
- The ics export writes a file; the endpoint should stream it as a
  download with `Content-Type: text/calendar`.

## Error codes

`INVALID_INPUT`, `INVALID_LOGIN`, `AUTH_REQUIRED`, `FORBIDDEN`,
`NOT_FOUND`, `METHOD_NOT_ALLOWED`, `BUSINESS_RULE`, `SERVER_ERROR`,
`SERVICE_UNAVAILABLE`, plus future feature-specific codes (documented
when added).
