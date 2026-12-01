package campuspulse.model;

/**
 * Parent class for all users of CampusPulse (abstract - you can
 * never create a "plain" User, only a Student, ClubAdmin or
 * SystemAdmin).
 *
 * The subclasses override getRole(), getRoleDescription() and
 * getMenuItems() - that is our INHERITANCE + POLYMORPHISM
 * requirement from the FOP brief.
 */
public abstract class User {

    private String id;        // e.g. S001, C001, A001
    private String name;      // full name
    private String password;  // login password (plain text per the project plan)

    public User(String id, String name, String password) {
        this.id = id;
        this.name = name;
        this.password = password;
    }

    // ----- simple getters and setters -----

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    // ----- abstract methods: every subclass must provide these -----

    /** "STUDENT", "CLUB_ADMIN" or "SYSTEM_ADMIN". */
    public abstract String getRole();

    /** A human-readable description shown in menus and reports. */
    public abstract String getRoleDescription();

    /** The menu items this user sees after login (polymorphism:
     *  the same call gives a different menu for each role). */
    public abstract String[] getMenuItems();

    // ----- permission checks (overridden only where true) -----

    /** True only for Club Admins. */
    public boolean canCreateEvents() {
        return false;
    }

    /** True only for System Admins. */
    public boolean canApproveEvents() {
        return false;
    }

    /** True only for System Admins. */
    public boolean canManageUsers() {
        return false;
    }

    /** True if this user can see the student view of events. */
    public boolean canViewEvents() {
        return true;   // all three roles can view events
    }
}
