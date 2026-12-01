package campuspulse.manager;

import java.time.LocalDate;

import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.StorageFullException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.model.ClubAdmin;
import campuspulse.model.Event;
import campuspulse.model.User;

/**
 * Stores all events in a PLAIN ARRAY with a counter (no Collections)
 * and implements the event rules: creating, editing, deleting,
 * approving/rejecting, searching, filtering and sorting.
 */
public class EventManager {

    public static final int MAX_EVENTS = 500;

    private Event[] events = new Event[MAX_EVENTS];
    private int eventCount = 0;

    // ----- adding / deleting (the plan's example code) -----

    public void addEvent(Event e) throws StorageFullException {
        if (eventCount >= events.length) {
            throw new StorageFullException("Maximum " + MAX_EVENTS + " events reached");
        }
        events[eventCount] = e;
        eventCount++;
    }

    public void deleteEvent(String id) throws EventNotFoundException {
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(id)) {
                for (int j = i; j < eventCount - 1; j++) {
                    events[j] = events[j + 1];   // shift left
                }
                events[eventCount - 1] = null;
                eventCount--;
                return;
            }
        }
        throw new EventNotFoundException("No event with ID " + id);
    }

    /**
     * Adds an event created by a user. Enforces: only a Club Admin
     * can create events, only for their own club, the data must be
     * valid, and new events always start PENDING (BUSINESS_RULES.md).
     * Returns the event so the caller can show it.
     */
    public Event createEvent(User actingUser, Event e)
            throws UnauthorizedActionException, InvalidEventDataException,
            StorageFullException {
        if (!(actingUser instanceof ClubAdmin)) {
            throw new UnauthorizedActionException(
                    "Only a Club Admin can create events");
        }
        ClubAdmin admin = (ClubAdmin) actingUser;
        // The club is forced from the admin's profile, not from the form,
        // so an admin can never create an event for another club.
        e.setClub(admin.getClub());
        e.validateCommonData();
        e.setStatus(Event.STATUS_PENDING);
        addEvent(e);
        return e;
    }

    /**
     * Edits (replaces) an event. Only the owning Club Admin can edit
     * their own club's event, and the new data must still be valid.
     * Status resets to PENDING so a System Admin re-checks the change.
     */
    public void updateEvent(User actingUser, Event updated)
            throws UnauthorizedActionException, InvalidEventDataException,
            EventNotFoundException {
        Event existing = findById(updated.getId());
        if (existing == null) {
            throw new EventNotFoundException("No event with ID " + updated.getId());
        }
        if (!(actingUser instanceof ClubAdmin)
                || !((ClubAdmin) actingUser).ownsEvent(existing)) {
            throw new UnauthorizedActionException(
                    "You can only edit events of your own club");
        }
        updated.setClub(existing.getClub());
        updated.validateCommonData();
        updated.setStatus(Event.STATUS_PENDING);
        // copy the edited event into the same array slot
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(updated.getId())) {
                events[i] = updated;
                return;
            }
        }
    }

    /**
     * Deletes an event. A Club Admin may delete only their own club's
     * event; a System Admin may delete any event.
     */
    public void deleteEvent(User actingUser, String id)
            throws UnauthorizedActionException, EventNotFoundException {
        Event existing = findById(id);
        if (existing == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        if (actingUser instanceof ClubAdmin
                && ((ClubAdmin) actingUser).ownsEvent(existing)) {
            deleteEvent(id);   // own club - allowed
        } else if (actingUser.canApproveEvents()) {
            deleteEvent(id);   // System Admin - allowed
        } else {
            throw new UnauthorizedActionException(
                    "You can only delete events of your own club");
        }
    }

    // ----- approval (System Admin only) -----

    public void setStatus(User actingUser, String id, String status)
            throws UnauthorizedActionException, EventNotFoundException {
        if (!actingUser.canApproveEvents()) {
            throw new UnauthorizedActionException(
                    "Only a System Admin can approve or reject events");
        }
        Event e = findById(id);
        if (e == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        e.setStatus(status);
    }

    // ----- searching and filtering -----

    public Event findById(String id) {
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(id)) {
                return events[i];
            }
        }
        return null;
    }

    // ----- loading support (used by FileManager) -----

    /**
     * Adds an event loaded from a file WITHOUT permission checks and
     * WITHOUT resetting its status (the file already tells us the
     * status). Duplicate IDs are rejected so data can never be
     * silently duplicated.
     */
    public void addLoadedEvent(Event e)
            throws StorageFullException, InvalidEventDataException {
        if (e == null) {
            throw new InvalidEventDataException("Event cannot be null");
        }
        if (findById(e.getId()) != null) {
            throw new InvalidEventDataException("Duplicate event ID "
                    + e.getId() + " in data file");
        }
        addEvent(e);
    }

    /**
     * Searches by keyword in title, description, venue and category.
     * Case does not matter. Exact-size result array.
     */
    public Event[] searchByKeyword(String keyword) {
        String lower = keyword.toLowerCase();
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (matches(events[i], lower)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (matches(events[i], lower)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    private boolean matches(Event e, String lowerKeyword) {
        return e.getTitle().toLowerCase().contains(lowerKeyword)
                || e.getDescription().toLowerCase().contains(lowerKeyword)
                || e.getVenue().toLowerCase().contains(lowerKeyword)
                || e.getCategory().toLowerCase().contains(lowerKeyword);
    }

    /** Filters by one of the 7 categories. Exact-size result array. */
    public Event[] filterByCategory(String category) {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getCategory().equalsIgnoreCase(category)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getCategory().equalsIgnoreCase(category)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    /** All APPROVED events (the only ones students can see). */
    public Event[] getApprovedEvents() {
        return filterByStatus(Event.STATUS_APPROVED);
    }

    /** All PENDING events (waiting for a System Admin). */
    public Event[] getPendingEvents() {
        return filterByStatus(Event.STATUS_PENDING);
    }

    private Event[] filterByStatus(String status) {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(status)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(status)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    /**
     * APPROVED events whose date is today or later (upcoming).
     * Sorted by date, then time (simple bubble sort on a copy).
     */
    public Event[] getUpcomingEvents(LocalDate today) {
        Event[] approved = getApprovedEvents();
        int count = 0;
        for (int i = 0; i < approved.length; i++) {
            if (!approved[i].isPast(today)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < approved.length; i++) {
            if (!approved[i].isPast(today)) {
                result[pos] = approved[i];
                pos++;
            }
        }
        sortByDateTime(result);
        return result;
    }

    /** APPROVED events whose date is before today (Past Events). */
    public Event[] getPastEvents(LocalDate today) {
        Event[] approved = getApprovedEvents();
        int count = 0;
        for (int i = 0; i < approved.length; i++) {
            if (approved[i].isPast(today)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < approved.length; i++) {
            if (approved[i].isPast(today)) {
                result[pos] = approved[i];
                pos++;
            }
        }
        sortByDateTime(result);
        return result;
    }

    /** Simple bubble sort by date, then time (first-year friendly). */
    private void sortByDateTime(Event[] list) {
        for (int i = 0; i < list.length; i++) {
            for (int j = 0; j < list.length - 1 - i; j++) {
                boolean later = list[j].getDate().isAfter(list[j + 1].getDate());
                boolean sameDateAndLaterTime = list[j].getDate().isEqual(list[j + 1].getDate())
                        && list[j].getTime().isAfter(list[j + 1].getTime());
                if (later || sameDateAndLaterTime) {
                    Event temp = list[j];
                    list[j] = list[j + 1];
                    list[j + 1] = temp;
                }
            }
        }
    }

    // ----- ID generation -----

    /** Next free event ID, e.g. "E007" if E001-E006 exist. */
    public String generateEventId() {
        int highest = 0;
        for (int i = 0; i < eventCount; i++) {
            String num = events[i].getId().substring(1);   // cut off the "E"
            int value = Integer.parseInt(num);
            if (value > highest) {
                highest = value;
            }
        }
        return String.format("E%03d", highest + 1);
    }

    // ----- access for display and FileManager -----

    public Event[] getEvents() {
        return events;
    }

    public int getEventCount() {
        return eventCount;
    }
}
