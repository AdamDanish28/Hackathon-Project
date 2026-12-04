package campuspulse.exception;

/** Thrown when a storage array (events, users, registrations) is full. */
public class StorageFullException extends CampusPulseException {

    public StorageFullException(String message) {
        super(message);
    }

    public StorageFullException() {
        this("Storage is full");
    }
}
