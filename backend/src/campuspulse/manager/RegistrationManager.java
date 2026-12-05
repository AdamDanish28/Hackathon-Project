package campuspulse.manager;

import java.time.LocalDate;

import campuspulse.exception.DeadlinePassedException;
import campuspulse.exception.DuplicateRegistrationException;
import campuspulse.exception.EventClashException;
import campuspulse.exception.EventFullException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.StorageFullException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.model.Event;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.User;

/**
 * Stores all registrations in a PLAIN ARRAY with a counter (no
 * Collections) and implements the full registration rule chain
 * from BUSINESS_RULES.md §3, plus the calendar queries.
 */
public class RegistrationManager {

    public static final int MAX_REGISTRATIONS = 1000;

    private Registration[] registrations = new Registration[MAX_REGISTRATIONS];
    private int registrationCount = 0;
    private Registration[] cancelled = new Registration[MAX_REGISTRATIONS];
    private int cancelledCount = 0;

    public Registration[] getCancelledByStudent(String studentId) {
        int count = 0;
        for (int i = 0; i < cancelledCount; i++) {
            if (cancelled[i].getStudentId().equals(studentId)) count++;
        }
        Registration[] result = new Registration[count];
        int next = 0;
        for (int i = 0; i < cancelledCount; i++) {
            if (cancelled[i].getStudentId().equals(studentId)) result[next++] = cancelled[i];
        }
        return result;
    }

    public Registration[] getCancelledRegistrations() {
        Registration[] result = new Registration[cancelledCount];
        for (int i = 0; i < cancelledCount; i++) result[i] = cancelled[i];
        return result;
    }

    public Registration[] getHistoryByEvent(String eventId) {
        Registration[] active = getByEvent(eventId);
        Registration[] history = new Registration[active.length + cancelledCount];
        int count = 0;
        for (Registration registration : active) history[count++] = registration;
        for (int i = 0; i < cancelledCount; i++) {
            if (cancelled[i].getEventId().equals(eventId)) history[count++] = cancelled[i];
        }
        return java.util.Arrays.copyOf(history, count);
    }

    public void removeParticipant(String eventId, String registrationId, String reason)
            throws EventNotFoundException {
        for (int i = 0; i < registrationCount; i++) {
            Registration registration = registrations[i];
            if (registration.getEventId().equals(eventId) && registration.getRegId().equals(registrationId)) {
                registration.setCancellationReason(reason);
                removeAt(i, true);
                return;
            }
        }
        throw new EventNotFoundException("Active registration not found");
    }

    public void cancelEvent(String eventId) {
        for (int i = registrationCount - 1; i >= 0; i--) {
            if (registrations[i].getEventId().equals(eventId)) {
                registrations[i].setCancellationReason("Event cancelled by the club");
                removeAt(i, true);
            }
        }
    }

    private void removeAt(int index, boolean keepHistory) {
        if (keepHistory) {
            registrations[index].setCancelledOn(LocalDate.now());
            archive(registrations[index]);
        }
        for (int i = index; i < registrationCount - 1; i++) registrations[i] = registrations[i + 1];
        registrations[--registrationCount] = null;
    }

    private void archive(Registration registration) {
        if (cancelledCount == cancelled.length) {
            cancelled = java.util.Arrays.copyOf(cancelled, cancelled.length * 2);
        }
        cancelled[cancelledCount++] = registration;
    }

    // ----- the main registration rule chain -----

