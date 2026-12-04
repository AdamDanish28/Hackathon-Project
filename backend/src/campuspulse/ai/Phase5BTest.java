package campuspulse.ai;

import campuspulse.exception.AIServiceException;
import campuspulse.exception.AIResponseException;

/**
 * Phase 5B connection test (temporary - removed before submission).
 * Sends exactly ONE live request to the configured ILMU model and
 * prints only: whether the key is configured (never the key itself),
 * the model name, the HTTP outcome, the reply text, and whether the
 * connection succeeded. No student data is sent to the API.
 */
public class Phase5BTest {

    private static final String TEST_PROMPT =
            "Reply with a short greeting welcoming users to CampusPulse.";

    public static void main(String[] args) {
        System.out.println("CampusPulse Phase 5B AI connection test");
        System.out.println("=======================================");

        AIAssistant ai = new AIAssistant();

        // 1. Is the API key configured? (never print the key itself)
        System.out.println("API key configured: " + (ai.isEnabled() ? "yes" : "no"));

        // 2. Which model is configured?
        System.out.println("Model configured:   " + ai.getModel());

        if (!ai.isEnabled()) {
            System.out.println("Connection failed - AI is not configured "
                    + "(set ILMU_API_KEY / ILMU_MODEL or create config/config.txt).");
            System.out.println("RESULT: FAILED (no request was sent - no credits used)");
            return;
        }

        // 3-5. Send ONE request and show the outcome
        try {
            String reply = ai.askAI(TEST_PROMPT);
            System.out.println("HTTP response:      200 OK");
            System.out.println("AI reply:           " + reply);
            System.out.println("RESULT: SUCCESS - live connection to the ILMU API works");
        } catch (AIServiceException e) {
            System.out.println("HTTP response:      error (service/connection problem)");
            System.out.println("Error message:      " + e.getMessage());
            System.out.println("RESULT: FAILED - the app keeps working without AI "
                    + "(fallback mode, as designed)");
        } catch (AIResponseException e) {
            System.out.println("HTTP response:      200 but reply not understood");
            System.out.println("Error message:      " + e.getMessage());
            System.out.println("RESULT: FAILED - the app keeps working without AI "
                    + "(fallback mode, as designed)");
        }
    }
}

