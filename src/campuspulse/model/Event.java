package campuspulse.model;

import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.InvalidEventDataException;

/**
 * Parent class for all events (abstract - only FreeEvent,
 * PaidEvent or CompetitionEvent objects can be created).
 *
 * Holds the fields every event shares. The abstract methods
 * (getFeeDisplay, validateRegistration, getExtraFileField) are
 * overridden differently by each subclass - this is the second
 * polymorphism demonstration required by the FOP brief.
 */
public abstract class Event {

    // allowed categories (checked in validateCommonData)
    public static final String[] CATEGORIES = {
        "Academic Talk", "Workshop", "Competition", "Sports",
        "Club Activity", "Career", "Volunteering"
    };

    // event statuses
    public static final String STATUS_PENDING = "PENDING";
    public static final String STATUS_APPROVED = "APPROVED";
    public static final String STATUS_REJECTED = "REJECTED";

    private String id;          // e.g. E001
    private String title;
    private String club;        // the club that owns this event
    private String venue;
    private String category;
    private LocalDate date;     // yyyy-MM-dd
    private LocalTime time;     // HH:mm (24-hour)
    private int capacity;       // maximum seats
    private LocalDate deadline; // registration deadline
    private String status;      // PENDING / APPROVED / REJECTED
    private String description;

    public Event(String id, String title, String club, String venue, String category,
                 LocalDate date, LocalTime time, int capacity, LocalDate deadline,
                 String status, String description) {
        this.id = id;
        this.title = title;
        this.club = club;
        this.venue = venue;
        this.category = category;
        this.date = date;
        this.time = time;
        this.capacity = capacity;
        this.deadline = deadline;
        this.status = status;
        this.description = description;
    }

    /**
     * Checks the rules every event type shares (BUSINESS_RULES.md §4).
     * Called when an event is created or edited.
     * Throws InvalidEventDataException with a clear message.
     */
    public void validateCommonData() throws InvalidEventDataException {
        if (title == null || title.trim().isEmpty()) {
            throw new InvalidEventDataException("Event title cannot be blank");
        }
        if (venue == null || venue.trim().isEmpty()) {
            throw new InvalidEventDataException("Event venue cannot be blank");
        }
        if (date == null) {
            throw new InvalidEventDataException("Event date is required");
        }
        if (date.isBefore(LocalDate.now())) {
            throw new InvalidEventDataException(
                    "Event date must be in the future (you gave " + date + ")");
        }
        if (time == null) {
            throw new InvalidEventDataException("Event time is required");
        }
        if (capacity < 1) {
            throw new InvalidEventDataException("Capacity must be at least 1");
        }
        if (deadline == null) {
            throw new InvalidEventDataException("Registration deadline is required");
        }
        if (deadline.isAfter(date)) {
            throw new InvalidEventDataException("Registration deadline cannot be after the event date");
        }
        if (!isValidCategory(category)) {
            throw new InvalidEventDataException("Category must be one of: "
                    + joinCategories());
        }
    }

    /** True if the given category is one of the 7 allowed. */
    public static boolean isValidCategory(String category) {
        for (int i = 0; i < CATEGORIES.length; i++) {
            if (CATEGORIES[i].equalsIgnoreCase(category)) {
                return true;
            }
        }
        return false;
    }

    private static String joinCategories() {
        String result = "";
        for (int i = 0; i < CATEGORIES.length; i++) {
            if (i > 0) {
                result = result + ", ";
            }
            result = result + CATEGORIES[i];
        }
        return result;
    }

    /**
     * True if this event happens in the past on the given day.
     * (Used by the "Past Events" rule and registration checks.)
     */
    public boolean isPast(LocalDate today) {
        return date.isBefore(today);
    }

    /**
     * True if this event overlaps another event in TIME.
     * Events have no end-time field, so we assume every event
     * lasts 2 hours (documented assumption in REQUIREMENTS.md Q5
     * gap-fill notes). Overlap = same date and time ranges intersect.
     */
    public boolean overlaps(Event other) {
        if (!this.date.equals(other.date)) {
            return false;   // different days can never clash
        }
        int thisStart = this.time.getHour() * 60 + this.time.getMinute();
        int otherStart = other.time.getHour() * 60 + other.time.getMinute();
        final int DURATION = 120;   // minutes (2 hours)
        return thisStart < otherStart + DURATION
                && otherStart < thisStart + DURATION;
    }

    // ----- abstract methods: each event subclass provides these -----

    /** "Free", "RM15.00" or a competition variant - shown on cards. */
    public abstract String getFeeDisplay();

    /** Runs this event type's own registration rules. */
    public abstract void validateRegistration(Registration r)
            throws InvalidEventDataException;

    /** The Extra field written to events.txt: "-", "PAID: 15.00" or "COMP: 2;4;RM500". */
    public abstract String getExtraFileField();

    // ----- simple getters and setters -----

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getClub() {
        return club;
    }

    public void setClub(String club) {
        this.club = club;
    }

    public String getVenue() {
        return venue;
    }

    public void setVenue(String venue) {
        this.venue = venue;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public LocalTime getTime() {
        return time;
    }

    public void setTime(LocalTime time) {
        this.time = time;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public LocalDate getDeadline() {
        return deadline;
    }

    public void setDeadline(LocalDate deadline) {
        this.deadline = deadline;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }
}
