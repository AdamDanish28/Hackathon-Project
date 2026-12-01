package campuspulse;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.CampusPulseException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.ClubAdmin;
import campuspulse.model.CompetitionEvent;
import campuspulse.model.Event;
import campuspulse.model.FreeEvent;
import campuspulse.model.PaidEvent;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.SystemAdmin;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Phase 4 test driver (temporary - removed before submission).
 * Runs the T-F (file I/O / persistence) cases from TEST_PLAN.md in
 * an ISOLATED temporary folder, so real project data is never
 * touched. Every check prints PASS or FAIL with a final summary.
 */
public class Phase4Test {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) throws IOException {
        System.out.println("CampusPulse Phase 4 file I/O tests");
        System.out.println("==================================");

        // isolated test folder (fresh every run)
        Path testDir = Files.createTempDirectory("campuspulse-phase4-");
        String folder = testDir.toString();

        testSaveAndReload(folder);          // T-F1, T-F4, T-F5 (subclasses, restart)
        testBrokenLines(folder);            // T-F2
        testPipeSanitization(folder);       // T-F3
        testFailedOperationNoCorruption(folder);
        testDeleteAndCancelPersistence(folder);   // T-F6, consistency
        testIdGenerationAfterLoad(folder);  // no ID conflicts
        testICalExport(folder);             // T-C5 (backend part)

        System.out.println("==================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        System.out.println("Test folder used: " + folder);
        if (failed > 0) {
            System.out.println("PHASE 4 TESTS FAILED");
        } else {
            System.out.println("ALL PHASE 4 TESTS PASSED");
        }
    }

    // ---------------------------------------------------------------
    // Sample data (fictional, future dates, demo credentials)
    // ---------------------------------------------------------------

    private static void fillSampleData(UserManager um, EventManager em,
            RegistrationManager rm) throws CampusPulseException {
        um.addUser(new Student("S001", "Aiman Hakim", "student123", "coding,sports"));
        um.addUser(new Student("S002", "Nurul Iman", "student456", "volunteering"));
        um.addUser(new ClubAdmin("C001", "PEKOM Admin", "club123", "PEKOM"));
        um.addUser(new SystemAdmin("A001", "Sys Admin", "admin123"));

        User admin = um.findById("C001");
        User sysAdmin = um.findById("A001");

        Event e1 = new FreeEvent("E001", "Coding Night 2.0", "PEKOM", "DK1 FSKTM",
                "Workshop", LocalDate.of(2027, 1, 15), LocalTime.of(20, 0), 60,
                LocalDate.of(2027, 1, 10), Event.STATUS_APPROVED, "Free food provided");
        Event e2 = new PaidEvent("E002", "Career Talk: Tech Jobs", "PEKOM", "BK1",
                "Career", LocalDate.of(2027, 1, 20), LocalTime.of(14, 0), 100,
                LocalDate.of(2027, 1, 18), Event.STATUS_APPROVED, "RM15 entry", 15.00);
        Event e3 = new CompetitionEvent("E003", "AI Hackathon", "PEKOM", "Makmal 1",
                "Competition", LocalDate.of(2027, 2, 1), LocalTime.of(9, 0), 20,
                LocalDate.of(2027, 1, 25), Event.STATUS_PENDING, "Team hackathon",
                2, 4, "RM500");

        em.addLoadedEvent(e1);
        em.addLoadedEvent(e2);
        em.addLoadedEvent(e3);
        em.setStatus(sysAdmin, "E001", Event.STATUS_APPROVED);
        em.setStatus(sysAdmin, "E002", Event.STATUS_APPROVED);
        // E003 stays PENDING

        // one free registration + one paid registration with payment ref
        rm.register(um.findById("S001"), em, "E001",
                Registration.REMINDER_1D, "-", "-", 0);
        rm.register(um.findById("S002"), em, "E002",
                Registration.REMINDER_NONE, "PAY-789", "-", 0);
    }

    // ---------------------------------------------------------------
    // T-F1: save, reload, everything identical (restart survival)
    // ---------------------------------------------------------------

