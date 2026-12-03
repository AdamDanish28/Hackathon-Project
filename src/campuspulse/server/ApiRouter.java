package campuspulse.server;

import java.io.IOException;
import java.time.LocalDate;

import com.sun.net.httpserver.HttpExchange;

import campuspulse.ai.AIAssistant;
import campuspulse.exception.CampusPulseException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.InvalidFileFormatException;
import campuspulse.exception.InvalidLoginException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.exception.StorageFullException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.CompetitionEvent;
import campuspulse.model.Event;
import campuspulse.model.PaidEvent;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Routes /api/* requests to the existing Java backend managers and
 * converts their results and custom exceptions into the standard
 * JSON response envelope with correct HTTP status codes.
 *
 * Phase 6A endpoints: GET /api/health, POST /api/auth/login,
 * POST /api/auth/logout, GET /api/auth/me.
 *
 * Phase 6B student endpoints:
 *   GET    /api/events                    search/filter (APPROVED only)
 *   GET    /api/events/{id}               one approved event + seats
 *   POST   /api/registrations             register (rule chain in Java)
 *   DELETE /api/registrations/{eventId}   cancel own registration
 *   GET    /api/calendar                  my calendar + upcoming
 *   PUT    /api/calendar/reminder         change a reminder
 *   GET    /api/calendar/export.ics       iCalendar download
 *   GET    /api/me/profile                safe student profile
 *   GET    /api/me/dashboard              student statistics
 *   POST   /api/ai/translate              translate event text
 *   POST   /api/ai/ask                    Ask CampusPulse chatbot
 *   GET    /api/ai/weekly-summary         Event Feed summary
 *
 * ALL business rules live in the managers - this class only reads
 * parameters, calls one backend method, and formats the answer.
 *
 * Sessions travel in a "CPSESSION" HttpOnly cookie. State-changing
 * endpoints require the X-Requested-With header (CSRF defence).
 */
public class ApiRouter {

    public static final String COOKIE_NAME = "CPSESSION";

    private final CampusPulseServer server;
    private final UserManager userManager;
    private final EventManager eventManager;
    private final RegistrationManager registrationManager;
    private final FileManager fileManager;
    private final SessionManager sessionManager;
    private final AIAssistant aiAssistant;

    public ApiRouter(CampusPulseServer server, UserManager userManager,
            EventManager eventManager, RegistrationManager registrationManager,
            FileManager fileManager, SessionManager sessionManager,
            AIAssistant aiAssistant) {
        this.server = server;
        this.userManager = userManager;
        this.eventManager = eventManager;
        this.registrationManager = registrationManager;
        this.fileManager = fileManager;
        this.sessionManager = sessionManager;
        this.aiAssistant = aiAssistant;
    }

