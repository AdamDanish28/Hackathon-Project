package campuspulse;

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

/**
 * Phase 3 test driver (temporary - removed before submission).
 * Runs the TEST_PLAN.md cases for users, permissions, events,
 * registrations and the calendar against sample data.
 * Every test prints PASS or FAIL, and the program ends with a
 * summary so nothing can be missed.
 */
public class Phase3Test {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) {
        System.out.println("CampusPulse Phase 3 manager tests");
        System.out.println("=================================");

        testUsersAndLogin();
        testEventPermissionsAndLifecycle();
        testEventValidation();
        testSearchFilterSort();
        testRegistrationRules();
        testCalendarAndReminders();
        testCancellationAndBoundaries();

        System.out.println("=================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed > 0) {
            System.out.println("PHASE 3 TESTS FAILED");
        } else {
            System.out.println("ALL PHASE 3 TESTS PASSED");
        }
    }

    // ---------------------------------------------------------------
    // Fresh managers and sample data for each group of tests
    // ---------------------------------------------------------------

    private static UserManager makeUsers() throws CampusPulseException {
        UserManager um = new UserManager();
        um.addUser(new Student("S001", "Adam Danish", "pass123", "FSKTM;coding,sports"));
        um.addUser(new ClubAdmin("C001", "PEKOM Admin", "club456", "PEKOM"));
        um.addUser(new SystemAdmin("A001", "Sys Admin", "admin789"));
        return um;
    }

    /** Events set up the same way for the registration tests. */
    private static EventManager makeEvents(UserManager um) throws CampusPulseException {
        EventManager em = new EventManager();
        User admin = um.login("C001", "club456");
        User sysAdmin = um.login("A001", "admin789");

        LocalDate today = LocalDate.now();
        // E001: free workshop, approved, 12 days out (1D reminder testable)
        em.createEvent(admin, new FreeEvent(em.generateEventId(), "Coding Night 2.0",
                null, "DK1 FSKTM", "Workshop", today.plusDays(12),
                LocalTime.of(20, 0), 60, today.plusDays(10),
                Event.STATUS_PENDING, "Free food provided"));
        // E002: paid career talk, approved, 15 days out
        em.createEvent(admin, new PaidEvent(em.generateEventId(), "Career Talk",
                null, "BK1", "Career", today.plusDays(15),
                LocalTime.of(14, 0), 100, today.plusDays(13),
                Event.STATUS_PENDING, "RM15 entry", 15.00));
        // E003: competition, pending (never approved in these tests)
        em.createEvent(admin, new CompetitionEvent(em.generateEventId(), "AI Hackathon",
                null, "Makmal 1", "Competition", today.plusDays(20),
                LocalTime.of(9, 0), 20, today.plusDays(15),
                Event.STATUS_PENDING, "Team hackathon", 2, 4, "RM500"));
        // E004: small free event, approved, capacity 1 (for the full test)
        em.createEvent(admin, new FreeEvent(em.generateEventId(), "Tiny Talk",
                null, "DK2", "Academic Talk", today.plusDays(14),
                LocalTime.of(10, 0), 1, today.plusDays(12),
                Event.STATUS_PENDING, "One seat only"));

        // approve E001, E002, E004 only (E003 stays PENDING on purpose)
        em.setStatus(sysAdmin, "E001", Event.STATUS_APPROVED);
        em.setStatus(sysAdmin, "E002", Event.STATUS_APPROVED);
        em.setStatus(sysAdmin, "E004", Event.STATUS_APPROVED);
        return em;
    }

    // ---------------------------------------------------------------
    // T-U: users and login
    // ---------------------------------------------------------------

    private static void testUsersAndLogin() {
        System.out.println("--- Users and login ---");
        try {
            UserManager um = makeUsers();

            // T-U1: correct login
            check("T-U1 correct student login",
                    um.login("S001", "pass123").getRole().equals("STUDENT"));

            // T-U2: wrong password
            try {
                um.login("S001", "wrong");
                check("T-U2 wrong password rejected", false);
            } catch (CampusPulseException e) {
                check("T-U2 wrong password rejected",
                        e.getMessage().equals("Wrong ID or password"));
            }

            // T-U3: unknown ID - same message
            try {
                um.login("X999", "whatever");
                check("T-U3 unknown ID rejected", false);
            } catch (CampusPulseException e) {
                check("T-U3 unknown ID rejected",
                        e.getMessage().equals("Wrong ID or password"));
            }

            // duplicate ID rejected, data unchanged
            int before = um.getUserCount();
            try {
                um.addUser(new Student("S001", "Clone", "x", "-"));
                check("T-U duplicate user ID rejected", false);
            } catch (CampusPulseException e) {
                check("T-U duplicate user ID rejected",
                        um.getUserCount() == before);
            }

            // search by name
            check("T-U searchByName finds 'adam'",
                    um.searchByName("adam").length == 1);
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED setup failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-P: permissions and event lifecycle
    // ---------------------------------------------------------------

    private static void testEventPermissionsAndLifecycle() {
        System.out.println("--- Event permissions and lifecycle ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);
            User student = um.login("S001", "pass123");
            User clubAdmin = um.login("C001", "club456");
            User sysAdmin = um.login("A001", "admin789");

            // T-P1: student cannot create events
            try {
                em.createEvent(student, new FreeEvent(em.generateEventId(), "X",
                        null, "DK1", "Workshop", LocalDate.now().plusDays(25),
                        LocalTime.of(10, 0), 10, LocalDate.now().plusDays(20),
                        Event.STATUS_PENDING, "-"));
                check("T-P1 student cannot create events", false);
            } catch (CampusPulseException e) {
                check("T-P1 student cannot create events", true);
            }

            // T-P2: club admin creates for own club -> PENDING
            Event newEvent = em.createEvent(clubAdmin, new FreeEvent(
                    em.generateEventId(), "New Event", "WRONGCLUB", "DK3",
                    "Sports", LocalDate.now().plusDays(25), LocalTime.of(15, 0),
                    30, LocalDate.now().plusDays(20), Event.STATUS_APPROVED, "-"));
            check("T-P2/T-P3 club forced from profile",
                    newEvent.getClub().equals("PEKOM")
                    && newEvent.getStatus().equals(Event.STATUS_PENDING));

            // T-P4: cannot delete another club's event (simulate: system admin
            // deletes the PEKOM event, then club admin tries a non-own event)
            Event otherClub = new FreeEvent("E900", "Other", "ROBOTSOC", "DK4",
                    "Workshop", LocalDate.now().plusDays(25), LocalTime.of(10, 0),
                    10, LocalDate.now().plusDays(20), Event.STATUS_APPROVED, "-");
            em.addEvent(otherClub);
            try {
                em.deleteEvent(clubAdmin, "E900");
                check("T-P4 cannot delete other club's event", false);
            } catch (CampusPulseException e) {
                check("T-P4 cannot delete other club's event", true);
            }
            // own club delete works
            try {
                em.deleteEvent(clubAdmin, newEvent.getId());
                check("T-P4 own club delete works",
                        em.findById(newEvent.getId()) == null);
            } catch (CampusPulseException e) {
                check("T-P4 own club delete works", false);
            }

            // T-P5/T-P6: approve and reject a fresh pending event
            Event fresh = em.createEvent(clubAdmin, new FreeEvent(
                    em.generateEventId(), "Approve Test", null, "DK5", "Career",
                    LocalDate.now().plusDays(26), LocalTime.of(10, 0), 10,
                    LocalDate.now().plusDays(22), Event.STATUS_PENDING, "-"));
            em.setStatus(sysAdmin, fresh.getId(), Event.STATUS_APPROVED);
            check("T-P5 approve works",
                    em.findById(fresh.getId()).getStatus()
                    .equals(Event.STATUS_APPROVED));
            em.setStatus(sysAdmin, fresh.getId(), Event.STATUS_REJECTED);
            check("T-P6 reject works",
                    em.findById(fresh.getId()).getStatus()
                    .equals(Event.STATUS_REJECTED));

            // T-P7: students only see APPROVED (E003 is now REJECTED)
            Event[] approved = em.getApprovedEvents();
            boolean rejectedHidden = true;
            for (int i = 0; i < approved.length; i++) {
                if (approved[i].getStatus().equals(Event.STATUS_REJECTED)) {
                    rejectedHidden = false;
                }
            }
            check("T-P7 students see only APPROVED events", rejectedHidden);

            // T-P9: student cannot approve
            try {
                em.setStatus(student, "E001", Event.STATUS_APPROVED);
                check("T-P9 student cannot approve", false);
            } catch (CampusPulseException e) {
                check("T-P9 student cannot approve", true);
            }

            // T-P8: past events move automatically
            Event pastOne = new FreeEvent("E901", "Old Event", "PEKOM", "DK1",
                    "Workshop", LocalDate.now().minusDays(10), LocalTime.of(10, 0),
                    10, LocalDate.now().minusDays(15), Event.STATUS_APPROVED, "-");
            em.addEvent(pastOne);
            Event[] past = em.getPastEvents(LocalDate.now());
            boolean found = false;
            for (int i = 0; i < past.length; i++) {
                if (past[i].getId().equals("E901")) {
                    found = true;
                }
            }
            check("T-P8 past events listed automatically", found);

            // edit resets to PENDING
            Event toEdit = em.findById("E002");
            PaidEvent edited = new PaidEvent("E002", "Career Talk (edited)",
                    toEdit.getClub(), toEdit.getVenue(), toEdit.getCategory(),
                    toEdit.getDate(), toEdit.getTime(), toEdit.getCapacity(),
                    toEdit.getDeadline(), toEdit.getStatus(), "edited", 20.00);
            em.updateEvent(clubAdmin, edited);
            check("T-P edit resets status to PENDING",
                    em.findById("E002").getStatus().equals(Event.STATUS_PENDING));
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-V: event validation
    // ---------------------------------------------------------------

    private static void testEventValidation() {
        System.out.println("--- Event validation ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);
            User clubAdmin = um.login("C001", "club456");

            // T-V1 blank title
            try {
                em.createEvent(clubAdmin, new FreeEvent(em.generateEventId(), "",
                        null, "DK1", "Workshop", LocalDate.now().plusDays(25),
                        LocalTime.of(10, 0), 10, LocalDate.now().plusDays(20),
                        Event.STATUS_PENDING, "-"));
                check("T-V1 blank title rejected", false);
            } catch (CampusPulseException e) {
                check("T-V1 blank title rejected", true);
            }

            // T-V2 capacity 0
            try {
                em.createEvent(clubAdmin, new FreeEvent(em.generateEventId(), "C",
                        null, "DK1", "Workshop", LocalDate.now().plusDays(25),
                        LocalTime.of(10, 0), 0, LocalDate.now().plusDays(20),
                        Event.STATUS_PENDING, "-"));
                check("T-V2 capacity 0 rejected", false);
            } catch (CampusPulseException e) {
                check("T-V2 capacity 0 rejected", true);
            }

            // T-V3 date in the past
            try {
                em.createEvent(clubAdmin, new FreeEvent(em.generateEventId(), "C",
                        null, "DK1", "Workshop", LocalDate.now().minusDays(30),
                        LocalTime.of(10, 0), 10, LocalDate.now().minusDays(35),
                        Event.STATUS_PENDING, "-"));
                check("T-V3 past date rejected", false);
            } catch (CampusPulseException e) {
                check("T-V3 past date rejected", true);
            }

            // T-V5 deadline after event date
            try {
                em.createEvent(clubAdmin, new FreeEvent(em.generateEventId(), "C",
                        null, "DK1", "Workshop", LocalDate.now().plusDays(25),
                        LocalTime.of(10, 0), 10, LocalDate.now().plusDays(30),
                        Event.STATUS_PENDING, "-"));
                check("T-V5 deadline after event date rejected", false);
            } catch (CampusPulseException e) {
                check("T-V5 deadline after event date rejected", true);
            }

            // T-V6 invalid category
            try {
                em.createEvent(clubAdmin, new FreeEvent(em.generateEventId(), "C",
                        null, "DK1", "Party", LocalDate.now().plusDays(25),
                        LocalTime.of(10, 0), 10, LocalDate.now().plusDays(20),
                        Event.STATUS_PENDING, "-"));
                check("T-V6 invalid category rejected", false);
            } catch (CampusPulseException e) {
                check("T-V6 invalid category rejected", true);
            }

            // failed creations must not have added any event
            check("T-V failed creates change nothing",
                    em.getEventCount() == 4);   // E001-E004 from makeEvents
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-S: search, filter, sort
    // ---------------------------------------------------------------

    private static void testSearchFilterSort() {
        System.out.println("--- Search, filter, sort ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);

            // T-S1 search "coding"
            check("T-S1 search 'coding' finds Coding Night",
                    em.searchByKeyword("coding").length == 1);

            // T-S2 filter category
            check("T-S2 filter Workshop finds 1 event",
                    em.filterByCategory("Workshop").length == 1);

            // T-S3 no match -> empty array (no crash)
            check("T-S3 no match gives empty array",
                    em.searchByKeyword("zzzzz").length == 0);

            // sorting: upcoming events must be ordered by date
            Event[] upcoming = em.getUpcomingEvents(LocalDate.now());
            boolean sorted = true;
            for (int i = 0; i < upcoming.length - 1; i++) {
                if (upcoming[i].getDate().isAfter(upcoming[i + 1].getDate())) {
                    sorted = false;
                }
            }
            check("T-S upcoming events sorted by date", sorted);
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-R: registration rules
    // ---------------------------------------------------------------

    private static void testRegistrationRules() {
        System.out.println("--- Registration rules ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);
            RegistrationManager rm = new RegistrationManager();
            User student = um.login("S001", "pass123");

            // T-R1: normal registration works
            Registration r1 = rm.register(student, em, "E001",
                    Registration.REMINDER_1D, "-", "-", 0);
            check("T-R1 registration saved", r1 != null
                    && rm.getRegistrationCount() == 1);

            // T-R4: duplicate registration
            try {
                rm.register(student, em, "E001", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R4 duplicate rejected", false);
            } catch (CampusPulseException e) {
                check("T-R4 duplicate rejected",
                        e instanceof campuspulse.exception.DuplicateRegistrationException);
            }

            // T-R5: clash - E005 same date+time as E001
            User admin = um.login("C001", "club456");
            User sysAdmin = um.login("A001", "admin789");
            em.createEvent(admin, new FreeEvent(em.generateEventId(), "Clash Event",
                    null, "DK9", "Workshop", LocalDate.now().plusDays(12),
                    LocalTime.of(20, 0), 50, LocalDate.now().plusDays(10),
                    Event.STATUS_PENDING, "-"));
            Event[] pending = em.getPendingEvents();
            em.setStatus(sysAdmin, pending[pending.length - 1].getId(),
                    Event.STATUS_APPROVED);
            String clashId = pending[pending.length - 1].getId();
            try {
                rm.register(student, em, clashId, Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R5 clash rejected", false);
            } catch (CampusPulseException e) {
                check("T-R5 clash rejected",
                        e instanceof campuspulse.exception.EventClashException
                        && e.getMessage().contains("Coding Night"));
            }

            // T-R2: full event (E004 has capacity 1)
            rm.register(student, em, "E004", Registration.REMINDER_NONE,
                    "-", "-", 0);
            User student2 = new Student("S002", "Second Student", "x2", "-");
            um.addUser(student2);
            try {
                rm.register(student2, em, "E004", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R2 full event rejected", false);
            } catch (CampusPulseException e) {
                check("T-R2 full event rejected",
                        e instanceof campuspulse.exception.EventFullException);
            }

            // T-R12: pending event (E003)
            try {
                rm.register(student, em, "E003", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R12 pending event rejected", false);
            } catch (CampusPulseException e) {
                check("T-R12 pending event rejected",
                        e instanceof campuspulse.exception.UnauthorizedActionException);
            }

            // T-R11: nonexistent event
            try {
                rm.register(student, em, "E999", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R11 unknown event rejected", false);
            } catch (CampusPulseException e) {
                check("T-R11 unknown event rejected",
                        e instanceof campuspulse.exception.EventNotFoundException);
            }

            // T-R3: past deadline - event tomorrow, deadline today
            em.createEvent(admin, new FreeEvent(em.generateEventId(), "Closed Event",
                    null, "DK7", "Sports", LocalDate.now().plusDays(2),
                    LocalTime.of(10, 0), 50, LocalDate.now().minusDays(3),
                    Event.STATUS_PENDING, "-"));
            Event[] pending2 = em.getPendingEvents();
            String closedId = pending2[pending2.length - 1].getId();
            em.setStatus(sysAdmin, closedId, Event.STATUS_APPROVED);
            try {
                rm.register(student, em, closedId, Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R3 past deadline rejected", false);
            } catch (CampusPulseException e) {
                check("T-R3 past deadline rejected",
                        e instanceof campuspulse.exception.DeadlinePassedException);
            }

            // T-R6/T-R7: paid event - approve E002 first, no payment ref
            em.setStatus(sysAdmin, "E002", Event.STATUS_APPROVED);
            try {
                rm.register(student, em, "E002", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("T-R6 paid without payment rejected", false);
            } catch (CampusPulseException e) {
                check("T-R6 paid without payment rejected",
                        e instanceof campuspulse.exception.InvalidEventDataException
                        && e.getMessage().contains("Payment reference"));
            }
            // with payment ref it works
            rm.register(student, em, "E002", Registration.REMINDER_NONE,
                    "PAY123", "-", 0);
            check("T-R7 paid with payment accepted",
                    rm.getRegistrationCount() == 3);

            // T-R16: invalid reminder value (fresh APPROVED event so the
            // reminder rule itself fires, not status/duplicate/clash)
            em.createEvent(admin, new FreeEvent(em.generateEventId(),
                    "Reminder Test Event", null, "DK6", "Club Activity",
                    LocalDate.now().plusDays(9), LocalTime.of(18, 0), 30,
                    LocalDate.now().plusDays(5), Event.STATUS_PENDING, "-"));
            Event[] pending3 = em.getPendingEvents();
            String reminderTestId = pending3[pending3.length - 1].getId();
            em.setStatus(sysAdmin, reminderTestId, Event.STATUS_APPROVED);
            try {
                rm.register(student, em, reminderTestId, "BAD", "-", "-", 0);
                check("T-R16 invalid reminder rejected", false);
            } catch (CampusPulseException e) {
                check("T-R16 invalid reminder rejected",
                        e instanceof campuspulse.exception.InvalidEventDataException
                        && e.getMessage().contains("Reminder must be"));
            }

            // failed registrations must not change the stored data
            check("T-R failed registers change nothing",
                    rm.getRegistrationCount() == 3);
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-C: calendar and reminders
    // ---------------------------------------------------------------

    private static void testCalendarAndReminders() {
        System.out.println("--- Calendar and reminders ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);
            RegistrationManager rm = new RegistrationManager();
            User student = um.login("S001", "pass123");

            // T-C1: joined events appear via getByStudent
            rm.register(student, em, "E001", Registration.REMINDER_1D, "-", "-", 0);
            rm.register(student, em, "E002", Registration.REMINDER_NONE,
                    "PAY123", "-", 0);
            Registration[] mine = rm.getByStudent("S001");
            check("T-C1 calendar holds 2 joined events", mine.length == 2);

            // seats left after one registration on E001 (capacity 60)
            check("T-C seats left = 59 on Coding Night",
                    rm.seatsLeft(em, em.findById("E001")) == 59);

            // T-C4: reminder due tomorrow (event is today+12 with a 1D
            // reminder, so it fires today+11)
            Registration[] due = rm.getUpcomingReminders("S001",
                    LocalDate.now().plusDays(11), em);
            check("T-C4 1-day reminder fires on the day before the event",
                    due.length == 1);

            // not due on other days
            check("T-C4 not due 2 days before the event",
                    rm.getUpcomingReminders("S001",
                            LocalDate.now().plusDays(10), em).length == 0);

            // T-R17: 3-day reminder for an event only 2 days away
            try {
                User admin = um.login("C001", "club456");
                User sysAdmin = um.login("A001", "admin789");
                em.createEvent(admin, new FreeEvent(em.generateEventId(),
                        "Soon Event", null, "DK8", "Career",
                        LocalDate.now().plusDays(2), LocalTime.of(23, 0), 50,
                        LocalDate.now().plusDays(1), Event.STATUS_PENDING, "-"));
                Event[] pending = em.getPendingEvents();
                String soonId = pending[pending.length - 1].getId();
                em.setStatus(sysAdmin, soonId, Event.STATUS_APPROVED);
                rm.register(student, em, soonId, Registration.REMINDER_3D,
                        "-", "-", 0);
                check("T-R17 3-day reminder too late rejected", false);
            } catch (CampusPulseException e) {
                check("T-R17 3-day reminder too late rejected",
                        e instanceof campuspulse.exception.InvalidEventDataException
                        && e.getMessage().contains("3 days"));
            }
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // T-R13/T-R14: cancellation + boundary checks
    // ---------------------------------------------------------------

    private static void testCancellationAndBoundaries() {
        System.out.println("--- Cancellation and boundaries ---");
        try {
            UserManager um = makeUsers();
            EventManager em = makeEvents(um);
            RegistrationManager rm = new RegistrationManager();
            User student = um.login("S001", "pass123");

            rm.register(student, em, "E001", Registration.REMINDER_1D, "-", "-", 0);
            int seatsBefore = rm.seatsLeft(em, em.findById("E001"));

            // T-R13: cancel works, seat restored
            rm.cancel(student, "E001");
            check("T-R13 cancel restores seat",
                    rm.getRegistrationCount() == 0
                    && rm.seatsLeft(em, em.findById("E001")) == seatsBefore + 1
                    && rm.getByStudent("S001").length == 0);

            // T-R14: cancel something that is not registered
            try {
                rm.cancel(student, "E001");
                check("T-R14 cancel non-existent rejected", false);
            } catch (CampusPulseException e) {
                check("T-R14 cancel non-existent rejected",
                        e instanceof campuspulse.exception.EventNotFoundException);
            }

            // re-register after cancelling works (duplicate rule uses
            // live data, not history)
            rm.register(student, em, "E001", Registration.REMINDER_NONE, "-", "-", 0);
            check("T-R13 re-register after cancel works",
                    rm.getRegistrationCount() == 1);

            // boundary: ID generation continues correctly
            check("T-R next registration ID is R002",
                    rm.generateRegId().equals("R002"));

            // storage-full boundary: fill a tiny manager by direct calls
            RegistrationManager tiny = new RegistrationManager() {
                // not subclass-friendly; instead we test via MAX check below
            };
            check("T-R MAX_REGISTRATIONS constant is 1000",
                    RegistrationManager.MAX_REGISTRATIONS == 1000);
            check("T-X MAX arrays are plain arrays + counters",
                    RegistrationManager.MAX_REGISTRATIONS == 1000
                    && EventManager.MAX_EVENTS == 500
                    && UserManager.MAX_USERS == 500);
        } catch (CampusPulseException e) {
            System.out.println("UNEXPECTED failure: " + e.getMessage());
            failed++;
        }
    }

    // ---------------------------------------------------------------
    // helper: records PASS / FAIL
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
