package campuspulse.ai;

/**
 * A DRAFT extracted from a messy announcement (the extractor's result).
 * All fields are plain Strings on purpose: the Create Event form shows
 * them as text, the club admin checks and edits them, and only then
 * does the normal event-validation run. An AIResult never creates,
 * approves or publishes an event by itself.
 *
 * A field is empty ("") when the announcement did not mention it -
 * we never guess or invent missing information.
 */
public class AIResult {

    private String title;
    private String date;      // the raw text the AI found (e.g. "12/12/2026")
    private String time;      // e.g. "20:00" or "8pm"
    private String venue;
    private String category;  // one of Event.CATEGORIES (validated by caller)
    private String fee;       // "0", "15", "Free", or "" when unknown
    private String capacity;
    private String deadline;
    private String notes;

    /**
     * True when this draft came from the rule-based fallback instead
     * of the AI (the form should tell the admin - BUSINESS_RULES AI
     * rule 5 and the Phase 5D requirement to indicate fallback use).
     */
    private boolean fromFallback;

    /**
     * Why the AI was not used (e.g. "AI service is unavailable") - shown
     * by the form when fromFallback is true; empty for AI results.
     */
    private String fallbackNote = "";

    /** All fields start empty - the announcement fills what it can. */
    public AIResult() {
        title = "";
        date = "";
        time = "";
        venue = "";
        category = "";
        fee = "";
        capacity = "";
        deadline = "";
        notes = "";
    }

    /** Result with every field set at once (used after parsing the AI line). */
    public AIResult(String title, String date, String time, String venue,
                    String category, String fee, String capacity,
                    String deadline, String notes) {
        this.title = safe(title);
        this.date = safe(date);
        this.time = safe(time);
        this.venue = safe(venue);
        this.category = safe(category);
        this.fee = safe(fee);
        this.capacity = safe(capacity);
        this.deadline = safe(deadline);
        this.notes = safe(notes);
    }

    public String getTitle() { return title; }
    public String getDate() { return date; }
    public String getTime() { return time; }
    public String getVenue() { return venue; }
    public String getCategory() { return category; }
    public String getFee() { return fee; }
    public String getCapacity() { return capacity; }
    public String getDeadline() { return deadline; }
    public String getNotes() { return notes; }

    /** True when the draft was produced by the keyword fallback. */
    public boolean isFromFallback() { return fromFallback; }

    /** Marks/unmarks this draft as fallback-produced. */
    public void setFromFallback(boolean fromFallback) {
        this.fromFallback = fromFallback;
    }

    /** Why the AI was not used ("" when the AI produced the draft). */
    public String getFallbackNote() { return fallbackNote; }

    /** Sets the reason the fallback was used (shown by the form). */
    public void setFallbackNote(String note) {
        this.fallbackNote = note == null ? "" : note;
    }

    public void setTitle(String title) { this.title = safe(title); }
    public void setDate(String date) { this.date = safe(date); }
    public void setTime(String time) { this.time = safe(time); }
    public void setVenue(String venue) { this.venue = safe(venue); }
    public void setCategory(String category) { this.category = safe(category); }
    public void setFee(String fee) { this.fee = safe(fee); }
    public void setCapacity(String capacity) { this.capacity = safe(capacity); }
    public void setDeadline(String deadline) { this.deadline = safe(deadline); }
    public void setNotes(String notes) { this.notes = safe(notes); }

    /** null or "-" placeholders become "" so "unknown" is always empty. */
    private static String safe(String s) {
        if (s == null) {
            return "";
        }
        s = s.trim();
        if (s.equals("-") || s.equalsIgnoreCase("unknown")
                || s.equalsIgnoreCase("n/a")) {
            return "";
        }
        return s;
    }
}
