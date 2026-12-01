package campuspulse;

import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.InvalidEventDataException;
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
 * Phase 2 smoke test (temporary - replaced by the real app entry
 * point and removed before submission). It creates one object of
 * every model class, calls the polymorphic methods and prints the
 * results, so we can SEE that inheritance and overriding work.
 * TEST_PLAN.md cases T-2a, T-2b, T-2c, T-2d.
 */
public class Main {

    public static void main(String[] args) {
        System.out.println("Java version: " + System.getProperty("java.version"));
        System.out.println("CampusPulse Phase 2 model smoke test");
        System.out.println("-------------------------------------");

        // --- T-2a: three users, same call getMenuItems(), different results ---
        User[] users = new User[3];
        users[0] = new Student("S001", "Adam Danish", "pass123", "FSKTM;coding,sports");
        users[1] = new ClubAdmin("C001", "PEKOM Admin", "club456", "PEKOM");
        users[2] = new SystemAdmin("A001", "Sys Admin", "admin789");

        for (int i = 0; i < users.length; i++) {
            System.out.println(users[i].getRole() + " menu: " + join(users[i].getMenuItems()));
        }

        // --- permission checks ---
        System.out.println("Student can create events?  " + users[0].canCreateEvents());
        System.out.println("ClubAdmin can create events? " + users[1].canCreateEvents());
        System.out.println("SystemAdmin can approve?     " + users[2].canApproveEvents());

        // --- T-2b/c/d: three events, same calls, different behaviour ---
        Event codingNight = new FreeEvent("E001", "Coding Night 2.0", "PEKOM",
                "DK1 FSKTM", "Workshop", LocalDate.of(2026, 12, 12),
                LocalTime.of(20, 0), 60, LocalDate.of(2026, 12, 10),
                Event.STATUS_APPROVED, "Free food provided");

        Event careerTalk = new PaidEvent("E002", "Career Talk: Tech Jobs", "PEKOM",
                "BK1", "Career", LocalDate.of(2026, 12, 15),
                LocalTime.of(14, 0), 100, LocalDate.of(2026, 12, 13),
                Event.STATUS_APPROVED, "RM15 entry", 15.00);

        Event hackathon = new CompetitionEvent("E003", "AI Hackathon", "PEKOM",
                "Makmal 1", "Competition", LocalDate.of(2026, 12, 20),
                LocalTime.of(9, 0), 20, LocalDate.of(2026, 12, 15),
                Event.STATUS_PENDING, "Team hackathon", 2, 4, "RM500");

        Event[] events = new Event[3];
        events[0] = codingNight;
        events[1] = careerTalk;
        events[2] = hackathon;

        for (int i = 0; i < events.length; i++) {
            System.out.println(events[i].getId() + " " + events[i].getTitle()
                    + " | fee: " + events[i].getFeeDisplay()
                    + " | extra: " + events[i].getExtraFileField());
        }

        // --- registration behaviour per event type (T-2c) ---
        Registration noTeam = new Registration("R001", "S001", "E003",
                LocalDate.now(), Registration.REMINDER_1D, "-", "", 0);
        try {
            hackathon.validateRegistration(noTeam);   // no team -> must fail
            System.out.println("ERROR: competition accepted a registration without a team!");
        } catch (InvalidEventDataException e) {
            System.out.println("Competition correctly rejected: " + e.getMessage());
        }

        Registration noPayment = new Registration("R002", "S001", "E002",
                LocalDate.now(), Registration.REMINDER_1D, "-", "-", 0);
        try {
            careerTalk.validateRegistration(noPayment);   // no payment ref -> must fail
            System.out.println("ERROR: paid event accepted a registration without payment!");
        } catch (InvalidEventDataException e) {
            System.out.println("Paid event correctly rejected: " + e.getMessage());
        }

        Registration freeOk = new Registration("R003", "S001", "E001",
                LocalDate.now(), Registration.REMINDER_1D, "-", "-", 0);
        try {
            codingNight.validateRegistration(freeOk);   // free event, no extras -> must pass
            System.out.println("Free event correctly accepted.");
        } catch (InvalidEventDataException e) {
            System.out.println("ERROR: free event rejected a plain registration: "
                    + e.getMessage());
        }

        // --- validation + clash checks ---
        try {
            codingNight.validateCommonData();   // valid event -> must pass
            System.out.println("Event validation passed for Coding Night 2.0.");
        } catch (InvalidEventDataException e) {
            System.out.println("ERROR: valid event failed validation: " + e.getMessage());
        }

        Event blankTitle = new FreeEvent("E004", "", "PEKOM", "DK1", "Workshop",
                LocalDate.of(2026, 12, 12), LocalTime.of(20, 0), 60,
                LocalDate.of(2026, 12, 10), Event.STATUS_PENDING, "-");
        try {
            blankTitle.validateCommonData();   // blank title -> must fail
            System.out.println("ERROR: blank title accepted!");
        } catch (InvalidEventDataException e) {
            System.out.println("Blank title correctly rejected: " + e.getMessage());
        }

        System.out.println("Overlaps same time?  " + codingNight.overlaps(events[0]));
        Event sameTime = new FreeEvent("E005", "Other Night", "PEKOM", "DK2", "Workshop",
                LocalDate.of(2026, 12, 12), LocalTime.of(21, 0), 30,
                LocalDate.of(2026, 12, 10), Event.STATUS_PENDING, "-");
        System.out.println("Overlaps 20:00 vs 21:00 (2h duration)? " + codingNight.overlaps(sameTime));
        Event nextDay = new FreeEvent("E006", "Later Event", "PEKOM", "DK2", "Workshop",
                LocalDate.of(2026, 12, 13), LocalTime.of(20, 0), 30,
                LocalDate.of(2026, 12, 10), Event.STATUS_PENDING, "-");
        System.out.println("Overlaps next day? " + codingNight.overlaps(nextDay));

        System.out.println("-------------------------------------");
        System.out.println("Phase 2 smoke test finished.");
    }

    /** Joins an array of strings with commas (no Collections used). */
    private static String join(String[] items) {
        String result = "";
        for (int i = 0; i < items.length; i++) {
            if (i > 0) {
                result = result + ", ";
            }
            result = result + items[i];
        }
        return result;
    }
}
