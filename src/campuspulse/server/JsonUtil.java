package campuspulse.server;

import campuspulse.exception.InvalidFileFormatException;

/**
 * A tiny, dependency-free JSON helper for the Phase 6A web API.
 *
 * WRITING: builds the standard CampusPulse response envelope
 * (success / message / data or errorCode / message) and escapes
 * every text value, so user-typed content can never break the
 * JSON or inject scripts into the browser (XSS defence).
 *
 * READING: parseObject() accepts ONE flat JSON object whose values
 * are strings, numbers, booleans or null - exactly the shape the
 * API needs. It is a real character-by-character parser (handles
 * escape sequences, whitespace, quoting), NOT naive splitting on
 * commas or colons. Anything malformed throws
 * InvalidFileFormatException, which the router turns into HTTP 400.
 *
 * No Collections are used: parsed fields are plain parallel arrays.
 */
public class JsonUtil {

    // =================================================================
    // WRITING JSON
    // =================================================================

    /** Escapes a string so it is safe to place inside "..." in JSON. */
    public static String escape(String s) {
        if (s == null) {
            return "";
        }
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"') {
                out.append("\\\"");
            } else if (c == '\\') {
                out.append("\\\\");
            } else if (c == '\n') {
                out.append("\\n");
            } else if (c == '\r') {
                out.append("\\r");
            } else if (c == '\t') {
                out.append("\\t");
            } else if (c < 0x20) {
                // control chars are written as Unicode escapes
                out.append("\\u00");
                String hex = Integer.toHexString(c);
                if (hex.length() < 2) {
                    hex = "0" + hex;
                }
                out.append(hex);
            } else {
                out.append(c);
            }
        }
        return out.toString();
    }

    /**
     * A successful response body. jsonData may be null (data: null),
     * a single quoted value such as "\"abc\"" or a ready-made object
     * string such as "{\"id\":\"S001\"}".
     */
    public static String success(String message, String jsonData) {
        return "{\"success\":true,\"message\":\"" + escape(message) + "\",\"data\":"
                + (jsonData == null ? "null" : jsonData) + "}";
    }

    /** An error response body with a machine-readable errorCode. */
    public static String error(String errorCode, String message) {
        return "{\"success\":false,\"errorCode\":\"" + escape(errorCode)
                + "\",\"message\":\"" + escape(message) + "\"}";
    }

    /** Builds a JSON object from parallel key/value arrays. */
    public static String object(String[] keys, String[] values) {
        StringBuilder sb = new StringBuilder();
        sb.append('{');
        for (int i = 0; i < keys.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append('"').append(escape(keys[i])).append("\":");
            sb.append(values[i] == null ? "null" : values[i]);
        }
        sb.append('}');
        return sb.toString();
    }

    /** Wraps a value in quotes so callers can pass plain text. */
    public static String quoted(String value) {
        return value == null ? "null" : "\"" + escape(value) + "\"";
    }

    // =================================================================
    // READING JSON (flat object only)
    // =================================================================

    /**
     * Parses one flat JSON object and returns the key/value pairs as
     * parallel arrays: result[i][0] is a key, result[i][1] its value
     * (already unescaped, "" for JSON null).
     *
     * A duplicate key keeps the LAST occurrence (same as browsers).
     * Throws InvalidFileFormatException when the text is not a valid
     * flat object - the message never includes the input itself.
     */
    public static String[][] parseObject(String json)
            throws InvalidFileFormatException {
        if (json == null || json.trim().isEmpty()) {
            throw new InvalidFileFormatException("Request body is empty");
        }
        String s = json;
        int i = skipSpace(s, 0);
        if (i >= s.length() || s.charAt(i) != '{') {
            throw new InvalidFileFormatException(
                    "Malformed JSON: expected an object");
        }
        i++;

        String[] keys = new String[50];
        String[] values = new String[50];
        int count = 0;

        i = skipSpace(s, i);
        if (i < s.length() && s.charAt(i) == '}') {
            i++;
        } else {
            while (true) {
                // ---- key ----
                i = skipSpace(s, i);
                if (i >= s.length() || s.charAt(i) != '"') {
                    throw new InvalidFileFormatException(
                            "Malformed JSON: key must be quoted");
                }
                String key = readString(s, i);
                i = afterString(s, i);
                // ---- colon ----
                i = skipSpace(s, i);
                if (i >= s.length() || s.charAt(i) != ':') {
                    throw new InvalidFileFormatException(
                            "Malformed JSON: expected ':' after key");
                }
                i++;
                // ---- value ----
                i = skipSpace(s, i);
                String value;
                if (i < s.length() && s.charAt(i) == '"') {
                    value = readString(s, i);
                    i = afterString(s, i);
                } else {
                    value = readToken(s, i);   // number/true/false/null
                    i = skipSpace(s, i + value.length());
                    checkToken(value);
                }
                // store (replace duplicate keys in place)
                boolean replaced = false;
                for (int k = 0; k < count; k++) {
                    if (keys[k].equals(key)) {
                        values[k] = value;
                        replaced = true;
                        break;
                    }
                }
                if (!replaced) {
                    if (count >= keys.length) {
                        throw new InvalidFileFormatException(
                                "Malformed JSON: too many fields");
                    }
                    keys[count] = key;
                    values[count] = value;
                    count++;
                }
                // ---- , or } ----
                i = skipSpace(s, i);
                if (i >= s.length()) {
                    throw new InvalidFileFormatException(
                            "Malformed JSON: object not closed");
                }
                if (s.charAt(i) == ',') {
                    i++;
                    continue;
                }
                if (s.charAt(i) == '}') {
                    i++;
                    break;
                }
                throw new InvalidFileFormatException(
                        "Malformed JSON: expected ',' or '}'");
            }
        }

        // only whitespace may follow the closing brace
        if (skipSpace(s, i) != s.length()) {
            throw new InvalidFileFormatException(
                    "Malformed JSON: unexpected characters after object");
        }

        String[][] result = new String[count][2];
        for (int k = 0; k < count; k++) {
            result[k][0] = keys[k];
            result[k][1] = values[k];
        }
        return result;
    }

    /** Finds a value in parseObject() output; null when absent. */
    public static String getValue(String[][] fields, String key) {
        if (fields == null) {
            return null;
        }
        for (int i = 0; i < fields.length; i++) {
            if (fields[i][0].equals(key)) {
                return fields[i][1];
            }
        }
        return null;
    }

    // ----- parser internals -----

    private static int skipSpace(String s, int i) {
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == ' ' || c == '\n' || c == '\r' || c == '\t') {
                i++;
            } else {
                break;
            }
        }
        return i;
    }

    /** Reads the contents of the quoted string starting at i. */
    private static String readString(String s, int i)
            throws InvalidFileFormatException {
        i++;   // skip the opening quote
        StringBuilder out = new StringBuilder();
        while (i < s.length()) {
            char c = s.charAt(i);
            if (c == '"') {
                return out.toString();
            }
            if (c == '\\') {
                i++;
                if (i >= s.length()) {
                    throw new InvalidFileFormatException(
                            "Malformed JSON: unfinished escape");
                }
                char e = s.charAt(i);
                if (e == '"') {
                    out.append('"');
                } else if (e == '\\') {
                    out.append('\\');
                } else if (e == '/') {
                    out.append('/');
                } else if (e == 'n') {
                    out.append('\n');
                } else if (e == 't') {
                    out.append('\t');
                } else if (e == 'r') {
                    out.append('\r');
                } else if (e == 'b') {
                    out.append('\b');
                } else if (e == 'f') {
                    out.append('\f');
                } else if (e == 'u') {
                    if (i + 4 >= s.length()) {
                        throw new InvalidFileFormatException(
                                "Malformed JSON: unfinished \\u escape");
                    }
                    String hex = s.substring(i + 1, i + 5);
                    try {
                        out.append((char) Integer.parseInt(hex, 16));
                        i += 4;
                    } catch (NumberFormatException nfe) {
                        throw new InvalidFileFormatException(
                                "Malformed JSON: bad \\u escape");
                    }
                } else {
                    throw new InvalidFileFormatException(
                            "Malformed JSON: unknown escape");
                }
                i++;
            } else {
                out.append(c);
                i++;
            }
        }
        throw new InvalidFileFormatException(
                "Malformed JSON: string not closed");
    }

    /** Index just past the quoted string starting at i (valid string only). */
    private static int afterString(String s, int i)
            throws InvalidFileFormatException {
        String ignored = readString(s, i);   // validates it
        int j = i + 1;
        while (j < s.length() && s.charAt(j) != '"') {
            if (s.charAt(j) == '\\') {
                j++;   // skip the escaped character
            }
            j++;
        }
        return j + 1;   // past the closing quote
    }

    /** Reads an unquoted token (number, true, false, null). */
    private static String readToken(String s, int i) {
        int j = i;
        while (j < s.length()) {
            char c = s.charAt(j);
            if (c == ',' || c == '}' || c == ' ' || c == '\n' || c == '\r'
                    || c == '\t') {
                break;
            }
            j++;
        }
        return s.substring(i, j);
    }

    /** Only numbers, true, false and null are valid unquoted values. */
    private static void checkToken(String token)
            throws InvalidFileFormatException {
        if (token.equals("true") || token.equals("false")
                || token.equals("null")) {
            return;
        }
        try {
            Double.parseDouble(token);
        } catch (NumberFormatException e) {
            throw new InvalidFileFormatException(
                    "Malformed JSON: invalid value");
        }
    }
}
