package campuspulse.server;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Arrays;

/** Persistent inbox entries, keyed by owner and stable activity ID. */
final class NoticeArchive {
    private final Path file;
    private String[] owners = new String[128];
    private StudentNotice[] entries = new StudentNotice[128];
    private int count;
    private boolean loaded;

    NoticeArchive(Path file) {
        this.file = file;
    }

    private void add(String owner, StudentNotice notice) {
        if (count == entries.length) {
            owners = Arrays.copyOf(owners, count * 2);
            entries = Arrays.copyOf(entries, count * 2);
        }
        owners[count] = owner;
        entries[count++] = notice;
    }

    private void load() throws IOException {
        if (loaded) return;
        if (Files.exists(file)) {
            try (var reader = Files.newBufferedReader(file)) {
                String line;
                while ((line = reader.readLine()) != null) {
                    String[] fields = line.split("\\|", -1);
                    if (fields.length == 7) {
                        add(fields[0], new StudentNotice(fields[1], fields[2], fields[3], fields[4], fields[5], fields[6]));
                    }
                }
            }
        }
        loaded = true;
    }

    private String field(String value) {
        return value.replace('|', '/').replace('\r', ' ').replace('\n', ' ');
    }

    private void append(StringBuilder text, String owner, StudentNotice notice) {
        text.append(field(owner)).append('|').append(field(notice.id())).append('|')
                .append(field(notice.type())).append('|').append(field(notice.title())).append('|')
                .append(field(notice.message())).append('|').append(field(notice.date())).append('|')
                .append(field(notice.eventId())).append('\n');
    }

    void renameClub(String currentName, String newName) throws IOException {
        load();
        String current = "club:" + currentName;
        String replacement = "club:" + newName;
        StringBuilder updated = new StringBuilder();
        boolean changed = false;
        for (int i = 0; i < count; i++) {
            boolean owned = current.equals(owners[i]);
            append(updated, owned ? replacement : owners[i], entries[i]);
            changed |= owned;
        }
        if (!changed) return;
        Path next = Files.createTempFile(file.toAbsolutePath().getParent(), "notices-", ".tmp");
        try {
            Files.writeString(next, updated);
            Files.move(next, file, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(next);
        }
        for (int i = 0; i < count; i++) {
            if (current.equals(owners[i])) owners[i] = replacement;
        }
    }

    StudentNotice[] merge(String owner, StudentNotice[] candidates) throws IOException {
        load();
        StringBuilder appended = new StringBuilder();
        int before = count;
        for (StudentNotice notice : candidates) {
            boolean exists = false;
            for (int i = 0; i < count; i++) {
                if (owner.equals(owners[i]) && notice.id().equals(entries[i].id())) {
                    exists = true;
                    break;
                }
            }
            if (exists) continue;
            append(appended, owner, notice);
            add(owner, notice);
        }
        try {
            if (appended.length() > 0) Files.writeString(file, appended, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
        } catch (IOException error) {
            for (int i = before; i < count; i++) {
                owners[i] = null;
                entries[i] = null;
            }
            count = before;
            throw error;
        }
        StudentNotice[] own = new StudentNotice[count];
        int size = 0;
        for (int i = 0; i < count; i++) {
            if (owner.equals(owners[i])) own[size++] = entries[i];
        }
        return Arrays.copyOf(own, size);
    }
}
