package campuspulse.exception;

/** Thrown when the AI service cannot be reached (no internet,
 *  HTTP error, invalid API key). Callers fall back to the
 *  keyword-based fallback. */
public class AIServiceException extends CampusPulseException {

    public AIServiceException(String message) {
        super(message);
    }

    public AIServiceException() {
        this("AI service is unavailable");
    }
}
