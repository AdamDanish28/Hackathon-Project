package campuspulse.exception;

/** Thrown when a new event overlaps an event already on the
 *  student's calendar. */
public class EventClashException extends CampusPulseException {

    public EventClashException(String message) {
        super(message);
    }

    public EventClashException() {
        this("This event clashes with another event on your calendar");
    }
}
