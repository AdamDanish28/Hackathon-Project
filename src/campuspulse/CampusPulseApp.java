package campuspulse;

import java.io.IOException;
import java.time.LocalDate;
import java.util.Scanner;

import campuspulse.exception.CampusPulseException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.Event;
import campuspulse.model.Registration;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * CampusPulse application entry point. Wires the managers and the
 * FileManager together and (for now, before the frontend exists)
 * runs a small CONSOLE demonstration menu so the whole backend can
 * be driven and tested by hand. The console part is temporary -
 * the real frontend (Phase 6) replaces it, because the brief
 * requires a GUI.
 *
 * Every change is saved immediately, so data survives restarts.
 */
public class CampusPulseApp {

    private UserManager userManager = new UserManager();
    private EventManager eventManager = new EventManager();
    private RegistrationManager registrationManager = new RegistrationManager();
    private FileManager fileManager = new FileManager("data");

    private User currentUser = null;   // who is logged in
    private Scanner input = new Scanner(System.in);

    public static void main(String[] args) {
        CampusPulseApp app = new CampusPulseApp();
        app.run();
    }

    /** Starts the app: load data, then loop login -> role menu. */
    public void run() {
        System.out.println("=== CampusPulse ===");
        loadStartupData();
        while (true) {
            if (currentUser == null) {
                if (!doLogin()) {
                    continue;
                }
            }
            showRoleMenu();
            currentUser = null;   // after logout
        }
    }

    // ----- start-up -----

    private void loadStartupData() {
        try {
            fileManager.loadAll(userManager, eventManager, registrationManager);
            System.out.println("Loaded " + userManager.getUserCount() + " users, "
                    + eventManager.getEventCount() + " events, "
                    + registrationManager.getRegistrationCount() + " registrations.");
            if (fileManager.hasLoadReport()) {
                System.out.println("WARNING - some lines were skipped:");
                String[] report = fileManager.getLoadReport();
                for (int i = 0; i < report.length; i++) {
                    System.out.println("  " + report[i]);
                }
            }
        } catch (IOException e) {
            System.out.println("Could not read data files: " + e.getMessage());
        }
    }

    private boolean doLogin() {
        System.out.println("\n--- Login (or type EXIT to quit) ---");
        System.out.print("ID: ");
        String id = input.nextLine().trim();
        if (id.equalsIgnoreCase("EXIT")) {
            System.out.println("Goodbye!");
            System.exit(0);
        }
        System.out.print("Password: ");
        String password = input.nextLine();
        try {
            currentUser = userManager.login(id, password);
            System.out.println("Welcome, " + currentUser.getName() + " ("
                    + currentUser.getRoleDescription() + ")");
            showReminders();
            return true;
        } catch (CampusPulseException e) {
            System.out.println("Login failed: " + e.getMessage());
            return false;
        }
    }

    /** Start-up reminder pop-up (console version). */
    private void showReminders() {
        if (!(currentUser instanceof campuspulse.model.Student)) {
            return;
        }
        Registration[] due = registrationManager.getUpcomingReminders(
                currentUser.getId(), LocalDate.now(), eventManager);
        for (int i = 0; i < due.length; i++) {
            Event e = eventManager.findById(due[i].getEventId());
            if (e != null) {
                System.out.println("REMINDER: " + e.getTitle() + " on "
                        + e.getDate() + " at " + e.getTime() + " ("
                        + e.getVenue() + ")");
            }
        }
    }

    // ----- role menu (built polymorphically from the user) -----

    private void showRoleMenu() {
        String[] items = currentUser.getMenuItems();
        while (true) {
            System.out.println("\n--- Menu for " + currentUser.getName() + " ---");
            for (int i = 0; i < items.length; i++) {
                System.out.println((i + 1) + ". " + items[i]);
            }
            System.out.println((items.length + 1) + ". Logout");
            System.out.print("Choose: ");
            String choice = input.nextLine().trim();
            int number = -1;
            try {
                number = Integer.parseInt(choice);
            } catch (NumberFormatException e) {
                System.out.println("Please enter a number.");
                continue;
            }
            if (number == items.length + 1) {
                saveAll();
                System.out.println("Logged out (data saved).");
                return;
            }
            if (number < 1 || number > items.length) {
                System.out.println("Invalid choice.");
                continue;
            }
            handleMenuChoice(items[number - 1]);
        }
    }

    private void handleMenuChoice(String item) {
        if (item.equals("Event Feed")) {
            showEventFeed();
        } else if (item.equals("My Calendar")) {
            showMyCalendar();
        } else if (item.equals("Create Event")) {
            createEventDemo();
        } else if (item.equals("Registration List")) {
            showRegistrationList();
        } else if (item.equals("Admin Panel")) {
            adminApproveDemo();
        } else {
            System.out.println("(This screen comes with the frontend phase: "
                    + item + ")");
        }
    }

