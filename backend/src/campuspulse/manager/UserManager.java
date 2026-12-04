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
        User user = findByIdOrEmail(id);
        if (user != null && user.getPassword().equals(password)) {
            return user;   // login OK
        }
        throw new InvalidLoginException("Wrong ID or password");
    }

    /**
     * Finds a user by ID, or - when the text looks like an email
     * (contains '@') - by email instead (rule BR-11.4). Returns null
     * when nobody matches.
     */
    public User findByIdOrEmail(String loginText) {
        if (loginText == null || loginText.trim().isEmpty()) {
            return null;
        }
        String text = loginText.trim();
        if (text.indexOf('@') >= 0) {
            for (int i = 0; i < userCount; i++) {
                if (users[i].matchesEmail(text)) {
                    return users[i];
                }
            }
            return null;
        }
        return findById(text);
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

    // ----- self-service registration (web login page, Phase 7) -----

    /**
     * Creates a new user from the web registration form, with all
     * rules checked here in the backend (BR-11.5..11.10):
     * required fields, valid UM email format, email not already used,
     * password length, storage limit. Returns the stored user so the
     * caller can start a session immediately.
     */
    public User register(String name, String email, String password,
            String role) throws InvalidEventDataException, StorageFullException {
        if (name == null || name.trim().isEmpty()) {
            throw new InvalidEventDataException("Full name is required");
        }
        if (email == null || !isValidUmEmail(email.trim())) {
            throw new InvalidEventDataException(
                    "Please use a valid UM email (e.g. user@siswa.um.edu.my)");
        }
        String normalizedEmail = email.trim().toLowerCase();
        if (findByEmail(normalizedEmail) != null) {
            throw new InvalidEventDataException(
                    "An account with this email already exists");
        }
        if (password == null || password.length() < 6) {
            throw new InvalidEventDataException(
                    "Password must be at least 6 characters");
        }
        if (role != null && !role.equals("STUDENT") && !role.equals("CLUB_ADMIN")) {
            throw new InvalidEventDataException(
                    "Accounts can only be created for Student or Club Admin");
        }

        String id = nextUserId(role);
        User user;
        if ("CLUB_ADMIN".equals(role)) {
            user = new campuspulse.model.ClubAdmin(id, name.trim(), password,
                    deriveClubName(normalizedEmail));
        } else {
            user = new campuspulse.model.Student(id, name.trim(), password, "-");
        }
        user.setEmail(normalizedEmail);
        addUser(user);
        return user;
    }

    /**
     * Next free user ID for a role, e.g. "S007" when S001-S006 exist.
     * IDs keep their one-letter prefix and 3 digits (BR-7.4).
     */
    public String nextUserId(String role) {
        String prefix = "CLUB_ADMIN".equals(role) ? "C" : "S";
        char prefixChar = prefix.charAt(0);
        int highest = 0;
        for (int i = 0; i < userCount; i++) {
            String uid = users[i].getId();
            if (uid.length() == 4 && uid.charAt(0) == prefixChar) {
                try {
                    int value = Integer.parseInt(uid.substring(1));
                    if (value > highest) {
                        highest = value;
                    }
                } catch (NumberFormatException e) {
                    // non-numeric ID from another format: ignore it
                }
            }
        }
        return String.format("%s%03d", prefix, highest + 1);
    }

    /**
     * True when the text is a plausible Universiti Malaya address:
     * local part, @, and a domain ending in "um.edu.my"
     * (covers siswa.um.edu.my and staff um.edu.my).
     */
    public boolean isValidUmEmail(String email) {
        if (email == null || email.isEmpty()) {
            return false;
        }
        int at = email.indexOf('@');
        return at > 0 && email.indexOf('@', at + 1) < 0
                && email.endsWith("@um.edu.my")
                || at > 0 && email.indexOf('@', at + 1) < 0
                        && email.endsWith(".um.edu.my");
    }

    /** Returns the user with this email (exact, lowercase), or null. */
    public User findByEmail(String email) {
        if (email == null || email.trim().isEmpty()) {
            return null;
        }
        String target = email.trim().toLowerCase();
        for (int i = 0; i < userCount; i++) {
            if (users[i].matchesEmail(target)) {
                return users[i];
            }
        }
        return null;
    }

    /**
     * Derives a club name for a new club admin from the local part of
     * their email: "pekom@um.edu.my" -> "PEKOM" (fallback "CLUB").
     * A system admin can rename the club later (club management).
     */
    private String deriveClubName(String email) {
        String local = email.substring(0, email.indexOf('@'));
        String club = local.replaceFirst("[^a-z0-9]+$", "");
        if (club.isEmpty()) {
            return "CLUB";
        }
        return club.toUpperCase();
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
