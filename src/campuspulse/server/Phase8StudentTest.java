package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.Event;
import campuspulse.storage.FileManager;

/**
 * Phase 8 integration tests: the Student UI backend extensions.
 *
 * Covers: student event requests (submit + list + ownership +
 * persistence + admin visibility), the new Community / Social
 * category, end-time persistence, and the feed when=week|all
 * filters. Follows the Phase6/Phase7 test patterns (isolated temp
 * data, real server, no AI calls).
 *
 * Run: java -cp out campuspulse.server.Phase8StudentTest
 */
public class Phase8StudentTest {

    private static int checkNumber = 0;
    private static int passed = 0;
    private static int failed = 0;

    private static final HttpClient client = HttpClient.newHttpClient();
    private static final LocalDate TODAY = LocalDate.now();

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 8 student feature tests "
                + "(requests, categories, end time, filters)");
        System.out.println("=================================================");

        Path temp = Files.createTempDirectory("campuspulse-phase8-");
        Path dataDir = temp.resolve("data");
        Path frontendDir = temp.resolve("frontend");
        Files.createDirectories(dataDir);
        Files.createDirectories(frontendDir);
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Test Student|pass123|coding\r\n"
                + "STU|S002|Second Student|pass456|sports\r\n"
                + "CLUB|C001|Test Admin|club123|PEKOM\r\n"
                + "SYS|A001|Test Sys|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"),
                // one approved event 12 days out (upcoming, NOT this week)
                "FREE|E001|Long Run Event|PEKOM|" + TODAY.plusDays(12)
                + "|20:00|DK1|Workshop|60|" + TODAY.plusDays(10)
                + "|APPROVED|-|desc\r\n"
                // one approved event 3 days out (this week)
                + "FREE|E002|This Week Event|PEKOM|" + TODAY.plusDays(3)
                + "|18:00|DK2|Workshop|60|" + TODAY.plusDays(2)
                + "|APPROVED|-|desc\r\n"
                // one past event
                + "FREE|E003|Past Event|PEKOM|" + TODAY.minusDays(5)
                + "|10:00|DK3|Workshop|60|" + TODAY.minusDays(6)
                + "|APPROVED|-|desc\r\n");
        Files.writeString(dataDir.resolve("registrations.txt"), "");
        Files.writeString(frontendDir.resolve("index.html"), "<!DOCTYPE html>");

        int port = 8096;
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
        String student = loginCookie(base, "S001", "pass123");
        String student2 = loginCookie(base, "S002", "pass456");
        String admin = loginCookie(base, "A001", "admin123");

        try {
            // ============ 1. requests endpoint basics ============
            test("GET /api/me/requests works for a student",
                    send("GET", base + "/api/me/requests", null, xhr, student)
                            .statusCode() == 200);
            test("club admin cannot submit a request (403)",
                    send("POST", base + "/api/me/requests",
                            requestJson("Admin Try", "Workshop"),
                            xhr, loginCookie(base, "C001", "club123"))
                            .statusCode() == 403);
            test("request submission without CSRF rejected",
                    send("POST", base + "/api/me/requests",
                            requestJson("No CSRF", "Workshop"),
                            null, student).statusCode() == 400);
            test("requests require login (401)",
                    send("GET", base + "/api/me/requests", null, xhr, null)
                            .statusCode() == 401);

            // ============ 2. validation rules ============
            test("missing title rejected with 400",
                    send("POST", base + "/api/me/requests",
                            requestJson("", "Workshop"), xhr, student)
                            .statusCode() == 400);
            test("invalid category rejected with 409",
                    send("POST", base + "/api/me/requests",
                            requestJson("Bad Cat", "Party"), xhr, student)
                            .statusCode() == 409);
            test("past date rejected with 409 (Java rule)",
                    send("POST", base + "/api/me/requests",
                            requestJson("Past Event", "Workshop",
                                    TODAY.minusDays(1), 40), xhr, student)
                            .statusCode() == 409);
            test("capacity 0 rejected with 409",
                    send("POST", base + "/api/me/requests",
                            requestJson("Zero Cap", "Workshop",
                                    TODAY.plusDays(10), 0), xhr, student)
                            .statusCode() == 409);

            // ============ 3. successful submission ============
            HttpResponse<String> submitted = send("POST",
                    base + "/api/me/requests",
                    fullRequestJson("UM Indie Study Jam", "Community / Social",
                            TODAY.plusDays(14), 40, "19:30", "21:30",
                            "DK5", "Peer coding night"),
                    xhr, student);
            test("student request submitted (201, PENDING)",
                    submitted.statusCode() == 201
                            && submitted.body().contains("\"status\":\"PENDING\""));
            test("request gets an E-id (E004)",
                    submitted.body().contains("\"id\":\"E004\""));
            test("request records the submitter (S001)",
                    submitted.body().contains("\"submitterId\":\"S001\""));
            test("club is forced to INDEPENDENT",
                    submitted.body().contains("\"club\":\"INDEPENDENT\""));
            test("end time stored and returned",
                    submitted.body().contains("\"endTime\":\"21:30\""));

            // submit a second one from the other student
            send("POST", base + "/api/me/requests",
                    fullRequestJson("Lake Clean-Up", "Community / Social",
                            TODAY.plusDays(20), 25, "08:30", null,
                            "Tasik Varsiti", "Community drive"),
                    xhr, student2);

            // ============ 4. ownership + visibility ============
            HttpResponse<String> myReqs = send("GET",
                    base + "/api/me/requests", null, xhr, student);
            test("my requests list only MY submissions",
                    myReqs.body().contains("UM Indie Study Jam")
                            && !myReqs.body().contains("Lake Clean-Up"));
            HttpResponse<String> otherReqs = send("GET",
                    base + "/api/me/requests", null, xhr, student2);
            test("second student sees only their own request",
                    otherReqs.body().contains("Lake Clean-Up")
                            && !otherReqs.body().contains("UM Indie Study Jam"));

            // pending requests are invisible in the student feed
            HttpResponse<String> feed = send("GET",
                    base + "/api/events?when=all", null, xhr, student);
            test("pending requests never appear in the event feed",
                    !feed.body().contains("UM Indie Study Jam")
                            && !feed.body().contains("Lake Clean-Up"));

            // ============ 5. admin sees the request + approves ============
            HttpResponse<String> pending = send("GET",
                    base + "/api/admin/pending", null, xhr, admin);
            test("admin pending queue includes independent requests",
                    pending.body().contains("UM Indie Study Jam"));
            test("pending queue names the student submitter",
                    pending.body().contains("Test Student")
                            && pending.body().contains("independent request"));

            HttpResponse<String> approve = send("PUT",
                    base + "/api/admin/events/E004",
                    "{\"status\":\"APPROVED\"}", xhr, admin);
            test("admin can approve the student request (200)",
                    approve.statusCode() == 200);

            HttpResponse<String> feedAfter = send("GET",
                    base + "/api/events?when=all", null, xhr, student);
            test("approved request now visible in the feed",
                    feedAfter.body().contains("UM Indie Study Jam"));

            // ============ 6. dashboard extensions ============
            HttpResponse<String> dash = send("GET",
                    base + "/api/me/dashboard", null, xhr, student);
            test("dashboard includes requestCounts",
                    dash.body().contains("\"requestCounts\""));
            test("dashboard includes nextEvent",
                    dash.body().contains("\"nextEvent\""));
            test("dashboard includes upcomingEvents list",
                    dash.body().contains("\"upcomingEvents\""));

            // ============ 7. feed filters ============
            HttpResponse<String> week = send("GET",
                    base + "/api/events?when=week", null, xhr, student);
            test("when=week returns only the 7-day window event",
                    week.body().contains("This Week Event")
                            && !week.body().contains("Long Run Event"));
            HttpResponse<String> all = send("GET",
                    base + "/api/events?when=all", null, xhr, student);
            test("when=all includes past and long-run events",
                    all.body().contains("Past Event")
                            && all.body().contains("Long Run Event"));

            // ============ 8. persistence ============
            test("request with end time + submitter survives a reload",
                    persistenceCheck(dataDir));
        } finally {
            server.stop();
            deleteFolder(temp);
        }

        System.out.println("=================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 8 STUDENT TESTS PASSED");
        } else {
            System.out.println("PHASE 8 STUDENT TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // helpers
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-8-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-8-" + checkNumber + " " + name);
        }
    }

    private static String loginCookie(String base, String id, String password)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"" + id + "\",\"password\":\"" + password + "\"}",
                "XMLHttpRequest", null);
        return r.headers().firstValue("Set-Cookie").orElse("").split(";")[0];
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

    private static String requestJson(String title, String category) {
        return fullRequestJson(title, category, TODAY.plusDays(10), 40,
                "19:30", null, "DK5", "desc");
    }

    private static String requestJson(String title, String category,
            LocalDate date, int capacity) {
        return fullRequestJson(title, category, date, capacity,
                "19:30", null, "DK5", "desc");
    }

    private static String fullRequestJson(String title, String category,
            LocalDate date, int capacity, String time, String endTime,
            String venue, String description) {
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"title\":\"").append(title).append("\"");
        sb.append(",\"category\":\"").append(category).append("\"");
        sb.append(",\"date\":\"").append(date).append("\"");
        sb.append(",\"capacity\":\"").append(capacity).append("\"");
        sb.append(",\"time\":\"").append(time).append("\"");
        if (endTime != null) {
            sb.append(",\"endTime\":\"").append(endTime).append("\"");
        }
        sb.append(",\"venue\":\"").append(venue).append("\"");
        sb.append(",\"description\":\"").append(description).append("\"");
        sb.append("}");
        return sb.toString();
    }

    /** Reloads events.txt through the real loader and checks fields. */
    private static boolean persistenceCheck(Path dataDir) throws IOException {
        String text = Files.readString(dataDir.resolve("events.txt"));
        if (!text.contains("|19:30|") || !text.contains("21:30")) {
            return false;   // end time not saved
        }
        if (!text.contains("S001")) {
            return false;   // submitter not saved
        }
        UserManager um = new UserManager();
        EventManager em = new EventManager();
        FileManager fm = new FileManager(dataDir.toString());
        try {
            fm.loadAll(um, em, new RegistrationManager());
        } catch (IOException e) {
            return false;
        }
        if (fm.hasLoadReport()) {
            return false;
        }
        Event e = em.findById("E004");
        return e != null
                && "21:30".equals(String.valueOf(e.getEndTime()))
                && "S001".equals(e.getSubmitterId())
                && e.getStatus().equals(Event.STATUS_APPROVED)
                && e.getCategory().equals("Community / Social");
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
