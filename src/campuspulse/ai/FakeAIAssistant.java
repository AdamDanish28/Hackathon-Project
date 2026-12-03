package campuspulse.ai;

import campuspulse.exception.AIServiceException;
import campuspulse.exception.AIResponseException;

/**
 * Simulated AI assistant for automated tests (Phase 6B web tests).
 *
 * Same pattern as Phase5CTest.FakeAI: overrides the package-private
 * askAI() so no network call is ever made. Tests can make the "AI"
 * succeed with a canned reply or fail with AIServiceException to
 * exercise the offline fallbacks - all with zero API credits.
 */
public class FakeAIAssistant extends AIAssistant {

    /** Reply returned by askAI, or null to simulate a service failure. */
    public String cannedReply = "";

    /** Set true to make every askAI call fail like a network error. */
    public boolean failMode = false;

    /** Number of askAI calls made (for cache/no-unnecessary-request tests). */
    public int calls = 0;

    public FakeAIAssistant() {
        super();   // reads real config; askAI below never uses it
    }

    @Override
    String askAI(String system, String userPrompt, String[] historyUser,
            String[] historyAssistant)
            throws AIServiceException, AIResponseException {
        calls++;
        if (failMode) {
            throw new AIServiceException("simulated AI outage");
        }
        return cannedReply;
    }
}
