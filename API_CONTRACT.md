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

## Proposed endpoints (NOT implemented in Phase 6A — status: PROPOSED)

All follow the same envelope, cookie session and CSRF-header rules.
Role names match `User.getRole()`: STUDENT, CLUB_ADMIN, SYSTEM_ADMIN.

| Method & path | Purpose | Role | Backend method (existing) | Status |
|---|---|---|---|---|
| GET /api/events | Event feed (approved, upcoming, sorted) | any | `EventManager.getUpcomingEvents(date)` | PROPOSED |
| GET /api/events/{id} | Event details + seats left | any | `EventManager.findById`, `RegistrationManager.seatsLeft` | PROPOSED |
| GET /api/events?search=&category= | Search & filtering | any | `EventManager.searchByTitle`, `filterByCategory` | PROPOSED |
| POST /api/registrations | Register for an event | STUDENT | `RegistrationManager.register(user, em, eventId, reminder, payment, team, size)` | PROPOSED |
| DELETE /api/registrations/{regId} | Cancel a registration | STUDENT | `RegistrationManager.cancel(...)` | PROPOSED |
| GET /api/calendar | My registrations / calendar view | STUDENT | `RegistrationManager.getByStudent(id)` | PROPOSED |
| GET /api/calendar/reminders | Upcoming reminders | STUDENT | `RegistrationManager.getUpcomingReminders(id, today, em)` | PROPOSED |
| GET /api/calendar/export.ics | Calendar export (iCal) | STUDENT | `FileManager.exportICS(studentId, path, em, rm)` | PROPOSED |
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
