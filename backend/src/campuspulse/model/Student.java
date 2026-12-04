package campuspulse.model;

/**
 * A Student user. Can browse, register, cancel, use the calendar
 * and ask the AI questions - but NOT create or approve events.
 */
public class Student extends User {

    private String interests;   // e.g. "coding,sports" - used to highlight
                                // matching events in the feed (light feature)

    public Student(String id, String name, String password, String interests) {
        super(id, name, password);
        this.interests = interests;
    }

    public String getInterests() {
        return interests;
    }

    public void setInterests(String interests) {
        this.interests = interests;
    }

    @Override
    public String getRole() {
        return "STUDENT";
    }

    @Override
    public String getRoleDescription() {
        return "Student - browse, search, register and ask CampusPulse";
    }

    @Override
    public String[] getMenuItems() {
        return new String[] {
            "Event Feed",
            "My Calendar",
            "Ask CampusPulse"
        };
    }

    /**
     * True if this student's interests match the event's category
     * or title (used to highlight events in the feed).
     * Simple String check - no advanced tools needed.
     */
    public boolean highlightEvent(Event e) {
        if (interests == null || interests.isEmpty()) {
            return false;
        }
        String lower = interests.toLowerCase();
        return lower.contains(e.getCategory().toLowerCase())
                || lower.contains(e.getTitle().toLowerCase());
    }
}