    // ----- simple console screens -----

    private void showEventFeed() {
        Event[] upcoming = eventManager.getUpcomingEvents(LocalDate.now());
        if (upcoming.length == 0) {
            System.out.println("No upcoming events yet.");
            return;
        }
        for (int i = 0; i < upcoming.length; i++) {
            Event e = upcoming[i];
            System.out.println(e.getId() + " | " + e.getTitle() + " | "
                    + e.getDate() + " " + e.getTime() + " | " + e.getVenue()
                    + " | " + e.getCategory() + " | " + e.getFeeDisplay()
                    + " | seats left: "
                    + registrationManager.seatsLeft(eventManager, e));
        }
    }

    private void showMyCalendar() {
        Registration[] mine = registrationManager.getByStudent(currentUser.getId());
        if (mine.length == 0) {
            System.out.println("You have not joined any events yet.");
            return;
        }
        for (int i = 0; i < mine.length; i++) {
            Event e = eventManager.findById(mine[i].getEventId());
            if (e != null) {
                System.out.println(mine[i].getDisplayText() + " -> " + e.getTitle()
                        + " on " + e.getDate() + " " + e.getTime());
            }
        }
        System.out.print("Register for an event? Enter event ID (or - to skip): ");
        String id = input.nextLine().trim();
        if (id.equals("-")) {
            return;
        }
        System.out.print("Reminder (NONE/1H/1D/3D): ");
        String reminder = input.nextLine().trim().toUpperCase();
        System.out.print("Payment reference (or -): ");
        String payment = input.nextLine().trim();
        System.out.print("Team name (or -): ");
        String team = input.nextLine().trim();
        System.out.print("Team size (0 if none): ");
        int size = 0;
        try {
            size = Integer.parseInt(input.nextLine().trim());
        } catch (NumberFormatException e) {
            size = 0;
        }
        try {
            registrationManager.register(currentUser, eventManager, id, reminder,
                    payment, team, size);
            saveAll();
            System.out.println("Registered! (data saved)");
        } catch (CampusPulseException e) {
            System.out.println("Could not register: " + e.getMessage());
        }
    }

    private void createEventDemo() {
        System.out.println("(Full form comes with the AI/frontend phase.)");
        System.out.print("Event title: ");
        String title = input.nextLine().trim();
        try {
            Event e = new campuspulse.model.FreeEvent(
                    eventManager.generateEventId(), title, null, "TBD",
                    "Club Activity", LocalDate.of(2027, 1, 15),
                    java.time.LocalTime.of(10, 0), 50,
                    LocalDate.of(2027, 1, 10), Event.STATUS_PENDING, "-");
            eventManager.createEvent(currentUser, e);
            saveAll();
            System.out.println("Event created as PENDING (ID "
                    + e.getId() + ", data saved).");
        } catch (CampusPulseException e) {
            System.out.println("Could not create: " + e.getMessage());
        }
    }

    private void showRegistrationList() {
        System.out.print("Event ID to list registrations: ");
        String id = input.nextLine().trim();
        Event e = eventManager.findById(id);
        if (e == null) {
            System.out.println("No event with ID " + id);
            return;
        }
        if (!(currentUser instanceof campuspulse.model.ClubAdmin)
                || !((campuspulse.model.ClubAdmin) currentUser).ownsEvent(e)) {
            System.out.println("You can only view registrations for your own club's events.");
            return;
        }
        Registration[] regs = registrationManager.getByEvent(id);
        for (int i = 0; i < regs.length; i++) {
            System.out.println(regs[i].getDisplayText());
        }
        System.out.println("Total: " + regs.length + "/" + e.getCapacity());
    }

    private void adminApproveDemo() {
        Event[] pending = eventManager.getPendingEvents();
        if (pending.length == 0) {
            System.out.println("No pending events.");
            return;
        }
        for (int i = 0; i < pending.length; i++) {
            System.out.println(pending[i].getId() + " | " + pending[i].getTitle()
                    + " (" + pending[i].getClub() + ")");
        }
        System.out.print("Event ID to APPROVE (or -): ");
        String id = input.nextLine().trim();
        if (id.equals("-")) {
            return;
        }
        try {
            eventManager.setStatus(currentUser, id, Event.STATUS_APPROVED);
            saveAll();
            System.out.println("Approved (data saved).");
        } catch (CampusPulseException e) {
            System.out.println("Could not approve: " + e.getMessage());
        }
    }

    /** Saves everything; shows a message if saving fails. */
    private void saveAll() {
        try {
            fileManager.saveAll(userManager, eventManager, registrationManager);
        } catch (IOException e) {
            System.out.println("WARNING: could not save data: " + e.getMessage());
        }
    }
}
