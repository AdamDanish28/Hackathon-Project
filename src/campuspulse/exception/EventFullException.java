package campuspulse.exception;

/** Thrown when an event's registrations have reached its capacity. */
public class EventFullException extends CampusPulseException {

    public EventFullException(String message) {
        super(message);
    }

    public EventFullException() {
        this("Event is full");
    }
}
