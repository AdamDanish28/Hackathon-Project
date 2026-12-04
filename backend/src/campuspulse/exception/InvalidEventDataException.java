package campuspulse.exception;

/** Thrown when event data is invalid (blank fields, bad date,
 *  missing payment reference, bad team details, bad reminder). */
public class InvalidEventDataException extends CampusPulseException {

    public InvalidEventDataException(String message) {
        super(message);
    }

    public InvalidEventDataException() {
        this("Event data is invalid");
    }
}