    private static void testSaveAndReload(String folder) throws IOException {
        System.out.println("--- Save and reload (restart survival) ---");
        try {
            // first "run" of the app
            UserManager um1 = new UserManager();
            EventManager em1 = new EventManager();
            RegistrationManager rm1 = new RegistrationManager();
            fillSampleData(um1, em1, rm1);
            FileManager fm1 = new FileManager(folder);
            fm1.saveAll(um1, em1, rm1);

            // "restart": brand-new managers, load from files
            UserManager um2 = new UserManager();
            EventManager em2 = new EventManager();
            RegistrationManager rm2 = new RegistrationManager();
            FileManager fm2 = new FileManager(folder);
            fm2.loadAll(um2, em2, rm2);

            // T-F1: counts restored
            check("T-F1 user count restored",
                    um2.getUserCount() == 4);
            check("T-F1 event count restored",
                    em2.getEventCount() == 3);
            check("T-F1 registration count restored",
                    rm2.getRegistrationCount() == 2);

            // T-F4: correct subclasses reconstructed
            Event loaded1 = em2.findById("E001");
            Event loaded2 = em2.findById("E002");
            Event loaded3 = em2.findById("E003");
            check("T-F4 FREE line becomes FreeEvent",
                    loaded1 instanceof FreeEvent);
            check("T-F4 PAID line becomes PaidEvent with fee 15.0",
                    loaded2 instanceof PaidEvent
                    && ((PaidEvent) loaded2).getFee() == 15.00);
            check("T-F4 COMP line becomes CompetitionEvent (2,4,RM500)",
                    loaded3 instanceof CompetitionEvent
                    && ((CompetitionEvent) loaded3).getTeamMin() == 2
                    && ((CompetitionEvent) loaded3).getTeamMax() == 4
                    && ((CompetitionEvent) loaded3).getPrize().equals("RM500"));

            // users: subclass + fields
            check("T-F4 STU line becomes Student with interests",
                    um2.findById("S001") instanceof Student
                    && ((Student) um2.findById("S001")).getInterests()
                            .equals("coding,sports"));
            check("T-F4 CLUB line becomes ClubAdmin with club PEKOM",
                    um2.findById("C001") instanceof ClubAdmin
                    && ((ClubAdmin) um2.findById("C001")).getClub().equals("PEKOM"));

            // login still works after reload
            check("T-F1 login works after reload",
                    um2.login("S001", "student123").getName().equals("Aiman Hakim"));

            // status preserved
            check("T-F1 PENDING status preserved",
                    em2.findById("E003").getStatus().equals(Event.STATUS_PENDING));

            // registration details preserved
            Registration[] mine = rm2.getByStudent("S002");
            check("T-F1 payment ref preserved",
                    mine.length == 1 && mine[0].getPaymentRef().equals("PAY-789"));

            // dates/times restored
            check("T-F1 event date restored",
                    loaded1.getDate().equals(LocalDate.of(2027, 1, 15)));
            check("T-F1 event time restored",
                    loaded1.getTime().equals(LocalTime.of(20, 0)));

            // no broken lines reported
            check("T-F1 no load report for clean files",
                    !fm2.hasLoadReport());
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-F2: broken lines skipped + reported, rest still loads
    // ---------------------------------------------------------------

    private static void testBrokenLines(String folder) throws IOException {
        System.out.println("--- Broken lines handled ---");
        try {
            // clean save first
            UserManager um1 = new UserManager();
            EventManager em1 = new EventManager();
            RegistrationManager rm1 = new RegistrationManager();
            fillSampleData(um1, em1, rm1);
            new FileManager(folder).saveAll(um1, em1, rm1);

            // corrupt one line in each file
            corruptFile(folder + "/events.txt",
                    "E002", "PAID|E002|Broken Line|PEKOM|not-a-date|14:00|BK1");
            corruptFile(folder + "/users.txt",
                    "S001", "STU|S001|Broken User|student123");   // only 4 fields
            corruptFile(folder + "/registrations.txt",
                    "R001", "R001|S001|E001|not-a-date|NONE;-;-;0");

            // reload
            UserManager um2 = new UserManager();
            EventManager em2 = new EventManager();
            RegistrationManager rm2 = new RegistrationManager();
            FileManager fm2 = new FileManager(folder);
            fm2.loadAll(um2, em2, rm2);

            // good lines still loaded
            check("T-F2 other events still loaded",
                    em2.getEventCount() == 2);   // E001 + E003 (E002 corrupted)
            check("T-F2 other users still loaded",
                    um2.getUserCount() == 3);    // S002, C001, A001
            // R001 is corrupted, and R002 now refers to E002 which is gone,
            // so BOTH are correctly skipped as inconsistent -> 0 remain
            check("T-F2 inconsistent registrations skipped",
                    rm2.getRegistrationCount() == 0);
            check("T-F2 report exists",
                    fm2.hasLoadReport());
            String[] report = fm2.getLoadReport();
            for (int i = 0; i < report.length; i++) {
                System.out.println("   reported: " + report[i]);
            }
            check("T-F2 report mentions events.txt problem",
                    containsText(report, "events.txt"));
            check("T-F2 report mentions users.txt problem",
                    containsText(report, "users.txt"));
            check("T-F2 report explains the broken registration",
                    containsText(report, "unknown student S001"));
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    /** Replaces the line containing |idPrefix| with a broken one. */
    private static void corruptFile(String fileName, String idPrefix,
            String brokenLine) throws IOException {
        Path path = Path.of(fileName);
        String content = Files.readString(path);
        String[] lines = content.split("\r?\n");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < lines.length; i++) {
            // the ID is the SECOND field, so match "|ID|" inside the line
            if (lines[i].contains("|" + idPrefix + "|")) {
                sb.append(brokenLine);
            } else {
                sb.append(lines[i]);
            }
            sb.append(System.lineSeparator());
        }
        Files.writeString(path, sb.toString());
    }

    private static boolean containsText(String[] report, String text) {
        for (int i = 0; i < report.length; i++) {
            if (report[i].contains(text)) {
                return true;
            }
        }
        return false;
    }

    // ---------------------------------------------------------------
    // T-F3: | typed by users becomes / and does not break the format
    // ---------------------------------------------------------------

    private static void testPipeSanitization(String folder) throws IOException {
        System.out.println("--- Pipe sanitization ---");
        try {
            UserManager um = new UserManager();
            EventManager em = new EventManager();
            RegistrationManager rm = new RegistrationManager();
            um.addUser(new Student("S001", "Weird|Name", "pw", "stuff|here"));
            em.addLoadedEvent(new FreeEvent("E001", "Talk|Q&A", "PEKOM",
                    "DK|1", "Workshop", LocalDate.of(2027, 1, 15),
                    LocalTime.of(10, 0), 30, LocalDate.of(2027, 1, 10),
                    Event.STATUS_APPROVED, "desc|with|pipes"));
            new FileManager(folder).saveAll(um, em, rm);

            UserManager um2 = new UserManager();
            EventManager em2 = new EventManager();
            RegistrationManager rm2 = new RegistrationManager();
            FileManager fm = new FileManager(folder);
            fm.loadAll(um2, em2, rm2);

            check("T-F3 pipes replaced, user reloads",
                    um2.getUserCount() == 1
                    && um2.findById("S001").getName().contains("/"));
            check("T-F3 pipes replaced, event reloads with 13 fields",
                    em2.getEventCount() == 1
                    && em2.findById("E001").getTitle().contains("/"));
            check("T-F3 no report for sanitized files",
                    !fm.hasLoadReport());
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // Failed operations must not corrupt stored data
    // ---------------------------------------------------------------

    private static void testFailedOperationNoCorruption(String folder)
            throws IOException {
        System.out.println("--- Failed operations do not corrupt data ---");
        try {
            UserManager um1 = new UserManager();
            EventManager em1 = new EventManager();
            RegistrationManager rm1 = new RegistrationManager();
            fillSampleData(um1, em1, rm1);
            new FileManager(folder).saveAll(um1, em1, rm1);
            String eventsBefore = Files.readString(Path.of(folder + "/events.txt"));
            String regsBefore = Files.readString(
                    Path.of(folder + "/registrations.txt"));

            // try operations that FAIL (student creates event; duplicate register)
            User student = um1.findById("S001");
            try {
                em1.createEvent(student, new FreeEvent("E999", "Nope", "PEKOM",
                        "X", "Workshop", LocalDate.of(2027, 3, 1),
                        LocalTime.of(10, 0), 10, LocalDate.of(2027, 2, 25),
                        Event.STATUS_PENDING, "-"));
            } catch (CampusPulseException e) {
                // expected
            }
            try {
                rm1.register(student, em1, "E001", Registration.REMINDER_NONE,
                        "-", "-", 0);
            } catch (CampusPulseException e) {
                // expected duplicate
            }
            // a failed operation never triggers a save - but even if it did,
            // the arrays are unchanged, so saving again must give the same file
            new FileManager(folder).saveAll(um1, em1, rm1);
            String eventsAfter = Files.readString(Path.of(folder + "/events.txt"));
            String regsAfter = Files.readString(
                    Path.of(folder + "/registrations.txt"));
            check("Failed ops leave events.txt unchanged",
                    eventsBefore.equals(eventsAfter));
            check("Failed ops leave registrations.txt unchanged",
                    regsBefore.equals(regsAfter));
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-F6: delete survives restart; cancellation keeps consistency
    // ---------------------------------------------------------------

    private static void testDeleteAndCancelPersistence(String folder)
            throws IOException {
        System.out.println("--- Delete and cancel persist ---");
        try {
            UserManager um = new UserManager();
            EventManager em = new EventManager();
            RegistrationManager rm = new RegistrationManager();
            fillSampleData(um, em, rm);
            new FileManager(folder).saveAll(um, em, rm);

            // cancel S001's registration for E001, then delete E003
            rm.cancel(um.findById("S001"), "E001");
            User sysAdmin = um.findById("A001");
            em.deleteEvent(sysAdmin, "E003");
            new FileManager(folder).saveAll(um, em, rm);

            // restart
            UserManager um2 = new UserManager();
            EventManager em2 = new EventManager();
            RegistrationManager rm2 = new RegistrationManager();
            new FileManager(folder).loadAll(um2, em2, rm2);

            check("T-F6 cancelled registration still gone after restart",
                    rm2.getByStudent("S001").length == 0);
            check("T-F6 deleted event still gone after restart",
                    em2.findById("E003") == null && em2.getEventCount() == 2);
            check("T-F6 remaining registration consistent",
                    rm2.getRegistrationCount() == 1
                    && rm2.getByStudent("S002").length == 1);
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // ID generation after load must not collide
    // ---------------------------------------------------------------

    private static void testIdGenerationAfterLoad(String folder)
            throws IOException {
        System.out.println("--- ID generation after load ---");
        try {
            UserManager um = new UserManager();
            EventManager em = new EventManager();
            RegistrationManager rm = new RegistrationManager();
            fillSampleData(um, em, rm);
            new FileManager(folder).saveAll(um, em, rm);

            UserManager um2 = new UserManager();
            EventManager em2 = new EventManager();
            RegistrationManager rm2 = new RegistrationManager();
            new FileManager(folder).loadAll(um2, em2, rm2);

            // E001-E003 loaded -> next ID must be E004 (not E001!)
            check("Next event ID is E004 after load",
                    em2.generateEventId().equals("E004"));
            // R001, R002 loaded -> next is R003
            check("Next registration ID is R003 after load",
                    rm2.generateRegId().equals("R003"));

            // create a new event with the generated ID, save, reload,
            // and confirm no duplicate-ID error
            User admin = um2.findById("C001");
            em2.createEvent(admin, new FreeEvent(em2.generateEventId(),
                    "New After Restart", null, "DK5", "Sports",
                    LocalDate.of(2027, 2, 10), LocalTime.of(15, 0), 40,
                    LocalDate.of(2027, 2, 5), Event.STATUS_PENDING, "-"));
            new FileManager(folder).saveAll(um2, em2, rm2);

            UserManager um3 = new UserManager();
            EventManager em3 = new EventManager();
            RegistrationManager rm3 = new RegistrationManager();
            FileManager fm3 = new FileManager(folder);
            fm3.loadAll(um3, em3, rm3);
            check("New ID saved and reloaded without conflicts",
                    em3.getEventCount() == 4 && !fm3.hasLoadReport());
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-C5: .ics export (backend part)
    // ---------------------------------------------------------------

    private static void testICalExport(String folder) throws IOException {
        System.out.println("--- iCalendar export ---");
        try {
            UserManager um = new UserManager();
            EventManager em = new EventManager();
            RegistrationManager rm = new RegistrationManager();
            fillSampleData(um, em, rm);

            String icsPath = folder + "/my_calendar.ics";
            new FileManager(folder).exportICS("S001", icsPath, em, rm);
            String ics = Files.readString(Path.of(icsPath));

            check("T-C5 ics has VCALENDAR header",
                    ics.contains("BEGIN:VCALENDAR"));
            check("T-C5 ics has one VEVENT for Coding Night",
                    ics.contains("BEGIN:VEVENT")
                    && ics.contains("SUMMARY:Coding Night 2.0"));
            check("T-C5 ics has DTSTART 20270115T200000",
                    ics.contains("DTSTART:20270115T200000"));
            check("T-C5 ics has LOCATION",
                    ics.contains("LOCATION:DK1 FSKTM"));
            check("T-C5 ics ends correctly",
                    ics.trim().endsWith("END:VCALENDAR"));

            // unpaid student's calendar export contains only their own events
            new FileManager(folder).exportICS("S002", icsPath, em, rm);
            String ics2 = Files.readString(Path.of(icsPath));
            check("T-C5 export contains only the student's events",
                    ics2.contains("Career Talk") && !ics2.contains("Coding Night"));
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // helper
    // ---------------------------------------------------------------

    private static void check(String name, boolean condition) {
        if (condition) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name);
        }
    }
}
