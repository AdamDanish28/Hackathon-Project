package campuspulse.model;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

/**
 * One registration: a student joined an event.
 * Stores the extra details the different event types need
 * (payment reference for paid events, team details for
 * competitions) so one class serves all event types.
 */
public class Registration {

    // allowed reminder choices
    public static final String REMINDER_NONE = "NONE";
    public static final String REMINDER_1H = "1H";
    public static final String REMINDER_1D = "1D";
    public static final String REMINDER_3D = "3D";

    private String regId;       // e.g. R001
    private String studentId;   // e.g. S001
    private String eventId;     // e.g. E001
    private LocalDate date;     // when the registration was made
    private String reminder;    // NONE / 1H / 1D / 3D
    private String paymentRef;  // paid events only, else "-"
    private String teamName;    // competitions only, else "-"
    private LocalDate cancelledOn;
    private String cancellationReason = "";
    private boolean manuallyAdded;
    private String conflict = "";
    private String conflictAt = "";

    public String getCancellationReason() { return cancellationReason; }
    public void setCancellationReason(String reason) { cancellationReason = reason; }
    public boolean isManuallyAdded() { return manuallyAdded; }
    public void setManuallyAdded(boolean value) { manuallyAdded = value; }
    public String getConflict() { return conflict; }
    public String getConflictAt() { return conflictAt; }
    public void setConflict(String message, String timestamp) { conflict = message; conflictAt = timestamp; }

    public LocalDate getCancelledOn() { return cancelledOn; }
    public void setCancelledOn(LocalDate value) { cancelledOn = value; }

    private int teamSize;       // competitions only, else 0

    public Registration(String regId, String studentId, String eventId, LocalDate date,
                        String reminder, String paymentRef, String teamName, int teamSize) {
        this.regId = regId;
        this.studentId = studentId;
        this.eventId = eventId;
        this.date = date;
        this.reminder = reminder;
        this.paymentRef = paymentRef;
        this.teamName = teamName;
        this.teamSize = teamSize;
    }

    /**
     * Reminder validation (BUSINESS_RULES.md §6):
     * must be one of the 4 choices, the event must not have started,
     * and the reminder must fire before the event starts. Time is
     * measured precisely with LocalDateTime + ChronoUnit hours, so a
     * 1-hour reminder works for an event later today, and a 1-day
     * reminder for an event in 2 hours is correctly rejected.
     */
    public void validateReminder(Event event) throws
            campuspulse.exception.InvalidEventDataException {
        if (!isValidReminder(reminder)) {
            throw new campuspulse.exception.InvalidEventDataException(
                    "Reminder must be NONE, 1H, 1D or 3D (you gave: " + reminder + ")");
        }
        if (reminder.equals(REMINDER_NONE)) {
            return;   // no reminder - nothing else to check
        }
        // the moment the event starts (date + time together)
        LocalDateTime eventStart = event.getDate().atTime(event.getTime());
        LocalDateTime now = LocalDateTime.now();
        if (!eventStart.isAfter(now)) {
            throw new campuspulse.exception.InvalidEventDataException(
                    "A reminder can only be set for an upcoming event");
        }
        // whole hours between now and the event start
        long hoursUntil = ChronoUnit.HOURS.between(now, eventStart);
        if (reminder.equals(REMINDER_1H) && hoursUntil < 1) {
            throw new campuspulse.exception.InvalidEventDataException(
                    "A 1-hour reminder must be set at least 1 hour before "
                    + "the event starts");
        }
        if (reminder.equals(REMINDER_1D) && hoursUntil < 24) {
            throw new campuspulse.exception.InvalidEventDataException(
                    "A 1-day reminder must be set at least 24 hours before "
                    + "the event starts");
        }
        if (reminder.equals(REMINDER_3D) && hoursUntil < 72) {
            throw new campuspulse.exception.InvalidEventDataException(
                    "A 3-day reminder must be set at least 3 days before "
                    + "the event starts");
        }
    }

    /** True if the reminder value is one of the 4 allowed. */
    public static boolean isValidReminder(String reminder) {
        return REMINDER_NONE.equals(reminder) || REMINDER_1H.equals(reminder)
                || REMINDER_1D.equals(reminder) || REMINDER_3D.equals(reminder);
    }

    /** Simple display text for lists and testing. */
    public String getDisplayText() {
        return regId + ": " + studentId + " -> " + eventId
                + " (reminder " + reminder + ")";
    }

    /**
     * The line saved in registrations.txt:
     * RegID|StudentID|EventID|Date|reminder;payment;teamName;teamSize
     */
    public String getFileLine() {
        return regId + "|" + studentId + "|" + eventId + "|" + date
                + "|" + reminder + ";" + paymentRef + ";" + teamName + ";" + teamSize
                + "|" + (cancelledOn == null ? "" : cancelledOn) + "|" + clean(cancellationReason)
                + "|" + manuallyAdded + "|" + clean(conflict) + "|" + conflictAt;
    }

    private String clean(String text) {
        return text.replace('|', '/').replace('\n', ' ').replace('\r', ' ');
    }

    // ----- simple getters and setters -----

    public String getRegId() {
        return regId;
    }

    public void setRegId(String regId) {
        this.regId = regId;
    }

    public String getStudentId() {
        return studentId;
    }

    public void setStudentId(String studentId) {
        this.studentId = studentId;
    }

    public String getEventId() {
        return eventId;
    }

    public void setEventId(String eventId) {
        this.eventId = eventId;
    }

    public LocalDate getDate() {
        return date;
    }

    public void setDate(LocalDate date) {
        this.date = date;
    }

    public String getReminder() {
        return reminder;
    }

    public void setReminder(String reminder) {
        this.reminder = reminder;
    }

    public String getPaymentRef() {
        return paymentRef;
    }

    public void setPaymentRef(String paymentRef) {
        this.paymentRef = paymentRef;
    }

    public String getTeamName() {
        return teamName;
    }

    public void setTeamName(String teamName) {
        this.teamName = teamName;
    }

    public int getTeamSize() {
        return teamSize;
    }

    public void setTeamSize(int teamSize) {
        this.teamSize = teamSize;
    }
}
