package campuspulse.exception;

/** Thrown when login fails with a wrong ID or password. */
public class InvalidLoginException extends CampusPulseException {

    public InvalidLoginException(String message) {
        super(message);
    }

    public InvalidLoginException() {
        this("Wrong ID or password");
    }
}
