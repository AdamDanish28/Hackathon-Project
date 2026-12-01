package campuspulse.exception;

/** Thrown while loading a data file when a line is broken
 *  (wrong number of fields, unreadable values). Caught in
 *  FileManager: the line is skipped and reported. */
public class InvalidFileFormatException extends CampusPulseException {

    public InvalidFileFormatException(String message) {
        super(message);
    }

    public InvalidFileFormatException() {
        this("A line in the data file is broken");
    }
}
