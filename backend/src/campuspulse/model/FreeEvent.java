package campuspulse.model;

import campuspulse.exception.InvalidEventDataException;

/**
 * A free event. No extra fields - the shared rules are enough.
 * Extra field in events.txt: "-"
 */
public class FreeEvent extends Event {

    public FreeEvent(String id, String title, String club, String venue, String category,
                     java.time.LocalDate date, java.time.LocalTime time, int capacity,
                     java.time.LocalDate deadline, String status, String description) {
        super(id, title, club, venue, category, date, time, capacity, deadline,
                status, description);
    }

    @Override
    public String getFeeDisplay() {
        return "Free";
    }

    @Override
    public void validateRegistration(Registration r) throws InvalidEventDataException {
        // A free event has no extra rules of its own.
        // The shared rules (capacity, deadline, duplicate, clash)
        // are checked by RegistrationManager in Phase 3.
    }

    @Override
    public String getExtraFileField() {
        return "-";
    }
}
