package campuspulse.ai;

/**
 * Rule-based (keyword) fallback for when the AI is unavailable
 * (AIServiceException) or its reply is malformed
 * (AIResponseException). The app keeps working - it just fills
 * what it can with simple keyword matching, and the club admin
 * completes the rest manually (BUSINESS_RULES.md AI rule 5).
 */
public class AIFallback {

    /**
     * Guesses a category from keywords in the text (English, Malay,
     * Manglish). Returns "Workshop" when nothing matches - the admin
     * can always change it in the form.
     */
    public static String guessCategory(String text) {
        String t = " " + text.toLowerCase() + " ";
        if (containsAny(t, "pertandingan", "hackathon", "competition",
                "comp", "tournament", "lawan", "juara", "prize", "hadiah")) {
            return "Competition";
        }
        if (containsAny(t, "workshop", "bengkel", "kelas", "class",
                "tutorial", "learn", "belajar", "coding night")) {
            return "Workshop";
        }
        if (containsAny(t, "talk", "syarahan", "ceramah", "seminar",
                "kuliah", "lecture", "academic", "akademik", "forum")) {
            return "Academic Talk";
        }
        if (containsAny(t, "sports", "sukan", "futsal", "badminton",
                " bola ", "football", "basketball", "netball", "run",
                "marathon", "lari", "jogathon")) {
            return "Sports";
        }
        if (containsAny(t, "career", "kerjaya", "job", "resume", "cv",
                "intern", "internship", "interview", "career fair")) {
            return "Career";
        }
        if (containsAny(t, "volunteer", "volunteering", "sukarela",
                "community", "komuniti", "charity", " CSR ", "gotong-royong")) {
            return "Volunteering";
        }
        // club gatherings and everything else
        return "Club Activity";
    }

    /** True when the text contains any of the keywords. */
    private static boolean containsAny(String text, String... keywords) {
        for (int i = 0; i < keywords.length; i++) {
            if (text.contains(keywords[i])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Finds a dd/mm, d/m, dd/mm/yyyy or d/m/yyyy date in messy text,
     * using a simple character-by-character scan (first-year friendly,
     * no regex). Returns "" when no date pattern is found.
     */
    public static String findDate(String text) {
        if (text == null) {
            return "";
        }
        for (int i = 0; i < text.length(); i++) {
            // a date starts with 1 or 2 digits followed by '/'
            if (!isDigit(text.charAt(i))) {
                continue;
            }
            int dayEnd = i + 1;
            if (dayEnd < text.length() && isDigit(text.charAt(dayEnd))) {
                dayEnd++;
            }
            if (dayEnd >= text.length() || text.charAt(dayEnd) != '/') {
                continue;
            }
            int day = numberAt(text, i, dayEnd);
            int monthStart = dayEnd + 1;
            if (monthStart >= text.length()
                    || !isDigit(text.charAt(monthStart))) {
                continue;
            }
            int monthEnd = monthStart + 1;
            if (monthEnd < text.length() && isDigit(text.charAt(monthEnd))) {
                monthEnd++;
            }
            int month = numberAt(text, monthStart, monthEnd);
            if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
                // optionally take a /yyyy (4 digits)
                int yearEnd = monthEnd;
                if (yearEnd < text.length() && text.charAt(yearEnd) == '/'
                        && yearEnd + 1 < text.length()
                        && isDigit(text.charAt(yearEnd + 1))) {
                    yearEnd = yearEnd + 1;
                    while (yearEnd < text.length()
                            && isDigit(text.charAt(yearEnd))
                            && yearEnd < monthEnd + 5) {
                        yearEnd++;
                    }
                }
                return text.substring(i, yearEnd);
            }
        }
        return "";
    }

    private static boolean isDigit(char c) {
        return c >= '0' && c <= '9';
    }

    /** Reads the number between positions start (inclusive) and end. */
    private static int numberAt(String text, int start, int end) {
        int value = 0;
        for (int i = start; i < end; i++) {
            value = value * 10 + (text.charAt(i) - '0');
        }
        return value;
    }
}