    /** Entry point for every /api/ request. */
    public void handleApi(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();

        try {
            // ---- Phase 6A endpoints ----
            if (path.equals("/api/health")) {
                handleHealth(exchange, method);
            } else if (path.equals("/api/auth/login")) {
                handleLogin(exchange, method);
            } else if (path.equals("/api/auth/logout")) {
                handleLogout(exchange, method);
            } else if (path.equals("/api/auth/me")) {
                handleMe(exchange, method);

            // ---- Phase 6B: events ----
            } else if (path.equals("/api/events")) {
                handleEventFeed(exchange, method);
            } else if (path.startsWith("/api/events/")
                    && path.length() > "/api/events/".length()) {
                handleEventDetails(exchange, method,
                        path.substring("/api/events/".length()));

            // ---- Phase 6B: registrations ----
            } else if (path.equals("/api/registrations")) {
                handleRegister(exchange, method);
            } else if (path.startsWith("/api/registrations/")
                    && path.length() > "/api/registrations/".length()) {
                handleCancel(exchange, method,
                        path.substring("/api/registrations/".length()));

            // ---- Phase 6B: calendar ----
            } else if (path.equals("/api/calendar")) {
                handleCalendar(exchange, method);
            } else if (path.equals("/api/calendar/reminder")) {
                handleSetReminder(exchange, method);
            } else if (path.equals("/api/calendar/export.ics")) {
                handleExportIcs(exchange, method);

            // ---- Phase 6B: profile / dashboard ----
            } else if (path.equals("/api/me/profile")) {
                handleProfile(exchange, method);
            } else if (path.equals("/api/me/dashboard")) {
                handleDashboard(exchange, method);

            // ---- Phase 6B: AI (slow calls: run on the AI thread) ----
            } else if (path.equals("/api/ai/translate")
                    || path.equals("/api/ai/ask")
                    || path.equals("/api/ai/weekly-summary")) {
                runOnAiThread(exchange, path, method);

            } else {
                CampusPulseServer.sendJson(exchange, 404, JsonUtil.error(
                        "NOT_FOUND", "Unknown API endpoint: " + path));
            }
        } catch (InvalidFileFormatException e) {
            // malformed JSON or malformed input -> 400
            CampusPulseServer.sendJson(exchange, 400, JsonUtil.error(
                    "INVALID_INPUT", e.getMessage()));
        } catch (InvalidLoginException e) {
            CampusPulseServer.sendJson(exchange, 401, JsonUtil.error(
                    "INVALID_LOGIN", e.getMessage()));
        } catch (UnauthorizedActionException e) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", e.getMessage()));
        } catch (EventNotFoundException e) {
            // "not found" is genuinely 404 (unknown/pending events)
            CampusPulseServer.sendJson(exchange, 404, JsonUtil.error(
                    "NOT_FOUND", e.getMessage()));
        } catch (InvalidEventDataException | StorageFullException e) {
            // input rule violations and storage limits -> 409 conflict
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        } catch (CampusPulseException e) {
            // any other known business error (full/deadline/dup/clash) -> 409
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        }
        // an unexpected RuntimeException is caught by the server's
        // top-level handler and becomes a safe 500 with no details
    }

    /**
     * Runs an AI request on the dedicated AI executor so a slow AI
     * call (~100 s) never blocks the ordinary single-thread request
     * queue. The AI wrappers only READ the event arrays, so running
     * them in parallel with ordinary requests is safe.
     */
    private void runOnAiThread(HttpExchange exchange, String path, String method) {
        server.runAiTask(() -> {
            try {
                if (path.equals("/api/ai/translate")) {
                    handleTranslate(exchange, method);
                } else if (path.equals("/api/ai/ask")) {
                    handleAsk(exchange, method);
                } else {
                    handleWeeklySummary(exchange, method);
                }
            } catch (Exception e) {
                try {
                    CampusPulseServer.sendJson(exchange, 500, JsonUtil.error(
                            "SERVER_ERROR", "An unexpected server error occurred"));
                } catch (Exception ignored) {
                    // response already sent
                }
            }
        });
    }

    /**
     * Returns the logged-in user or sends 401 and returns null. Every
     * protected endpoint starts with this call, so authentication is
     * always enforced server-side.
     */
    private User requireUser(HttpExchange exchange) throws IOException {
        String token = getSessionToken(exchange);
        User user = token == null ? null : sessionManager.getUser(token);
        if (user == null) {
            CampusPulseServer.sendJson(exchange, 401, JsonUtil.error(
                    "AUTH_REQUIRED", "Please log in to continue"));
        }
        return user;
    }

    /**
     * Rejects non-students with 403 (FORBIDDEN). Returns the Student,
     * or null after sending the error.
     */
    private Student requireStudent(HttpExchange exchange, User user)
            throws IOException {
        if (!(user instanceof Student)) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", "This action is only available to students"));
            return null;
        }
        return (Student) user;
    }

    // =================================================================
    // GET /api/health (Phase 6A, unchanged)
    // =================================================================

    private void handleHealth(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/health"));
            return;
        }
        String data = JsonUtil.object(
                new String[] { "userCount", "eventCount", "registrationCount",
                        "activeSessions" },
                new String[] {
                        String.valueOf(userManager.getUserCount()),
                        String.valueOf(eventManager.getEventCount()),
                        String.valueOf(registrationManager.getRegistrationCount()),
                        String.valueOf(sessionManager.getSessionCount()) });
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Server is running", data));
    }

    // =================================================================
    // POST /api/auth/login (Phase 6A, unchanged)
    // =================================================================

    private void handleLogin(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/login"));
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String id = JsonUtil.getValue(fields, "id");
        String password = JsonUtil.getValue(fields, "password");
        if (id == null || password == null || id.trim().isEmpty()
                || password.isEmpty()) {
            throw new InvalidFileFormatException(
                    "Both 'id' and 'password' are required");
        }

        // existing backend logic - no duplicated authentication
        User user = userManager.login(id.trim(), password);

        String token = sessionManager.createSession(user);
        if (token == null) {
            CampusPulseServer.sendJson(exchange, 503, JsonUtil.error(
                    "SERVICE_UNAVAILABLE",
                    "Too many sessions, please try again later"));
            return;
        }

        exchange.getResponseHeaders().add("Set-Cookie", COOKIE_NAME + "=" + token
                + "; Path=/; HttpOnly; SameSite=Strict; Max-Age="
                + SessionManager.SESSION_LIFETIME_MINUTES * 60);

        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Login successful", safeProfile(user)));
    }

    // =================================================================
    // POST /api/auth/logout (Phase 6A, unchanged)
    // =================================================================

    private void handleLogout(HttpExchange exchange, String method)
            throws IOException, InvalidFileFormatException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/logout"));
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String token = getSessionToken(exchange);
        if (token != null) {
            sessionManager.removeSession(token);
        }
        exchange.getResponseHeaders().add("Set-Cookie", COOKIE_NAME
                + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0");
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Logged out", null));
    }

    // =================================================================
    // GET /api/auth/me (Phase 6A, unchanged)
    // =================================================================

    private void handleMe(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/auth/me"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Session valid", safeProfile(user)));
    }

    // =================================================================
    // GET /api/events  (search + filters, APPROVED only)
    // =================================================================

    /**
     * Query parameters (all optional, combinable):
     *   q         keyword (title/description/venue/category)
     *   category  one of the 7 categories
     *   when      "upcoming" (default) or "past"
     *   fee       "free" or "paid"
     *
     * Only APPROVED events can ever be returned because the manager
     * methods filter by status - the router never bypasses that.
     */
    private void handleEventFeed(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/events"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String q = getQueryParam(query, "q");
        String category = getQueryParam(query, "category");
        String when = getQueryParam(query, "when");
        String fee = getQueryParam(query, "fee");

        LocalDate today = LocalDate.now();
        Event[] base;
        if ("past".equalsIgnoreCase(when)) {
            base = eventManager.getPastEvents(today);
        } else {
            base = eventManager.getUpcomingEvents(today);
        }

        // keyword search reuses the backend search, then intersects
        // with the status/date filter by ID comparison (plain loops)
        if (q != null && !q.trim().isEmpty()) {
            Event[] matches = eventManager.searchByKeyword(q.trim());
            base = intersect(base, matches);
        }
        if (category != null && !category.trim().isEmpty()) {
            base = filterArrayByCategory(base, category.trim());
        }
        if ("free".equalsIgnoreCase(fee)) {
            base = filterArrayByFee(base, false);
        } else if ("paid".equalsIgnoreCase(fee)) {
            base = filterArrayByFee(base, true);
        }

        // the student's interest highlight flag (from the backend rule)
        Student student = (user instanceof Student) ? (Student) user : null;

        String[] items = new String[base.length];
        for (int i = 0; i < base.length; i++) {
            boolean highlight = student != null && student.highlightEvent(base[i]);
            items[i] = eventJson(base[i], highlight, false);
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Events loaded", jsonArray(items)));
    }

    // =================================================================
    // GET /api/events/{id}
    // =================================================================

    /**
     * One event's details plus seats and (for students) their own
     * registration. PENDING/REJECTED events return 404 - students
     * must not even learn they exist.
     */
    private void handleEventDetails(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/events/{id}"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Event event = eventManager.findById(id);
        if (event == null || !event.getStatus().equals(Event.STATUS_APPROVED)) {
            // not found OR not approved: same answer either way
            throw new EventNotFoundException("No event with ID " + id);
        }

        int seats = registrationManager.seatsLeft(eventManager, event);
        String data;
        if (user instanceof Student) {
            Student student = (Student) user;
            Registration reg = findMyRegistration(student.getId(), id);
            data = rebuildObject(eventJson(event, student.highlightEvent(event),
                    true), seats, registrationJson(reg, null));
        } else {
            data = rebuildObject(eventJson(event, false, true), seats, "null");
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Event loaded", data));
    }

    /** Wraps an event JSON object with seatsLeft + myRegistration fields. */
    private String rebuildObject(String eventJson, int seatsLeft, String myReg) {
        // eventJson is "{...}" - insert before the final closing brace
        return eventJson.substring(0, eventJson.length() - 1)
                + ",\"seatsLeft\":" + seatsLeft
                + ",\"myRegistration\":" + myReg + "}";
    }

    private Registration findMyRegistration(String studentId, String eventId) {
        Registration[] mine = registrationManager.getByStudent(studentId);
        for (int i = 0; i < mine.length; i++) {
            if (mine[i].getEventId().equals(eventId)) {
                return mine[i];
            }
        }
        return null;
    }

    // =================================================================
    // POST /api/registrations
    // =================================================================

    /**
     * Body: {"eventId":"E001","reminder":"1D",
     *        "paymentRef":"PAY-123","teamName":"Team X","teamSize":4}
     * Fields not needed by the event type are ignored by the backend
     * rule chain; everything is validated IN JAVA. Failed attempts
     * never store anything.
     */
    private void handleRegister(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/registrations"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        String reminder = orDefault(JsonUtil.getValue(fields, "reminder"), "NONE");
        String paymentRef = orDefault(JsonUtil.getValue(fields, "paymentRef"), "-");
        String teamName = orDefault(JsonUtil.getValue(fields, "teamName"), "-");
        int teamSize = 0;
        String sizeText = JsonUtil.getValue(fields, "teamSize");
        if (sizeText != null) {
            try {
                teamSize = Integer.parseInt(sizeText.trim());
            } catch (NumberFormatException e) {
                teamSize = 0;
            }
        }

        // ALL rules run inside the backend (status, seats, deadline,
        // duplicate, clash, reminder, payment/team via polymorphism)
        Registration reg = registrationManager.register(user, eventManager,
                eventId.trim(), reminder, paymentRef, teamName, teamSize);

        saveAll(exchange);

        CampusPulseServer.sendJson(exchange, 201, JsonUtil.success(
                "Registration successful", registrationJson(reg, null)));
    }

    // =================================================================
    // DELETE /api/registrations/{eventId}
    // =================================================================

    /** Cancels the logged-in student's own registration (Java check). */
    private void handleCancel(HttpExchange exchange, String method, String eventId)
            throws IOException, CampusPulseException {
        if (!method.equals("DELETE")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED",
                    "Use DELETE for /api/registrations/{eventId}"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        // the backend method only matches THIS student's registration
        registrationManager.cancel(user, eventId.trim());
        saveAll(exchange);

        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Registration cancelled", null));
    }

    // =================================================================
    // GET /api/calendar
    // =================================================================

    /**
     * The student's calendar: every own registration joined with its
     * event, plus the upcoming list with countdown days.
     */
    private void handleCalendar(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/calendar"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        LocalDate today = LocalDate.now();
        Registration[] regs = registrationManager.getByStudent(student.getId());

        // one calendar entry per registration (event data joined in)
        String[] entries = new String[regs.length];
        String[] upcoming = new String[regs.length];
        int upcomingCount = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            String entry = registrationJson(regs[i], e);
            entries[i] = entry;
            if (e != null && !e.isPast(today)) {
                long days = java.time.temporal.ChronoUnit.DAYS.between(
                        today, e.getDate());
                upcoming[upcomingCount] = rebuildEntryWith(entry,
                        "\"countdownDays\":" + days + ",\"isUpcoming\":true");
                upcomingCount++;
            }
        }
        String[] upcomingTrimmed = new String[upcomingCount];
        for (int i = 0; i < upcomingCount; i++) {
            upcomingTrimmed[i] = upcoming[i];
        }

        String data = "{"
                + "\"registrations\":" + jsonArray(entries) + ","
                + "\"upcoming\":" + jsonArray(upcomingTrimmed) + ","
                + "\"remindersDue\":" + registrationManager
                        .getUpcomingReminders(student.getId(), today,
                                eventManager).length
                + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Calendar loaded", data));
    }

    /** Adds extra fields to a registration JSON object. */
    private String rebuildEntryWith(String entryJson, String extraFields) {
        return entryJson.substring(0, entryJson.length() - 1)
                + "," + extraFields + "}";
    }

    // =================================================================
    // PUT /api/calendar/reminder
    // =================================================================

    /**
     * Body: {"eventId":"E001","reminder":"1D"}
     * The new reminder must pass Registration.validateReminder(event)
     * (in Java) before it is stored.
     */
    private void handleSetReminder(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT for /api/calendar/reminder"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        String reminder = JsonUtil.getValue(fields, "reminder");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        if (reminder == null || reminder.trim().isEmpty()) {
            throw new InvalidFileFormatException("'reminder' is required");
        }

        // find the student's own registration (Java-side ownership check)
        Registration reg = findMyRegistration(student.getId(), eventId.trim());
        if (reg == null) {
            throw new EventNotFoundException("You are not registered for event "
                    + eventId);
        }
        Event event = eventManager.findById(eventId.trim());
        if (event == null) {
            throw new EventNotFoundException("No event with ID " + eventId);
        }

        String oldReminder = reg.getReminder();
        reg.setReminder(reminder.trim().toUpperCase());
        try {
            // validation happens in the model (BUSINESS_RULES §6)
            reg.validateReminder(event);
        } catch (InvalidEventDataException e) {
            // failed change never persists: restore, then rethrow
            reg.setReminder(oldReminder);
            throw e;
        }
        saveAll(exchange);

        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Reminder updated", registrationJson(reg, event)));
    }

    // =================================================================
    // GET /api/calendar/export.ics
    // =================================================================

    /**
     * Streams the student's own registrations as a valid iCalendar
     * file (built by FileManager.exportICS - the existing tested
     * implementation). Not JSON: a file download.
     */
    private void handleExportIcs(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/calendar/export.ics"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        // write to a temp file with the existing backend method, then
        // stream it back and delete it
        java.nio.file.Path temp = java.nio.file.Files.createTempFile(
                "campuspulse-cal-", ".ics");
        try {
            fileManager.exportICS(student.getId(), temp.toString(), eventManager,
                    registrationManager);
            byte[] bytes = java.nio.file.Files.readAllBytes(temp);
            exchange.getResponseHeaders().set("Content-Type",
                    "text/calendar; charset=utf-8");
            exchange.getResponseHeaders().set("Content-Disposition",
                    "attachment; filename=\"campuspulse-calendar.ics\"");
            exchange.sendResponseHeaders(200, bytes.length);
            try (java.io.OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        } finally {
            java.nio.file.Files.deleteIfExists(temp);
        }
    }

    // =================================================================
    // GET /api/me/profile
    // =================================================================

    /** Safe profile: name, id, role, interests. No password. */
    private void handleProfile(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/me/profile"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        String[] keys = { "id", "name", "role", "roleDescription" };
        String[] values = {
                JsonUtil.quoted(user.getId()),
                JsonUtil.quoted(user.getName()),
                JsonUtil.quoted(user.getRole()),
                JsonUtil.quoted(user.getRoleDescription()) };
        if (user instanceof Student) {
            String[] k2 = new String[5];
            String[] v2 = new String[5];
            for (int i = 0; i < 4; i++) {
                k2[i] = keys[i];
                v2[i] = values[i];
            }
            k2[4] = "interests";
            v2[4] = JsonUtil.quoted(((Student) user).getInterests());
            keys = k2;
            values = v2;
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Profile loaded", JsonUtil.object(keys, values)));
    }

    // =================================================================
    // GET /api/me/dashboard
    // =================================================================

    /**
     * Student statistics, all computed in Java over the real arrays:
     * registered count, upcoming count, categories of joined events,
     * and APPROVED events per category (campus-wide).
     */
    private void handleDashboard(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/me/dashboard"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        LocalDate today = LocalDate.now();
        Registration[] regs = registrationManager.getByStudent(student.getId());
        int upcoming = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            if (e != null && !e.isPast(today)) {
                upcoming++;
            }
        }

        // my categories (plain counting loops)
        String[] catKeys = new String[Event.CATEGORIES.length];
        String[] catVals = new String[Event.CATEGORIES.length];
        for (int c = 0; c < Event.CATEGORIES.length; c++) {
            catKeys[c] = Event.CATEGORIES[c];
            int count = 0;
            for (int i = 0; i < regs.length; i++) {
                Event e = eventManager.findById(regs[i].getEventId());
                if (e != null && e.getCategory().equalsIgnoreCase(
                        Event.CATEGORIES[c])) {
                    count++;
                }
            }
            catVals[c] = String.valueOf(count);
        }

        // campus-wide APPROVED counts per category (backend helper)
        int[] campusCounts = eventManager.countByCategory();
        String[] campusVals = new String[campusCounts.length];
        for (int i = 0; i < campusCounts.length; i++) {
            campusVals[i] = String.valueOf(campusCounts[i]);
        }

        String data = "{"
                + "\"registeredCount\":" + regs.length + ","
                + "\"upcomingCount\":" + upcoming + ","
                + "\"myCategories\":" + JsonUtil.object(catKeys, catVals) + ","
                + "\"campusCategories\":" + JsonUtil.object(
                        Event.CATEGORIES, campusVals)
                + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Dashboard loaded", data));
    }

    // =================================================================
    // POST /api/ai/translate
    // =================================================================

    /**
     * Body: {"eventId":"E001","language":"Malay"}
     * Translates the APPROVED event's text with the existing
     * translateWithFallback (never throws). The AI only ever runs
     * server-side; the reply text is escaped in the JSON response.
     */
    private void handleTranslate(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/ai/translate"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        String language = JsonUtil.getValue(fields, "language");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        if (language == null || language.trim().isEmpty()) {
            throw new InvalidFileFormatException("'language' is required");
        }

        Event event = eventManager.findById(eventId.trim());
        if (event == null || !event.getStatus().equals(Event.STATUS_APPROVED)) {
            throw new EventNotFoundException("No event with ID " + eventId);
        }

        String eventText = "Title: " + event.getTitle() + "\n"
                + "Description: " + event.getDescription() + "\n"
                + "Venue: " + event.getVenue() + "\n"
                + "Date: " + event.getDate() + " " + event.getTime() + "\n"
                + "Register by: " + event.getDeadline();

        // never throws: falls back to the original text with a notice
        String translation = aiAssistant.translateWithFallback(eventText,
                language.trim());

        boolean isFallback = translation.startsWith("[Translation is temporarily");
        String data = "{"
                + "\"eventId\":" + JsonUtil.quoted(event.getId()) + ","
                + "\"language\":" + JsonUtil.quoted(language.trim()) + ","
                + "\"text\":" + JsonUtil.quoted(translation) + ","
                + "\"fromFallback\":" + isFallback + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Translation ready", data));
    }

    // =================================================================
    // POST /api/ai/ask
    // =================================================================

    /**
     * Body: {"question":"Are there free workshops this week?"}
     * The chatbot context (which events the AI may see) is selected
     * IN JAVA by EventManager.getChatbotContext - the browser never
     * chooses the data. Chat history is kept per session server-side
     * (plain arrays, capped like AIAssistant.MAX_CHAT_HISTORY).
     */
    private void handleAsk(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/ai/ask"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String question = JsonUtil.getValue(fields, "question");
        if (question == null || question.trim().isEmpty()) {
            throw new InvalidFileFormatException("'question' is required");
        }

        // server-side chat history per session (plain arrays, capped)
        String token = getSessionToken(exchange);
        String[] historyUser = sessionManager.getChatHistoryUser(token);
        String[] historyAssistant = sessionManager.getChatHistoryAssistant(token);

        // ONLY the backend decides which events the AI may see
        Event[] context = eventManager.getChatbotContext(question.trim(),
                LocalDate.now());

        String answer = aiAssistant.askCampusPulseWithFallback(question.trim(),
                context, historyUser, historyAssistant);

        sessionManager.appendChatHistory(token, question.trim(), answer);

        boolean isFallback = answer.startsWith("(AI chatbot is temporarily");
        String data = "{"
                + "\"answer\":" + JsonUtil.quoted(answer) + ","
                + "\"fromFallback\":" + isFallback + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Answer ready", data));
    }

    // =================================================================
    // GET /api/ai/weekly-summary
    // =================================================================

    /**
     * Weekly summary for the Event Feed. The events are selected in
     * Java (approved, next 7 days). A cached summary is returned when
     * it is younger than AI_CACHE_MINUTES, so re-rendering the feed
     * does not trigger a new AI request.
     */
    private void handleWeeklySummary(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/ai/weekly-summary"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }

        // cache check (per server, shared - it is the same data for
        // everyone: approved events of the next 7 days)
        long now = System.currentTimeMillis();
        boolean cacheValid = weeklySummaryCacheText != null
                && (now - weeklySummaryCacheAt) < AI_CACHE_MINUTES * 60L * 1000L;
        if (cacheValid) {
            String data = "{"
                    + "\"text\":" + JsonUtil.quoted(weeklySummaryCacheText) + ","
                    + "\"fromFallback\":" + weeklySummaryCacheIsFallback + ","
                    + "\"cached\":true}";
            CampusPulseServer.sendJson(exchange, 200,
                    JsonUtil.success("Weekly summary (cached)", data));
            return;
        }

        Event[] next7 = eventManager.getEventsNext7Days(LocalDate.now());
        String text = aiAssistant.weeklySummaryWithFallback(next7);
        weeklySummaryCacheText = text;
        weeklySummaryCacheAt = now;
        weeklySummaryCacheIsFallback =
                text.startsWith("(AI summary unavailable");

        String data = "{"
                + "\"text\":" + JsonUtil.quoted(text) + ","
                + "\"fromFallback\":" + weeklySummaryCacheIsFallback + ","
                + "\"cached\":false}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Weekly summary ready", data));
    }

    /** Weekly summary cache (plain variables - no Collections). */
    private String weeklySummaryCacheText = null;
    private long weeklySummaryCacheAt = 0;
    private boolean weeklySummaryCacheIsFallback = false;
    private static final long AI_CACHE_MINUTES = 10;

    /**
     * TEST-ONLY: clears the weekly-summary cache so the next request
     * really calls the AI again (used by Phase6BTest).
     */
    public void resetWeeklySummaryCacheForTest() {
        weeklySummaryCacheText = null;
        weeklySummaryCacheAt = 0;
        weeklySummaryCacheIsFallback = false;
    }

    // =================================================================
    // shared JSON builders (all output is escaped by JsonUtil)
    // =================================================================

    /** Serialises an event for the browser (safe fields only). */
    private String eventJson(Event e, boolean highlight, boolean withDescription) {
        // count the final fields first (plain counting, no Collections)
        int n = 12 + (withDescription ? 1 : 0);
        if (e instanceof CompetitionEvent) {
            n += 4;   // type, teamMin, teamMax, prize
        } else if (e instanceof PaidEvent) {
            n += 2;   // type, fee
        } else {
            n += 1;   // type
        }
        String[] keys = new String[n];
        String[] values = new String[n];
        int i = 0;
        keys[i] = "id";           values[i] = JsonUtil.quoted(e.getId());           i++;
        keys[i] = "title";         values[i] = JsonUtil.quoted(e.getTitle());         i++;
        keys[i] = "club";          values[i] = JsonUtil.quoted(e.getClub());          i++;
        keys[i] = "category";      values[i] = JsonUtil.quoted(e.getCategory());      i++;
        keys[i] = "date";          values[i] = JsonUtil.quoted(String.valueOf(e.getDate())); i++;
        keys[i] = "time";          values[i] = JsonUtil.quoted(String.valueOf(e.getTime())); i++;
        keys[i] = "venue";         values[i] = JsonUtil.quoted(e.getVenue());         i++;
        keys[i] = "feeDisplay";    values[i] = JsonUtil.quoted(e.getFeeDisplay());    i++;
        keys[i] = "deadline";      values[i] = JsonUtil.quoted(String.valueOf(e.getDeadline())); i++;
        keys[i] = "capacity";      values[i] = String.valueOf(e.getCapacity());      i++;
        keys[i] = "status";        values[i] = JsonUtil.quoted(e.getStatus());        i++;
        keys[i] = "highlight";     values[i] = String.valueOf(highlight);             i++;
        if (withDescription) {
            keys[i] = "description"; values[i] = JsonUtil.quoted(e.getDescription()); i++;
        }
        // type-specific extras (help the register dialog)
        if (e instanceof CompetitionEvent) {
            CompetitionEvent comp = (CompetitionEvent) e;
            keys[i] = "type";    values[i] = JsonUtil.quoted("COMPETITION"); i++;
            keys[i] = "teamMin"; values[i] = String.valueOf(comp.getTeamMin()); i++;
            keys[i] = "teamMax"; values[i] = String.valueOf(comp.getTeamMax()); i++;
            keys[i] = "prize";   values[i] = JsonUtil.quoted(comp.getPrize());
        } else if (e instanceof PaidEvent) {
            PaidEvent paid = (PaidEvent) e;
            keys[i] = "type"; values[i] = JsonUtil.quoted("PAID"); i++;
            keys[i] = "fee";  values[i] = String.valueOf(paid.getFee());
        } else {
            keys[i] = "type"; values[i] = JsonUtil.quoted("FREE");
        }
        return JsonUtil.object(keys, values);
    }

    /**
     * Serialises a registration. NOTE: paymentRef, teamName and
     * teamSize are PRIVATE data - they are never sent to the browser.
     */
    private String registrationJson(Registration r, Event e) {
        if (r == null) {
            return "null";
        }
        String[] keys = { "regId", "eventId", "studentId", "reminder",
                "registeredOn" };
        String[] values = {
                JsonUtil.quoted(r.getRegId()),
                JsonUtil.quoted(r.getEventId()),
                JsonUtil.quoted(r.getStudentId()),
                JsonUtil.quoted(r.getReminder()),
                JsonUtil.quoted(String.valueOf(r.getDate())) };
        String json = JsonUtil.object(keys, values);
        if (e != null) {
            json = rebuildEntryWith(json,
                    "\"title\":" + JsonUtil.quoted(e.getTitle())
                    + ",\"category\":" + JsonUtil.quoted(e.getCategory())
                    + ",\"eventDate\":" + JsonUtil.quoted(String.valueOf(e.getDate()))
                    + ",\"eventTime\":" + JsonUtil.quoted(String.valueOf(e.getTime()))
                    + ",\"venue\":" + JsonUtil.quoted(e.getVenue())
                    + ",\"feeDisplay\":" + JsonUtil.quoted(e.getFeeDisplay()));
        }
        return json;
    }

    /** JSON array from an array of ready-made JSON strings. */
    private String jsonArray(String[] items) {
        StringBuilder sb = new StringBuilder();
        sb.append('[');
        for (int i = 0; i < items.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(items[i]);
        }
        sb.append(']');
        return sb.toString();
    }

    // ----- array helpers (plain loops, no Collections) -----

    /** Events present in BOTH arrays (same ID). */
    private Event[] intersect(Event[] a, Event[] b) {
        int count = 0;
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < b.length; j++) {
                if (a[i].getId().equals(b[j].getId())) {
                    count++;
                    break;
                }
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < b.length; j++) {
                if (a[i].getId().equals(b[j].getId())) {
                    result[pos] = a[i];
                    pos++;
                    break;
                }
            }
        }
        return result;
    }

    /** Keeps only events of one category (case-insensitive). */
    private Event[] filterArrayByCategory(Event[] list, String category) {
        int count = 0;
        for (int i = 0; i < list.length; i++) {
            if (list[i].getCategory().equalsIgnoreCase(category)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < list.length; i++) {
            if (list[i].getCategory().equalsIgnoreCase(category)) {
                result[pos] = list[i];
                pos++;
            }
        }
        return result;
    }

    /** Keeps free (or paid) events by event type. */
    private Event[] filterArrayByFee(Event[] list, boolean paid) {
        int count = 0;
        for (int i = 0; i < list.length; i++) {
            if (isPaidType(list[i]) == paid) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < list.length; i++) {
            if (isPaidType(list[i]) == paid) {
                result[pos] = list[i];
                pos++;
            }
        }
        return result;
    }

    private boolean isPaidType(Event e) {
        return e instanceof PaidEvent;
    }

    // ----- query-string helper (URL-decoded, first match wins) -----

    private String getQueryParam(String rawQuery, String name) {
        if (rawQuery == null || rawQuery.isEmpty()) {
            return null;
        }
        String[] pairs = rawQuery.split("&");
        for (int i = 0; i < pairs.length; i++) {
            String[] kv = pairs[i].split("=", 2);
            String key = urlDecode(kv[0]);
            if (key.equals(name)) {
                if (kv.length < 2) {
                    return "";
                }
                return urlDecode(kv[1]);
            }
        }
        return null;
    }

    private String urlDecode(String s) {
        if (s == null) {
            return null;
        }
        try {
            return java.net.URLDecoder.decode(s, java.nio.charset.StandardCharsets.UTF_8.name());
        } catch (java.io.UnsupportedEncodingException | IllegalArgumentException e) {
            return s;   // undecodable: use the raw value
        }
    }

    private String orDefault(String value, String fallback) {
        return (value == null || value.trim().isEmpty()) ? fallback : value;
    }

    // =================================================================
    // Phase 6A helpers (unchanged)
    // =================================================================

    /** Builds the SAFE public profile. NEVER includes the password. */
    private String safeProfile(User user) {
        String[] keys = { "id", "name", "role", "roleDescription", "menuItems" };
        String[] values = new String[5];
        values[0] = JsonUtil.quoted(user.getId());
        values[1] = JsonUtil.quoted(user.getName());
        values[2] = JsonUtil.quoted(user.getRole());
        values[3] = JsonUtil.quoted(user.getRoleDescription());
        String[] items = user.getMenuItems();
        StringBuilder menu = new StringBuilder("[");
        for (int i = 0; i < items.length; i++) {
            if (i > 0) {
                menu.append(',');
            }
            menu.append(JsonUtil.quoted(items[i]));
        }
        menu.append(']');
        values[4] = menu.toString();
        return JsonUtil.object(keys, values);
    }

    private String getSessionToken(HttpExchange exchange) {
        String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");
        if (cookieHeader == null) {
            return null;
        }
        String[] parts = cookieHeader.split(";");
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i].trim();
            if (part.startsWith(COOKIE_NAME + "=")) {
                return part.substring(COOKIE_NAME.length() + 1);
            }
        }
        return null;
    }

    private void requireXhr(HttpExchange exchange)
            throws InvalidFileFormatException {
        String value = exchange.getRequestHeaders().getFirst("X-Requested-With");
        if (value == null || !value.equals("XMLHttpRequest")) {
            throw new InvalidFileFormatException(
                    "Missing X-Requested-With header (possible cross-site request)");
        }
    }

    /** Saves all data after a successful mutation (console app pattern). */
    private void saveAll(HttpExchange exchange) throws IOException {
        try {
            fileManager.saveAll(userManager, eventManager, registrationManager);
        } catch (IOException e) {
            CampusPulseServer.sendJson(exchange, 500, JsonUtil.error(
                    "PERSISTENCE_ERROR",
                    "The change was made but could not be saved to disk"));
            throw e;
        }
    }
}
