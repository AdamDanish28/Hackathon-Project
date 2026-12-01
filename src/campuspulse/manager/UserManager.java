package campuspulse.manager;

import campuspulse.exception.EventNotFoundException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.InvalidLoginException;
import campuspulse.exception.StorageFullException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.model.User;

/**
 * Stores all users in a PLAIN ARRAY with a counter (no Collections,
 * as required by the FOP brief) and handles login, adding, deleting
 * and searching users.
 */
public class UserManager {

    public static final int MAX_USERS = 500;

    private User[] users = new User[MAX_USERS];
    private int userCount = 0;

    // ----- login (BUSINESS_RULES.md §5) -----

    /**
     * Checks the ID and password. The SAME message is used for a
     * wrong ID and a wrong password, so we never reveal which part
     * was wrong.
     */
    public User login(String id, String password) throws InvalidLoginException {
        for (int i = 0; i < userCount; i++) {
            if (users[i].getId().equals(id)) {
                if (users[i].getPassword().equals(password)) {
                    return users[i];   // login OK
                }
                break;   // ID found but password wrong
            }
        }
        throw new InvalidLoginException("Wrong ID or password");
    }

    // ----- adding and deleting users -----

    /** Adds a user. The ID must be unique and the array must not be full. */
    public void addUser(User user) throws StorageFullException, InvalidEventDataException {
        if (user == null) {
            throw new InvalidEventDataException("User cannot be null");
        }
        if (findById(user.getId()) != null) {
            throw new InvalidEventDataException("User ID " + user.getId()
                    + " already exists");
        }
        if (userCount >= users.length) {
            throw new StorageFullException("Maximum " + MAX_USERS + " users reached");
        }
        users[userCount] = user;
        userCount++;
    }

    /** Deletes a user (plain version, used by file loading/tests). */
    public void deleteUser(String id) throws EventNotFoundException {
        for (int i = 0; i < userCount; i++) {
            if (users[i].getId().equals(id)) {
                for (int j = i; j < userCount - 1; j++) {
                    users[j] = users[j + 1];   // shift everything left
                }
                users[userCount - 1] = null;
                userCount--;
                return;
            }
        }
        throw new EventNotFoundException("No user with ID " + id);
    }

    /** Deletes a user - only a System Admin may do this (permission check). */
    public void deleteUser(User actingUser, String id)
            throws UnauthorizedActionException, EventNotFoundException {
        if (!actingUser.canManageUsers()) {
            throw new UnauthorizedActionException(
                    "Only a System Admin can manage users");
        }
        deleteUser(id);
    }

    // ----- searching -----

    /** Returns the user with this ID, or null if not found. */
    public User findById(String id) {
        for (int i = 0; i < userCount; i++) {
            if (users[i].getId().equals(id)) {
                return users[i];
            }
        }
        return null;
    }

    /**
     * Finds users whose name contains the search text (case does not
     * matter). Returns an exact-size array (its length IS the count).
     */
    public User[] searchByName(String text) {
        int count = 0;
        for (int i = 0; i < userCount; i++) {
            if (users[i].getName().toLowerCase().contains(text.toLowerCase())) {
                count++;
            }
        }
        User[] result = new User[count];
        int pos = 0;
        for (int i = 0; i < userCount; i++) {
            if (users[i].getName().toLowerCase().contains(text.toLowerCase())) {
                result[pos] = users[i];
                pos++;
            }
        }
        return result;
    }

    // ----- access for display and FileManager -----

    public User[] getUsers() {
        return users;
    }

    public int getUserCount() {
        return userCount;
    }

    // ----- loading support (used by FileManager) -----

    /**
     * Adds a user loaded from a file WITHOUT the System Admin
     * permission check (loading has no acting user). The plain
     * addUser already checks duplicate IDs and capacity.
     */
    public void addLoadedUser(User u)
            throws StorageFullException, InvalidEventDataException {
        addUser(u);
    }
}
