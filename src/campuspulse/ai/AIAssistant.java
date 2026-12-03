package campuspulse.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;

import campuspulse.exception.AIServiceException;
import campuspulse.exception.AIResponseException;

/**
 * The ONLY class in CampusPulse that talks to the internet.
 * It sends a prompt to the ILMU API (OpenAI-compatible
 * "chat completions" endpoint) and returns the reply text.
 *
 * Phase 5B: connection layer only - constructor + config lookup +
 * the private askAI() helper, tested with one live request.
 * The five public AI features (extractAnnouncement, categorise,
 * translate, askCampusPulse, weeklySummary) come in Phase 5C.
 *
 * Security rules obeyed here:
 * - the API key comes from the ILMU_API_KEY environment variable or
 *   config.txt (never hardcoded in this file);
 * - the key is used only inside the Authorization header - it is
 *   never printed, logged, or written to any file;
 * - this class stores no user/event data, only this chat prompt.
 */
public class AIAssistant {

    // ----- configuration (all three may come from env or config.txt) -----

    private String apiKey;      // secret - never print, log or save this
    private String model;       // e.g. "ilmu-glm-5.3"
    private String baseUrl;     // e.g. "https://api.ilmu.ai/v1"

    private boolean enabled;    // false when no key is configured

    // One shared HttpClient (Java's built-in - no external library).
    // connectTimeout = give up if the server cannot be REACHED in 10 s.
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    // How long to wait for the whole reply. ILMU cuts non-streaming
    // requests at about 110 seconds, so waiting beyond that is useless.
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(100);

    /** Default model if nothing is configured anywhere. */
    private static final String DEFAULT_MODEL = "ilmu-glm-5.3";
    /** Default endpoint if nothing is configured anywhere. */
    private static final String DEFAULT_BASE_URL = "https://api.ilmu.ai/v1";

    /**
     * Creates the assistant and loads the configuration.
     * Priority: environment variable first, then config.txt, then
     * built-in defaults. AI is enabled only if a non-blank API key
     * is found in either source (Phase 5A decision).
     */
    public AIAssistant() {
        apiKey = System.getenv("ILMU_API_KEY");
        model = System.getenv("ILMU_MODEL");
        baseUrl = System.getenv("ILMU_BASE_URL");

        // config.txt fills in anything the environment did not give us
        String fileKey = null;
        String fileModel = null;
        String fileBaseUrl = null;
        if (Files.exists(Path.of("config.txt"))) {
            try {
                String[] lines = Files.readString(Path.of("config.txt"),
                        StandardCharsets.UTF_8).split("\\R");
                for (int i = 0; i < lines.length; i++) {
                    String line = lines[i].trim();
                    if (line.startsWith("#") || line.length() == 0) {
                        continue;   // skip comments and empty lines
                    }
                    int eq = line.indexOf('=');
                    if (eq < 0) {
                        continue;
                    }
                    String name = line.substring(0, eq).trim();
                    String value = line.substring(eq + 1).trim();
                    if (name.equals("apiKey")) {
                        fileKey = value;
                    } else if (name.equals("model")) {
                        fileModel = value;
                    } else if (name.equals("baseUrl")) {
                        fileBaseUrl = value;
                    }
                }
            } catch (IOException e) {
                // unreadable config: keep going with whatever we have
            }
        }

        if (isBlank(apiKey)) {
            apiKey = fileKey;
        }
        if (isBlank(model)) {
            model = isBlank(fileModel) ? DEFAULT_MODEL : fileModel;
        }
        if (isBlank(baseUrl)) {
            baseUrl = isBlank(fileBaseUrl) ? DEFAULT_BASE_URL : fileBaseUrl;
        }

        // no trailing slash so baseUrl + "/chat/completions" is always right
        if (baseUrl.endsWith("/")) {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }

        enabled = !isBlank(apiKey) && !isBlank(model) && !isBlank(baseUrl);
    }

    /**
     * True when AI is configured and available. If false, the app runs in
     * keyword-fallback mode (AGENTS.md rule 10: AI never crashes the app).
     */
    public boolean isEnabled() {
        return enabled;
    }

    /** The configured model name (safe to show - it is not secret). */
    public String getModel() {
        return model;
    }

