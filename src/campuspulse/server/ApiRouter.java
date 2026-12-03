package campuspulse.server;

import java.io.IOException;

import com.sun.net.httpserver.HttpExchange;

import campuspulse.exception.CampusPulseException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.InvalidFileFormatException;
import campuspulse.exception.InvalidLoginException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.exception.StorageFullException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Routes /api/* requests to the existing Java backend managers and
 * converts their results and custom exceptions into the standard
 * JSON response envelope with correct HTTP status codes.
 *
 * Phase 6A implements: GET /api/health, POST /api/auth/login,
 * POST /api/auth/logout, GET /api/auth/me. Future endpoints are
 * documented in API_CONTRACT.md (proposed, not implemented).
 *
 * Sessions travel in a "CPSESSION" HttpOnly cookie. State-changing
 * endpoints (login/logout here) require a X-Requested-With header,
 * which blocks cross-site form posts (CSRF defence).
 */
public class ApiRouter {

    public static final String COOKIE_NAME = "CPSESSION";

    private final CampusPulseServer server;
    private final UserManager userManager;
    private final EventManager eventManager;
    private final RegistrationManager registrationManager;
    private final FileManager fileManager;
    private final SessionManager sessionManager;

    public ApiRouter(CampusPulseServer server, UserManager userManager,
            EventManager eventManager, RegistrationManager registrationManager,
            FileManager fileManager, SessionManager sessionManager) {
        this.server = server;
        this.userManager = userManager;
        this.eventManager = eventManager;
        this.registrationManager = registrationManager;
        this.fileManager = fileManager;
        this.sessionManager = sessionManager;
    }

    /** Entry point for every /api/ request. */
    public void handleApi(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();

        try {
            if (path.equals("/api/health")) {
                handleHealth(exchange, method);
            } else if (path.equals("/api/auth/login")) {
                handleLogin(exchange, method);
            } else if (path.equals("/api/auth/logout")) {
                handleLogout(exchange, method);
            } else if (path.equals("/api/auth/me")) {
                handleMe(exchange, method);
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
        } catch (InvalidEventDataException | StorageFullException e) {
            // input rule violations and storage limits -> 409 conflict
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        } catch (CampusPulseException e) {
            // any other known business error -> 409
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        }
        // an unexpected RuntimeException is caught by the server's
        // top-level handler and becomes a safe 500 with no details
    }

    // =================================================================
    // GET /api/health
    // =================================================================

    private void handleHealth(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/health"));
            return;
        }
        // safe data only: counts of currently loaded records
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
    // POST /api/auth/login
    // =================================================================

    private void handleLogin(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/login"));
            return;
        }
        requireXhr(exchange);   // CSRF defence for state-changing requests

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
            // session store full - treat as temporarily unavailable
            CampusPulseServer.sendJson(exchange, 503, JsonUtil.error(
                    "SERVICE_UNAVAILABLE",
                    "Too many sessions, please try again later"));
            return;
        }

        // HttpOnly + SameSite cookie (Path=/ so every route can send it)
        exchange.getResponseHeaders().add("Set-Cookie", COOKIE_NAME + "=" + token
                + "; Path=/; HttpOnly; SameSite=Strict; Max-Age="
                + SessionManager.SESSION_LIFETIME_MINUTES * 60);

        String data = safeProfile(user);
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Login successful", data));
    }

    // =================================================================
    // POST /api/auth/logout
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
        // clear the cookie whether or not it was valid
        exchange.getResponseHeaders().add("Set-Cookie", COOKIE_NAME
                + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0");
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Logged out", null));
    }

    // =================================================================
    // GET /api/auth/me
    // =================================================================

    private void handleMe(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/auth/me"));
            return;
        }
        String token = getSessionToken(exchange);
        User user = token == null ? null : sessionManager.getUser(token);
        if (user == null) {
            // no session / expired session / logged out
            CampusPulseServer.sendJson(exchange, 401, JsonUtil.error(
                    "AUTH_REQUIRED", "Please log in to continue"));
            return;
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Session valid", safeProfile(user)));
    }

    // =================================================================
    // helpers
    // =================================================================

    /**
     * Builds the SAFE public profile object. NEVER includes the
     * password (the User model has no other secrets).
     */
    private String safeProfile(User user) {
        String[] keys = { "id", "name", "role", "roleDescription", "menuItems" };
        String[] values = new String[5];
        values[0] = JsonUtil.quoted(user.getId());
        values[1] = JsonUtil.quoted(user.getName());
        values[2] = JsonUtil.quoted(user.getRole());
        values[3] = JsonUtil.quoted(user.getRoleDescription());
        // menuItems: JSON array of quoted strings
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

    /**
     * Extracts the CPSESSION token from the Cookie header. Returns
     * null when no cookie header or no CPSESSION cookie is present.
     */
    private String getSessionToken(HttpExchange exchange) {
        String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");
        if (cookieHeader == null) {
            return null;
        }
        // cookies are "name=value" separated by "; "
        String[] parts = cookieHeader.split(";");
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i].trim();
            if (part.startsWith(COOKIE_NAME + "=")) {
                return part.substring(COOKIE_NAME.length() + 1);
            }
        }
        return null;
    }

    /**
     * State-changing endpoints require the X-Requested-With header,
     * which the CampusPulse frontend always sends and a cross-site
     * form post cannot send. This is the CSRF defence.
     */
    private void requireXhr(HttpExchange exchange)
            throws InvalidFileFormatException {
        String value = exchange.getRequestHeaders().getFirst("X-Requested-With");
        if (value == null || !value.equals("XMLHttpRequest")) {
            throw new InvalidFileFormatException(
                    "Missing X-Requested-With header (possible cross-site request)");
        }
    }

}
