package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;

import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Phase 7 integration tests: the new login-page features.
 *
 * Covers email login (login by UM email instead of user ID) and
 * self-service account creation (POST /api/auth/register), plus the
 * persistence of the new email field through users.txt.
 *
 * Runs a real CampusPulseServer on an isolated temp data folder, the
 * same way Phase6ATest does (no AI calls are made).
 *
 * Run: java -cp out campuspulse.server.Phase7LoginTest
 */
public class Phase7LoginTest {

    private static int checkNumber = 0;
    private static int passed = 0;
    private static int failed = 0;

    private static final HttpClient client = HttpClient.newHttpClient();

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 7 login page tests (email login + register)");
        System.out.println("===============================================");

        // ---- isolated test environment ----
        Path temp = Files.createTempDirectory("campuspulse-phase7-");
        Path dataDir = temp.resolve("data");
        Path frontendDir = temp.resolve("frontend");
        Files.createDirectories(dataDir);
        Files.createDirectories(frontendDir);
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Test Student|pass123|coding\r\n"
                + "STU|S002|Email Student|pass456|sports|tester@siswa.um.edu.my\r\n"
                + "CLUB|C001|Test Admin|club123|PEKOM\r\n"
                + "SYS|A001|Test Sys|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"), "");
        Files.writeString(dataDir.resolve("registrations.txt"), "");
        // copy the real login page script so the static-serving check
        // tests the actual file the browser will load
        Path loginJsDir = frontendDir.resolve("js").resolve("pages");
        Files.createDirectories(loginJsDir);
        Files.copy(Path.of("frontend/js/pages/login.js"),
                loginJsDir.resolve("login.js"));

        int port = 8093;   // distinct from the other phase tests
        CampusPulseServer server = new CampusPulseServer(
                dataDir.toString(), frontendDir.toString());
        try {
            server.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;
        String xhr = "XMLHttpRequest";

        try {
            // ================= 1. email login =================
            test("login with a UM email works",
                    emailLoginWorks(base, xhr));
            test("email login is case-insensitive (input + stored)",
                    emailLoginCaseInsensitive(base, xhr));
            test("login with an unknown email fails like a wrong ID",
                    unknownEmailFails(base, xhr));
            test("login with wrong email password still 401 INVALID_LOGIN",
                    emailWrongPassword(base, xhr));
            test("user without an email cannot log in by someone else's email",
                    noEmailNoMatch(base, xhr));
            test("plain ID login still works (backwards compatible)",
                    idLoginStillWorks(base, xhr));

            // ================= 2. register endpoint =================
            test("register rejects GET with 405",
                    send("GET", base + "/api/auth/register", null, xhr, null)
                            .statusCode() == 405);
            test("register without X-Requested-With rejected (CSRF)",
                    csrfRejectedRegister(base));
            test("register with missing fields rejected with 400",
                    missingRegisterFields(base, xhr));
            test("register with a non-UM email rejected with 409",
                    nonUmEmailRejected(base, xhr));
            test("register with a short password rejected with 409",
                    shortPasswordRejected(base, xhr));
            test("register with an already-used email rejected with 409",
                    duplicateEmailRejected(base, xhr));
            test("register with an unknown role rejected with 409",
                    badRoleRejected(base, xhr));

            HttpResponse<String> registered =
                    registerStudent(base, xhr, "New Student",
                            "newstudent@siswa.um.edu.my", "secret99");
            test("student registration succeeds (200, role STUDENT)",
                    registered.statusCode() == 200
                            && registered.body().contains("\"role\":\"STUDENT\""));
            test("registration returns the generated user ID (S003)",
                    registered.body().contains("\"id\":\"S003\""));
            test("student registration clears the session cookie",
                    registered.headers().firstValue("Set-Cookie").orElse("")
                            .contains("Max-Age=0"));
            test("student registration requires explicit sign-in",
                    !newSessionWorks(base, registered));

            HttpResponse<String> clubReg = registerClubAdmin(base, xhr,
                    "Robotics Admin", "robotics@um.edu.my", "clubpass1");
            test("club admin registration succeeds with role CLUB_ADMIN",
                    clubReg.statusCode() == 200
                            && clubReg.body().contains("\"role\":\"CLUB_ADMIN\""));
            test("club admin gets a C-prefixed ID (C002)",
                    clubReg.body().contains("\"id\":\"C002\""));

            test("duplicate email after registration rejected",
                    duplicateAfterRegister(base, xhr));

            // ================= 3. persistence =================
            test("email is saved to users.txt and survives a reload",
                    emailPersists(dataDir, base, xhr));
            test("old 5-field users.txt lines still load (back-compat)",
                    oldFileFormatStillLoads());

            // ================= 4. login page statics =================
            test("login page JS is served to the browser",
                    get(base + "/js/pages/login.js", null).statusCode() == 200);
            test("register endpoint is not listed before auth (/api/health ok)",
                    get(base + "/api/health", null).statusCode() == 200);
        } finally {
            server.stop();
            deleteFolder(temp);
        }

        System.out.println("===============================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 7 LOGIN TESTS PASSED");
        } else {
            System.out.println("PHASE 7 LOGIN TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // helpers (same style as Phase6ATest)
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-7-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-7-" + checkNumber + " " + name);
        }
    }

    private static HttpResponse<String> get(String url, String cookie)
            throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).GET();
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> send(String method, String url,
            String body, String xhr, String cookie) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .method(method, HttpRequest.BodyPublishers.ofString(
                        body == null ? "" : body));
        if (xhr != null) {
            b.header("X-Requested-With", xhr);
        }
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        b.header("Content-Type", "application/json");
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    // =================================================================
    // email login checks
    // =================================================================

    private static boolean emailLoginWorks(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"tester@siswa.um.edu.my\",\"password\":\"pass456\"}",
                xhr, null);
        return r.statusCode() == 200 && r.body().contains("S002")
                && r.body().contains("Email Student");
    }

    private static boolean emailLoginCaseInsensitive(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"Tester@SISWA.UM.EDU.MY\",\"password\":\"pass456\"}",
                xhr, null);
        return r.statusCode() == 200 && r.body().contains("S002");
    }

    private static boolean unknownEmailFails(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"ghost@siswa.um.edu.my\",\"password\":\"whatever\"}",
                xhr, null);
        return r.statusCode() == 401 && r.body().contains("INVALID_LOGIN");
    }

    private static boolean emailWrongPassword(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"tester@siswa.um.edu.my\",\"password\":\"WRONG\"}",
                xhr, null);
        return r.statusCode() == 401 && r.body().contains("INVALID_LOGIN");
    }

    private static boolean noEmailNoMatch(String base, String xhr)
            throws Exception {
        // S001 has no email stored; logging in with S002's email must
        // still only ever match S002
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"tester@siswa.um.edu.my\",\"password\":\"pass123\"}",
                xhr, null);
        return r.statusCode() == 401;
    }

    private static boolean idLoginStillWorks(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}", xhr, null);
        return r.statusCode() == 200 && r.body().contains("Test Student");
    }

    // =================================================================
    // register checks
    // =================================================================

    private static boolean csrfRejectedRegister(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"X\",\"email\":\"x@um.edu.my\",\"password\":\"123456\"}",
                null, null);
        return r.statusCode() == 400;
    }

    private static boolean missingRegisterFields(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Only Name\"}", xhr, null);
        return r.statusCode() == 400 && r.body().contains("INVALID_INPUT");
    }

    private static boolean nonUmEmailRejected(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Gmail User\",\"email\":\"user@gmail.com\","
                        + "\"password\":\"123456\",\"role\":\"STUDENT\"}",
                xhr, null);
        return r.statusCode() == 409 && r.body().contains("BUSINESS_RULE");
    }

    private static boolean shortPasswordRejected(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Short Pw\",\"email\":\"shortpw@siswa.um.edu.my\","
                        + "\"password\":\"123\",\"role\":\"STUDENT\"}",
                xhr, null);
        return r.statusCode() == 409 && r.body().contains("Password");
    }

    private static boolean duplicateEmailRejected(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Copy Cat\",\"email\":\"tester@siswa.um.edu.my\","
                        + "\"password\":\"123456\",\"role\":\"STUDENT\"}",
                xhr, null);
        return r.statusCode() == 409 && r.body().contains("already exists");
    }

    private static boolean badRoleRejected(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Root\",\"email\":\"root@um.edu.my\","
                        + "\"password\":\"123456\",\"role\":\"SYSTEM_ADMIN\"}",
                xhr, null);
        return r.statusCode() == 409
                && r.body().contains("Student or Club Admin");
    }

    private static HttpResponse<String> registerStudent(String base, String xhr,
            String name, String email, String password) throws Exception {
        return send("POST", base + "/api/auth/register",
                "{\"name\":\"" + name + "\",\"email\":\"" + email
                        + "\",\"password\":\"" + password
                        + "\",\"role\":\"STUDENT\"}",
                xhr, null);
    }

    private static HttpResponse<String> registerClubAdmin(String base,
            String xhr, String name, String email, String password)
            throws Exception {
        return send("POST", base + "/api/auth/register",
                "{\"name\":\"" + name + "\",\"email\":\"" + email
                        + "\",\"password\":\"" + password
                        + "\",\"role\":\"CLUB_ADMIN\"}",
                xhr, null);
    }

    private static boolean newSessionWorks(String base,
            HttpResponse<String> registerResponse) throws Exception {
        String cookie = registerResponse.headers()
                .firstValue("Set-Cookie").orElse("").split(";")[0];
        if (cookie.isEmpty()) {
            return false;
        }
        HttpResponse<String> me = get(base + "/api/auth/me", cookie);
        return me.statusCode() == 200
                && me.body().contains("newstudent@siswa.um.edu.my");
    }

    private static boolean duplicateAfterRegister(String base, String xhr)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/register",
                "{\"name\":\"Again\",\"email\":\"newstudent@siswa.um.edu.my\","
                        + "\"password\":\"123456\",\"role\":\"STUDENT\"}",
                xhr, null);
        return r.statusCode() == 409;
    }

    // =================================================================
    // persistence checks
    // =================================================================

    /**
     * Reads users.txt from the test data folder: the two accounts
     * created through the API must appear there WITH their emails
     * (6th field), and a full reload must log in by email again.
     */
    private static boolean emailPersists(Path dataDir, String base, String xhr)
            throws Exception {
        String text = Files.readString(dataDir.resolve("users.txt"));
        if (!text.contains("STU|S003|New Student|secret99|-|newstudent@siswa.um.edu.my")) {
            return false;
        }
        if (!text.contains("CLUB|C002|Robotics Admin|clubpass1|ROBOTICS|robotics@um.edu.my")) {
            return false;
        }
        // reload through the real loader and log in by email
        UserManager um = new UserManager();
        FileManager fm = new FileManager(dataDir.toString());
        fm.loadAll(um, new EventManager(), new RegistrationManager());
        User found = um.findByEmail("newstudent@siswa.um.edu.my");
        return found != null && "S003".equals(found.getId())
                && "STUDENT".equals(found.getRole())
                && !fm.hasLoadReport();
    }

    /** A pre-Phase-7 5-field users.txt line must load with no email. */
    private static boolean oldFileFormatStillLoads() throws IOException {
        Path temp = Files.createTempDirectory("campuspulse-oldfmt-");
        try {
            Path data = temp.resolve("data");
            Files.createDirectories(data);
            Files.writeString(data.resolve("users.txt"),
                    "STU|S001|Old Format|pass|coding\r\n");
            Files.writeString(data.resolve("events.txt"), "");
            Files.writeString(data.resolve("registrations.txt"), "");
            UserManager um = new UserManager();
            FileManager fm = new FileManager(data.toString());
            fm.loadAll(um, new EventManager(), new RegistrationManager());
            User u = um.findById("S001");
            return u != null && u.getEmail().isEmpty() && !fm.hasLoadReport();
        } finally {
            deleteFolder(temp);
        }
    }

    /** Deletes the temporary test folder (best effort). */
    private static void deleteFolder(Path folder) {
        try {
            Files.walk(folder)
                    .sorted(java.util.Comparator.reverseOrder())
                    .forEach(p -> {
                        try {
                            Files.delete(p);
                        } catch (IOException e) {
                            // best effort
                        }
                    });
        } catch (IOException e) {
            // best effort
        }
    }
}