    /**
     * Registers a student for an event. Runs every rule in order:
     *  1. event exists
     *  2. user is a student
     *  3. event is APPROVED
     *  4. event is not in the past
     *  5. seats left (capacity)
     *  6. before the registration deadline
     *  7. not already registered (duplicate)
     *  8. no time clash with a joined event
     *  9. reminder is valid
     * 10. event-type rules via validateRegistration (polymorphism:
     *     PaidEvent checks payment, CompetitionEvent checks the team)
     * If ANY rule fails, the matching exception is thrown and
     * NOTHING is stored (a failed operation never changes data).
     */
    public Registration register(User user, EventManager eventManager,
            String eventId, String reminder, String paymentRef,
            String teamName, int teamSize)
            throws EventNotFoundException, UnauthorizedActionException,
            DeadlinePassedException, EventFullException,
            DuplicateRegistrationException, EventClashException,
            InvalidEventDataException, StorageFullException {

        // 1. event must exist
        Event event = eventManager.findById(eventId);
        if (event == null) {
            throw new EventNotFoundException("No event with ID " + eventId);
        }

        // 2. only students register for events
        if (!(user instanceof Student)) {
            throw new UnauthorizedActionException(
                    "Only students can register for events");
        }
        Student student = (Student) user;
        String studentId = student.getId();

        // 3. students can only register for APPROVED events
        if (!event.getStatus().equals(Event.STATUS_APPROVED)) {
            throw new UnauthorizedActionException(
                    "This event is not open for registration (status: "
                    + event.getStatus() + ")");
        }

        // 4. no registering for events that have already happened.
        //    An event later TODAY is still open (BUSINESS_RULES.md §3
        //    closes only past events; the deadline rule decides cutoff).
        LocalDate today = LocalDate.now();
        if (event.isPast(today)) {
            throw new DeadlinePassedException("This event has already happened");
        }

        // 5. capacity check
        if (seatsLeft(eventManager, event) <= 0) {
            throw new EventFullException("Event " + event.getTitle()
                    + " is full (capacity " + event.getCapacity() + ")");
        }

        // 6. deadline check (same-day cutoff comes from here, not rule 4)
        if (today.isAfter(event.getDeadline())) {
            throw new DeadlinePassedException("Registration deadline for "
                    + event.getTitle() + " was " + event.getDeadline());
        }

        // 7. duplicate check
        Registration existing = findRegistration(studentId, eventId);
        if (existing != null) {
            throw new DuplicateRegistrationException("You are already registered for "
                    + event.getTitle());
        }

        // 8. clash check - the new event must not overlap an event
        //    already on the student's calendar
        Registration[] mine = getByStudent(studentId);
        for (int i = 0; i < mine.length; i++) {
            Event joined = eventManager.findById(mine[i].getEventId());
            if (joined != null && event.overlaps(joined)) {
                throw new EventClashException("Event " + event.getTitle()
                        + " clashes with " + joined.getTitle()
                        + " (" + joined.getDate() + " " + joined.getTime() + ")");
            }
        }

        // build the registration, then run the last two checks
        Registration r = new Registration(generateRegId(), studentId, eventId,
                today, reminder, paymentRef, teamName, teamSize);

        // 9. reminder validity (also checks it is before the event starts)
        r.validateReminder(event);

        // 10. event-type rules - POLYMORPHISM: this one call runs
        //     PaidEvent's or CompetitionEvent's own rules
        event.validateRegistration(r);

        // all rules passed - store it
        if (registrationCount >= registrations.length) {
            throw new StorageFullException("Maximum " + MAX_REGISTRATIONS
                    + " registrations reached");
        }
        registrations[registrationCount] = r;
        registrationCount++;
        return r;
}

    // ----- cancellation -----

    /**
     * Cancels a registration. The registration must exist and belong
     * to that student. The array is shifted left, so the seat is
     * free again and the event leaves the calendar.
     */
    public void cancel(User user, String eventId) throws EventNotFoundException {
        cancel(user, eventId, false);
    }

    public void cancelKeepingHistory(User user, String eventId) throws EventNotFoundException {
        cancel(user, eventId, true);
    }

