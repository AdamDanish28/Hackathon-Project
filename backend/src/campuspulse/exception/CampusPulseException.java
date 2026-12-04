package campuspulse.exception;

/**
 * Parent class of ALL CampusPulse custom exceptions.
 * Extends Exception (a "checked" exception) so every caller must
 * handle it - nothing crashes silently.
 */
public class CampusPulseException extends Exception {

    public CampusPulseException(String message) {
        super(message);
    }

    public CampusPulseException() {
        this("CampusPulse error");
    }
}
