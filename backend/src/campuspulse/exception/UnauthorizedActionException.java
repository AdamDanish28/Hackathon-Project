package campuspulse.exception;

/** Thrown when a user tries an action their role cannot do,
 *  or a club admin touches another club's event. */
public class UnauthorizedActionException extends CampusPulseException {

    public UnauthorizedActionException(String message) {
        super(message);
    }

    public UnauthorizedActionException() {
        this("You are not allowed to do this action");
    }
}