    /**
     * Sends one prompt to the ILMU chat completions endpoint and returns
     * the model's reply text (Phase 5B core method).
     *
     * A successful reply is a JSON object like:
     * {"choices":[{"message":{"role":"assistant","content":"..."}}],...}
     *
     * @throws AIServiceException  network failure, timeout, HTTP error
     *                             (bad key, quota used up, unknown model,
     *                             rate limit, service down)
     * @throws AIResponseException HTTP 200 but the reply is not the
     *                             expected JSON shape
     */
    String askAI(String prompt) throws AIServiceException, AIResponseException {
        if (!enabled) {
            throw new AIServiceException("AI is not configured - set the "
                    + "ILMU_API_KEY environment variable or create config.txt");
        }

        String url = baseUrl + "/chat/completions";

        // --- build the JSON request body (OpenAI-compatible) ---
        // The user's words are escaped so quotes/backslashes inside them
        // cannot break the JSON. reasoning_effort "low" because the GLM
        // models always reason and we only need short replies.
        String json = "{"
                + "\"model\":\"" + escapeJson(model) + "\","
                + "\"messages\":[{\"role\":\"user\",\"content\":\""
                + escapeJson(prompt) + "\"}],"
                + "\"max_tokens\":1000,"
                + "\"reasoning_effort\":\"low\"}";

        HttpRequest request;
        try {
            request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    // The key lives ONLY here, inside the header value.
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(json,
                            StandardCharsets.UTF_8))
                    .build();
        } catch (IllegalArgumentException e) {
            throw new AIServiceException("The configured API URL is invalid: "
                    + url);
        }

        // --- send it ---
        HttpResponse<String> response;
        try {
            response = client.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new AIServiceException("Cannot reach the AI service - "
                    + "check your internet connection");
        } catch (InterruptedException e) {
            // the send() was interrupted (e.g. app closing) - restore the flag
            Thread.currentThread().interrupt();
            throw new AIServiceException("The AI request was interrupted");
        }

        // --- read the status and turn errors into clear messages ---
        int status = response.statusCode();
        if (status != 200) {
            throw new AIServiceException(explainHttpError(status, response.body()));
        }

