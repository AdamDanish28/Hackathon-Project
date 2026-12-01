package campuspulse.exception;

/** Thrown when deleting or searching for an event (or registration)
 *  ID that does not exist. */
public class EventNotFoundException extends CampusPulseException {

    public EventNotFoundException(String message) {
        super(message);
    }

    public EventNotFoundException() {
        this("Event not found");
    }
}