    private void cancel(User user, String eventId, boolean keepHistory)
            throws EventNotFoundException {
        String studentId = user.getId();
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)
                    && registrations[i].getEventId().equals(eventId)) {
                removeAt(i, keepHistory);
                return;
            }
        }
        throw new EventNotFoundException(
                "No registration found for event " + eventId);
    }

    /**
     * Removes every registration for one event (used when a Club
     * Admin deletes an event - BUSINESS_RULES.md R-U2). Without this
     * the saved registrations.txt would reference a deleted event,
     * which FileManager skips with warnings on the next load (the
     * Phase 4 audit's documented ambiguity - resolved here).
     * Returns how many registrations were removed.
     */
    public int removeByEvent(String eventId) {
        int removed = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getEventId().equals(eventId)) {
                for (int j = i; j < registrationCount - 1; j++) {
                    registrations[j] = registrations[j + 1];   // shift left
                }
                registrations[registrationCount - 1] = null;
                registrationCount--;
                removed++;
                i--;   // re-check this slot after the shift
            }
        }
        return removed;
    }

    // ----- calendar queries -----

    /** All registrations of one student (the My Calendar source). */
    public Registration[] getByStudent(String studentId) {
        int count = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)) {
                count++;
            }
        }
        Registration[] result = new Registration[count];
        int pos = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)) {
                result[pos] = registrations[i];
                pos++;
            }
        }
        return result;
    }

    /** All registrations for one event (the club admin's list). */
    public Registration[] getByEvent(String eventId) {
        int count = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getEventId().equals(eventId)) {
                count++;
            }
        }
        Registration[] result = new Registration[count];
        int pos = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getEventId().equals(eventId)) {
                result[pos] = registrations[i];
                pos++;
            }
        }
        return result;
    }

    /** Seats left = capacity minus registrations for this event. */
    public int seatsLeft(EventManager eventManager, Event event) {
        return event.getCapacity() - getByEvent(event.getId()).length;
    }

    /**
     * Registrations whose reminder is "due" today: the event is
     * upcoming and today is the reminder day (the 1-hour reminder
     * counts on the event day itself). Used for the start-up pop-up.
     * Needs the EventManager to look up each event's real date.
     */
    public Registration[] getUpcomingReminders(String studentId, LocalDate today,
            EventManager eventManager) {
        // counted in two passes so the result array is the exact size
        int count = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)
                    && isReminderDue(registrations[i], today, eventManager)) {
                count++;
            }
        }
        Registration[] result = new Registration[count];
        int pos = 0;
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)
                    && isReminderDue(registrations[i], today, eventManager)) {
                result[pos] = registrations[i];
                pos++;
            }
        }
        return result;
    }

    /**
     * True if the reminder fires on `today`. NONE never fires.
     * 1H -> event day, 1D -> event day minus 1, 3D -> event day minus 3.
     * Past events are ignored (their reminder already fired).
     */
    private boolean isReminderDue(Registration r, LocalDate today,
            EventManager eventManager) {
        String reminder = r.getReminder();
        if (reminder == null || reminder.equals(Registration.REMINDER_NONE)) {
            return false;
        }
        Event event = eventManager.findById(r.getEventId());
        if (event == null || event.isPast(today)) {
            return false;
        }
        LocalDate eventDate = event.getDate();
        LocalDate reminderDay;
        if (reminder.equals(Registration.REMINDER_1H)) {
            reminderDay = eventDate;                       // same day as the event
        } else if (reminder.equals(Registration.REMINDER_1D)) {
            reminderDay = eventDate.minusDays(1);          // 1 day before
        } else {
            reminderDay = eventDate.minusDays(3);          // 3 days before
        }
        return reminderDay.equals(today);
    }

    // ----- internal helpers -----

    private Registration findRegistration(String studentId, String eventId) {
        for (int i = 0; i < registrationCount; i++) {
            if (registrations[i].getStudentId().equals(studentId)
                    && registrations[i].getEventId().equals(eventId)) {
                return registrations[i];
            }
        }
        return null;
    }

    /** Next free registration ID, e.g. "R004" if R001-R003 exist. */
    public String generateRegId() {
        int highest = 0;
        for (int i = 0; i < registrationCount; i++) {
            String num = registrations[i].getRegId().substring(1);   // cut off the "R"
            int value = Integer.parseInt(num);
            if (value > highest) {
                highest = value;
            }
        }
        for (int i = 0; i < cancelledCount; i++) {
            int value = Integer.parseInt(cancelled[i].getRegId().substring(1));
            if (value > highest) highest = value;
        }
        return String.format("R%03d", highest + 1);
    }

    // ----- access for display and FileManager -----

    public Registration[] getRegistrations() {
        return registrations;
    }

    public int getRegistrationCount() {
        return registrationCount;
    }

    // ----- loading support (used by FileManager) -----

    /**
     * Adds a registration loaded from a file WITHOUT the rule chain
     * (the registration was already validated when it was made).
     * Checks duplicate IDs, capacity, and that the referenced
     * user/event exist so the data stays consistent.
     */
    public void addLoadedRegistration(Registration r,
            UserManager um, EventManager em)
            throws InvalidEventDataException, StorageFullException {
        if (r == null) {
            throw new InvalidEventDataException("Registration cannot be null");
        }
        if (r.getCancelledOn() != null) {
            if (um.findById(r.getStudentId()) instanceof Student) archive(r);
            return;
        }
        if (findRegistration(r.getStudentId(), r.getEventId()) != null) {
            throw new InvalidEventDataException("Duplicate registration for student "
                    + r.getStudentId() + " and event " + r.getEventId());
        }
        if (um.findById(r.getStudentId()) == null) {
            throw new InvalidEventDataException("Registration " + r.getRegId()
                    + " refers to unknown student " + r.getStudentId());
        }
        if (em.findById(r.getEventId()) == null) {
            throw new InvalidEventDataException("Registration " + r.getRegId()
                    + " refers to unknown event " + r.getEventId());
        }
        if (registrationCount >= registrations.length) {
            throw new StorageFullException("Maximum " + MAX_REGISTRATIONS
                    + " registrations reached");
        }
        registrations[registrationCount] = r;
        registrationCount++;
    }
}