        // --- extract the reply text from the JSON ---
        String content = Message.extractContent(response.body());
        if (content == null) {
            // 200 but no readable reply: maybe "reasoning_content" only, or
            // an unexpected shape. This is a reply-format problem, not a
            // connection problem, so it gets the other exception.
            throw new AIResponseException("The AI reply did not contain "
                    + "message content in the expected place");
        }
        return content;
    }

    /**
     * Builds a helpful, key-free error message from an HTTP error status,
     * following the official ILMU error reference (docs.ilmu.ai):
     * 401 invalid key, 402 balance exhausted, 403/404 model problem,
     * 429 rate limit, 5xx service trouble.
     */
    private String explainHttpError(int status, String body) {
        String apiMessage = Message.extractError(body);
        if (apiMessage != null) {
            apiMessage = " (" + apiMessage + ")";
        } else {
            apiMessage = "";
        }
        switch (status) {
            case 401:
                return "AI authentication failed - the API key is invalid or "
                        + "missing. Fix ILMU_API_KEY or config.txt" + apiMessage;
            case 402:
                return "AI account balance is used up. Top up at "
                        + "console.ilmu.ai or use the fallback" + apiMessage;
            case 403:
                return "This key is not allowed to use the model " + model
                        + ". Change ILMU_MODEL or config.txt" + apiMessage;
            case 404:
                return "The model " + model + " was not found - it may be a "
                        + "typo or not available on this account. Change "
                        + "ILMU_MODEL or config.txt" + apiMessage;
            case 429:
                return "AI rate limit reached - too many requests too fast. "
                        + "Wait a moment and try again" + apiMessage;
            default:
                if (status >= 500) {
                    return "The AI service is having trouble (HTTP " + status
                            + "). Try again later" + apiMessage;
                }
                return "The AI request failed (HTTP " + status + ")"
                        + apiMessage;
        }
    }

    // ----- small helpers -----

    /** True when a string is null or only whitespace. */
    private static boolean isBlank(String s) {
        if (s == null) {
            return true;
        }
        for (int i = 0; i < s.length(); i++) {
            if (!Character.isWhitespace(s.charAt(i))) {
                return false;
            }
        }
        return true;
    }

    /**
     * Escapes a text so it is safe to place inside a JSON string:
     * backslash first, then quotes, newlines, tabs, carriage returns.
     * (Characters outside the basic set are fine unescaped in JSON.)
     */
    private static String escapeJson(String s) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\') {
                out.append("\\\\");
            } else if (c == '"') {
                out.append("\\\"");
            } else if (c == '\n') {
                out.append("\\n");
            } else if (c == '\r') {
                out.append("\\r");
            } else if (c == '\t') {
                out.append("\\t");
            } else {
                out.append(c);
            }
        }
        return out.toString();
    }

    /**
     * Parses the pieces we need out of ILMU's JSON without any external
     * library (first-year friendly: indexOf + substring + split only).
     *
     * A successful chat reply looks like:
     * {"id":...,"model":...,"choices":[{"index":0,"message":
     *   {"role":"assistant","reasoning_content":"...","content":"..."},
     *   "finish_reason":"stop"}],"usage":{...}}
     *
     * GLM models put their internal thinking in "reasoning_content"
     * and the actual answer in "content" - we read "content" only.
     */
    static final class Message {

        /** Extracts message.content from a chat completion reply, or null. */
        static String extractContent(String json) {
            String msg = findFirst(json, "\"message\"");
            if (msg == null) {
                return null;
            }
            return stringValue(msg, "content");
        }

        /** Extracts error.message from an error reply, or null. */
        static String extractError(String json) {
            if (json == null) {
                return null;
            }
            return stringValue(json, "message");
        }

        /**
         * Finds the first complete "..."-keyed object containing the given
         * key, e.g. "message" inside the first choice.
         */
        private static String findFirst(String json, String key) {
            if (json == null) {
                return null;
            }
            int keyAt = json.indexOf(key);
            if (keyAt < 0) {
                return null;
            }
            // walk forward to the start of the object the key sits in:
            // find the '{' before the key with a brace counter
            int depth = 0;
            int start = -1;
            for (int i = keyAt; i >= 0; i--) {
                char c = json.charAt(i);
                if (c == '}') {
                    depth++;
                } else if (c == '{') {
                    if (depth == 0) {
                        start = i;   // this '{' opens the object we want
                        break;
                    }
                    depth--;
                }
            }
            if (start < 0) {
                return null;
            }
            // walk forward to the matching '}' with the counter
            depth = 0;
            boolean inString = false;
            for (int i = start; i < json.length(); i++) {
                char c = json.charAt(i);
                if (inString) {
                    if (c == '\\') {
                        i++;   // skip the escaped character
                    } else if (c == '"') {
                        inString = false;
                    }
                    continue;
                }
                if (c == '"') {
                    inString = true;
                } else if (c == '{') {
                    depth++;
                } else if (c == '}') {
                    depth--;
                    if (depth == 0) {
                        return json.substring(start, i + 1);
                    }
                }
            }
            return null;
        }

        /**
         * Reads the STRING value of "name" that appears directly in this
         * JSON fragment, e.g. stringValue(msg, "content") for the reply
         * text. Handles \" \\ \n \r \t escapes. Returns null if absent.
         */
        private static String stringValue(String json, String name) {
            if (json == null) {
                return null;
            }
            String quoted = "\"" + name + "\"";
            int at = json.indexOf(quoted);
            if (at < 0) {
                return null;
            }
            // careful: "reasoning_content" contains "content" - make sure
            // the match starts at a real key boundary
            if (at > 0 && (Character.isLetterOrDigit(json.charAt(at - 1)))) {
                int next = json.indexOf(quoted, at + quoted.length());
                if (next < 0) {
                    return null;
                }
                at = next;
            }
            int colon = json.indexOf(':', at + quoted.length());
            if (colon < 0) {
                return null;
            }
            int valueStart = colon + 1;
            // skip whitespace
            while (valueStart < json.length()
                    && Character.isWhitespace(json.charAt(valueStart))) {
                valueStart++;
            }
            if (valueStart >= json.length() || json.charAt(valueStart) != '"') {
                return null;   // value is a number/boolean/null, not a string
            }
            valueStart++;   // step past the opening quote
            StringBuilder out = new StringBuilder();
            for (int i = valueStart; i < json.length(); i++) {
                char c = json.charAt(i);
                if (c == '\\') {
                    if (i + 1 >= json.length()) {
                        return null;
                    }
                    char next = json.charAt(i + 1);
                    if (next == 'n') {
                        out.append('\n');
                    } else if (next == 'r') {
                        out.append('\r');
                    } else if (next == 't') {
                        out.append('\t');
                    } else {   // escaped quote, backslash, u-escapes all pass
                        out.append(next);
                    }
                    i++;
                } else if (c == '"') {
                    return out.toString();   // closing quote - done
                } else {
                    out.append(c);
                }
            }
            return null;   // ran out of text without a closing quote
        }
    }
}
