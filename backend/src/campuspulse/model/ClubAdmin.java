package campuspulse.model;

/**
 * A Club Admin. Can do everything a Student can view, plus create,
 * edit and delete events for their OWN club only, use the AI
 * extractor and view registration lists for their events.
 */
public class ClubAdmin extends User {

    private final ClubPreferences preferences = new ClubPreferences();

    public ClubPreferences getPreferences() { return preferences; }

    private String club;   // e.g. "PEKOM" - the club this admin belongs to

    public ClubAdmin(String id, String name, String password, String club) {
        super(id, name, password);
        this.club = club;
    }

    public String getClub() {
        return club;
    }

    public void setClub(String club) {
        this.club = club;
    }

    @Override
    public String getRole() {
        return "CLUB_ADMIN";
    }

    @Override
    public String getRoleDescription() {
        return "Club Admin for " + club + " - create and manage your club's events";
    }

    @Override
    public String[] getMenuItems() {
        return new String[] {
            "Event Feed",
            "Create Event",
            "My Club's Events",
            "Registration List"
        };
    }

    @Override
    public boolean canCreateEvents() {
        return true;    // only Club Admins create events
    }

    /** True if this event belongs to this admin's club. */
    public boolean ownsEvent(Event e) {
        return e.getClub().equals(this.club);
    }
}
