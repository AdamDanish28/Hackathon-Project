package campuspulse.model;

/**
 * A Student user. Can browse, register, cancel, use the calendar
 * and ask the AI questions - but NOT create or approve events.
 */
public class Student extends User {

    private String[] interests = new String[0];
    private int interestCount;

    private StudentPreferences preferences = new StudentPreferences();

    public StudentPreferences getPreferences() {
        return preferences;
    }

    public Student(String id, String name, String password, String interests) {
        super(id, name, password);
        setInterests(interests);
    }

    public String getInterests() {
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < interestCount; i++) {
            if (i > 0) result.append(',');
            result.append(interests[i]);
        }
        return result.toString();
    }

    public void setInterests(String interests) {
        this.interests = interests == null || interests.isBlank() || interests.equals("-") ? new String[0] : interests.split(",");
        interestCount = this.interests.length;
    }

    @Override
    public String getRole() {
        return "STUDENT";
    }

    @Override
    public String getRoleDescription() {
        return "Student - browse, search, register and ask EVA";
    }

    @Override
    public String[] getMenuItems() {
        return new String[] {
            "Home", "Explore Events", "My Registrations", "My Calendar",
            "Submit Event Request", "Ask EVA", "Notifications", "My Profile", "Settings"
        };
    }

    /**
     * True if this student's interests match the event's category
     * or title (used to highlight events in the feed).
     * Simple String check - no advanced tools needed.
     */
    public boolean highlightEvent(Event e) {
        for (int i = 0; i < interestCount; i++) {
            String interest = interests[i].trim();
            if (!interest.isEmpty() && (interest.equalsIgnoreCase(e.getCategory())
                    || (!Event.isValidCategory(interest) && e.getTitle().toLowerCase(java.util.Locale.ROOT)
                            .contains(interest.toLowerCase(java.util.Locale.ROOT))))) {
                return true;
            }
        }
        return false;
    }
}
