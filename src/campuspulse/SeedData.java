package campuspulse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

/**
 * Generates fictional demo data with TODAY-RELATIVE dates, so the
 * data set never rots as real time passes (Phase 5.5, Task 5).
 *
 * Writes data/users.txt, events.txt, registrations.txt ONLY when a
 * file is missing - existing user data is never overwritten (same
 * promise as the old seed-data.bat).
 *
 * Covers: all 3 roles, 7 categories, free/paid/competition events,
 * PENDING/APPROVED/REJECTED statuses, a full event, a past event,
 * existing registrations, and a same-day event (deadline today).
 * All names/passwords are FICTIONAL.
 *
 * Run: java -cp out campuspulse.SeedData
 */
public class SeedData {

    public static void main(String[] args) throws IOException {
        LocalDate t = LocalDate.now();
        Path data = Path.of("data");
        Files.createDirectories(data);

        String users =
              "STU|S001|Aiman Hakim|student123|coding,sports\n"
            + "STU|S002|Nurul Iman|student456|volunteering\n"
            + "STU|S003|Wei Jie|student789|coding,career\n"
            + "CLUB|C001|PEKOM Admin|club123|PEKOM\n"
            + "CLUB|C002|Rovers Admin|rovers123|ROVERS\n"
            + "SYS|A001|Sys Admin|admin123|-\n";

        // every event's date is relative to today:
        // E001 free workshop (approved)      - in 12 days
        // E002 paid career talk (approved)   - in 15 days
        // E003 competition (PENDING)         - in 20 days
        // E004 free talk, cap 1 (approved, FULL via R003) - in 14 days
        // E005 sports (REJECTED)             - in 10 days
        // E006 past workshop (approved)      - 10 days ago
        // E007 club activity same-day (approved, deadline today) - today
        // E008 volunteering (approved)       - in 5 days
        // E009 academic talk (PENDING)       - in 8 days
        String events =
              "FREE|E001|Coding Night 2.0|PEKOM|" + t.plusDays(12) + "|20:00|DK1 FSKTM|Workshop|60|" + t.plusDays(10) + "|APPROVED|-|Free food provided\n"
            + "PAID|E002|Career Talk: Tech Jobs|PEKOM|" + t.plusDays(15) + "|14:00|BK1|Career|100|" + t.plusDays(13) + "|APPROVED|PAID: 15.00|RM15 entry\n"
            + "COMP|E003|AI Hackathon|PEKOM|" + t.plusDays(20) + "|09:00|Makmal 1|Competition|20|" + t.plusDays(15) + "|PENDING|COMP: 2;4;RM500|Team hackathon\n"
            + "FREE|E004|Tiny Talk|PEKOM|" + t.plusDays(14) + "|10:00|DK2|Academic Talk|1|" + t.plusDays(12) + "|APPROVED|-|One seat only\n"
            + "FREE|E005|Futsal Friendly|ROVERS|" + t.plusDays(10) + "|17:00|Court A|Sports|30|" + t.plusDays(8) + "|REJECTED|-|Friendly match\n"
            + "FREE|E006|Old Workshop|PEKOM|" + t.minusDays(10) + "|14:00|DK3|Workshop|40|" + t.minusDays(15) + "|APPROVED|-|Already happened\n"
            + "FREE|E007|Today's Meetup|PEKOM|" + t + "|18:00|DK5|Club Activity|25|" + t + "|APPROVED|-|Same-day demo event\n"
            + "FREE|E008|Beach Clean-Up|ROVERS|" + t.plusDays(5) + "|08:00|Pantai Ceria|Volunteering|50|" + t.plusDays(3) + "|APPROVED|-|Community service\n"
            + "FREE|E009|Research Talk|PEKOM|" + t.plusDays(8) + "|11:00|BK2|Academic Talk|80|" + t.plusDays(6) + "|PENDING|-|Waiting approval\n";

        // R003 makes E004 (capacity 1) FULL
        String regs =
              "R001|S001|E001|" + t.minusDays(1) + "|1D;-;-;0\n"
            + "R002|S002|E002|" + t.minusDays(2) + "|NONE;PAY-789;-;0\n"
            + "R003|S002|E004|" + t.minusDays(2) + "|NONE;-;-;0\n"
            + "R004|S003|E008|" + t.minusDays(1) + "|3D;-;-;0\n";

        writeIfMissing(data.resolve("users.txt"), users);
        writeIfMissing(data.resolve("events.txt"), events);
        writeIfMissing(data.resolve("registrations.txt"), regs);
        System.out.println("Seed data ready (existing files were not touched).");
        System.out.println("Demo logins: S001/student123  S002/student456  "
                + "S003/student789  C001/club123  C002/rovers123  A001/admin123");
    }

    /** Creates the file only when it does not exist yet. */
    private static void writeIfMissing(Path file, String content)
            throws IOException {
        if (Files.exists(file)) {
            System.out.println("kept existing: " + file);
            return;
        }
        Files.writeString(file, content, StandardCharsets.UTF_8);
        System.out.println("created: " + file);
    }
}
