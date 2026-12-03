package campuspulse.server;

import java.security.SecureRandom;

import campuspulse.model.User;

/**
 * Server-side session management for the Phase 6A web API.
 *
 * A login creates a session with an unpredictable token (128 random
 * bits from SecureRandom, hex-encoded). The browser only ever sees
 * the token inside an HttpOnly cookie - JavaScript cannot read it.
 * Sessions expire automatically after SESSION_LIFETIME_MINUTES and
 * are kept in a PLAIN ARRAY with a counter (FOP rule: no HashMap,
 * no ArrayList). Sessions do NOT survive a server restart, which is
 * acceptable for this project (documented in PHASE_6A_REPORT.md).
 */
public class SessionManager {

    /** How long a session stays valid after login / last use. */
    public static final int SESSION_LIFETIME_MINUTES = 60;

    /** Maximum simultaneous sessions (matches backend array limits). */
    public static final int MAX_SESSIONS = 500;

    private String[] tokens = new String[MAX_SESSIONS];
    private User[] users = new User[MAX_SESSIONS];
    private long[] lastUsedMillis = new long[MAX_SESSIONS];
    private int sessionCount = 0;

    private final SecureRandom random = new SecureRandom();

    /**
     * Creates a session for the logged-in user and returns the new
     * session token. Returns null if the session array is full.
     */
    public String createSession(User user) {
        if (sessionCount >= MAX_SESSIONS) {
            // reclaim expired slots first, then give up
            removeExpired();
        }
        if (sessionCount >= MAX_SESSIONS) {
            return null;
        }
        byte[] bytes = new byte[16];   // 128 random bits
        random.nextBytes(bytes);
        String token = toHex(bytes);
        tokens[sessionCount] = token;
        users[sessionCount] = user;
        lastUsedMillis[sessionCount] = System.currentTimeMillis();
        sessionCount++;
        return token;
    }

    /**
     * Returns the logged-in user for this token, or null when the
     * token is unknown, already logged out, or expired.
     */
    public User getUser(String token) {
        if (token == null || token.isEmpty()) {
            return null;
        }
        removeExpired();
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i].equals(token)) {
                lastUsedMillis[i] = System.currentTimeMillis();
                return users[i];
            }
        }
        return null;
    }

    /** Invalidates the session with this token (logout). */
    public void removeSession(String token) {
        if (token == null) {
            return;
        }
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i].equals(token)) {
                for (int j = i; j < sessionCount - 1; j++) {
                    tokens[j] = tokens[j + 1];
                    users[j] = users[j + 1];
                    lastUsedMillis[j] = lastUsedMillis[j + 1];
                }
                tokens[sessionCount - 1] = null;
                users[sessionCount - 1] = null;
                sessionCount--;
                return;
            }
        }
    }

    /** Number of currently valid sessions (for tests/monitoring). */
    public int getSessionCount() {
        removeExpired();
        return sessionCount;
    }

    /**
     * TEST-ONLY helper (used by Phase6ATest): pretends that every
     * existing session was last used 'minutes' minutes ago, so
     * expiration can be tested without waiting in real time.
     */
    void ageAllSessions(long minutes) {
        long shift = minutes * 60L * 1000L;
        for (int i = 0; i < sessionCount; i++) {
            lastUsedMillis[i] -= shift;
        }
    }

    /** Deletes every session whose lifetime has passed. */
    private void removeExpired() {
        long cutoff = System.currentTimeMillis()
                - SESSION_LIFETIME_MINUTES * 60L * 1000L;
        for (int i = 0; i < sessionCount; i++) {
            if (lastUsedMillis[i] < cutoff) {
                for (int j = i; j < sessionCount - 1; j++) {
                    tokens[j] = tokens[j + 1];
                    users[j] = users[j + 1];
                    lastUsedMillis[j] = lastUsedMillis[j + 1];
                }
                tokens[sessionCount - 1] = null;
                users[sessionCount - 1] = null;
                sessionCount--;
                i--;   // re-check this slot after the shift
            }
        }
    }

    /** Lowercase hex encoding of random bytes (first-year simple). */
    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < bytes.length; i++) {
            int value = bytes[i] & 0xFF;
            sb.append(Character.forDigit(value >>> 4, 16));
            sb.append(Character.forDigit(value & 0xF, 16));
        }
        return sb.toString();
    }
}
