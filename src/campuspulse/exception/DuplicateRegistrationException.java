package campuspulse.exception;

/** Thrown when a student registers twice for the same event. */
public class DuplicateRegistrationException extends CampusPulseException {

    public DuplicateRegistrationException(String message) {
        super(message);
    }

    public DuplicateRegistrationException() {
        this("You are already registered for this event");
    }
}
