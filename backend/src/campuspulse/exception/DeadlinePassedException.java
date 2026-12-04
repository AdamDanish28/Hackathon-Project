package campuspulse.exception;

/** Thrown when registering after the registration deadline,
 *  or for an event that has already happened. */
public class DeadlinePassedException extends CampusPulseException {

    public DeadlinePassedException(String message) {
        super(message);
    }

    public DeadlinePassedException() {
        this("Registration deadline has passed");
    }
}
