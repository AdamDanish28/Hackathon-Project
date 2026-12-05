/* global ClubUI */
"use strict";

const ClubEvents = (() => {
    const S = ClubUI;
    const { q, all, set, fill, text, node, main, call, run, date, clock, join, type, fee, view, regs } = S;
    const byDate = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
    const byPopularity = (a, b) => b.registrations - a.registrations || byDate(a, b);
    const choiceCategories = [["", "All Categories"], ...S.categories.map((item) => [item, item])];

    function details(row, event, dashboard = false) {
        const controls = q("td:last-child", row);
        const first = q("button, a", controls);
        controls.replaceChildren();
        for (const [label, url] of [[dashboard ? "View Details" : "View", view(event)],
            ["Edit Event", S.path("create-event", { id: event.id })], ["Registrations", regs(event)]]) {
            if (label === "Edit Event" && event.status === "CANCELLED") continue;
            const link = node("a", label, first?.className || "text-navy-brand text-label-sm hover:underline");
            link.href = url;
            controls.append(link);
        }
        if (event.status !== "CANCELLED") {
            const button = node("button", event.registrationHistory ? "Cancel Event" : "Delete", "text-hibiscus-red text-label-sm hover:underline");
            controls.append(button);
            button.onclick = () => removeEvent(event);
        }
    }

    function removeEvent(event) {
        const preserve = event.registrationHistory > 0;
        const confirmation = q("#delete-modal");
        const title = preserve ? "Cancel this event?" : "Are you sure you want to delete this event?";
        const explanation = preserve
            ? event.title + " will be cancelled. Students will be notified and the registration history will be retained."
            : event.title + " has no registration records. Deleting it removes the event permanently.";
        if (confirmation) {
            set(confirmation, "h2", title);
            set(confirmation, "p", explanation);
            const submit = all("button", confirmation).at(-1);
            text(submit, preserve ? "Confirm Cancellation" : "Confirm Deletion");
            submit.onclick = () => run(async () => {
                await call("events/" + encodeURIComponent(event.id), "DELETE");
                location.reload();
            }, submit);
            S.modal(confirmation, true);
        } else {
            const submit = node("button", preserve ? "Confirm Cancellation" : "Confirm Deletion", S.btn);
            S.customDialog(title, node("p", explanation), [submit]);
            submit.onclick = () => run(async () => {
                await call("events/" + encodeURIComponent(event.id), "DELETE");
                location.reload();
            }, submit);
        }
    }

    async function dashboard() {
        const { profile, account, events, stats, notifications } = S.state;
        const welcome = S.section("Welcome");
        set(welcome, "h2", "Welcome back, " + account.name + "!");
        set(welcome, "p", join(profile.club, "Manage your club’s events and registrations."));
        const initials = q("div > div > span", welcome);
        text(initials, profile.club.slice(0, 2).toUpperCase());
        const calendarDate = all(":scope > div:last-child span", welcome).at(-1);
        text(calendarDate, date(S.today(), { dateStyle: "full" }));
        const recentActivity = S.section("Recent Activity").lastElementChild;
        const activity = Array.from(recentActivity.children);
        const feed = notifications.slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
        S.repeat(recentActivity, feed.slice(0, 4), (item, index) => {
            const row = activity[index].cloneNode(true);
            const [description, timestamp] = row.children;
            const title = description.firstElementChild;
            text(title, item.title + ":");
            description.replaceChildren(title, " " + item.message);
            text(timestamp, date(item.date));
            return row;
        }, "Recent club activity will appear here.");
        const cards = all("article", S.section("Primary statistics"));
        cards.forEach((card, i) => text(all("p", card)[0], [stats.total, stats.registrations, stats.upcoming][i]));
        for (const item of all("span, p", cards[0])) {
            if (item.textContent.includes("Created by PEKOM")) text(item, "Created by " + profile.club);
        }
        const tbody = q("tbody", S.section("My Recent Events"));
        const rows = Array.from(tbody.children);
        S.repeat(tbody, events.slice().reverse().slice(0, 4), (event) => {
            const template = rows.find((row) => q("td:nth-child(2) span", row).textContent === event.category) || rows[0];
            const item = template.cloneNode(true);
            const cells = all("td", item).slice(0, 5);
            cells[1] = cells[1].firstElementChild;
            fill(cells, [event.title, event.category, date(event.date), event.registrations, event.capacity]);
            details(item, event, true);
            return item;
        }, "No events for your club yet.", 6);
        const [agenda, overview] = main.lastElementChild.children;
        const agendaHost = agenda.lastElementChild;
        const agendaRow = agendaHost.firstElementChild;
        S.repeat(agendaHost, events.filter(S.upcoming).sort(byDate).slice(0, 3), (event) => {
            const item = agendaRow.cloneNode(true);
            set(item, "h3", event.title);
            fill(all("p", item), [join(date(event.date), clock(event.time), event.venue),
                join(event.registrations + "/" + event.capacity + " registered", "Deadline " + date(event.deadline))]);
            q("a", item).href = view(event);
            return item;
        }, "No upcoming club events.");
        const bars = overview.lastElementChild;
        const bar = bars.firstElementChild;
        S.repeat(bars, events.slice().sort(byPopularity).slice(0, 4), (event) => {
            const item = bar.cloneNode(true);
            fill(all("span", item), [event.title, event.registrations + " / " + event.capacity + " (" + S.percent(event) + "%)"]);
            item.lastElementChild.firstElementChild.style.width = S.percent(event) + "%";
            return item;
        }, "Capacity information will appear after you create an event.");
    }

    async function myEvents() {
        const events = S.state.events;
        const stats = main.firstElementChild;
        const area = main.lastElementChild;
        const tabs = all(":scope > div:first-child > div > button", area);
        const styles = tabs.map((item) => item.className);
        const search = q("input[type=search]", area);
        const [category, eventType, sort] = all("select", area);
        const host = q("tbody", area);
        const samples = Array.from(host.children);
        const next = events.filter(S.upcoming);
        const past = events.filter((event) => event.date < S.today());
        fill(all("p", stats), [events.length, next.length, past.length]);
        S.options(category, choiceCategories);
        S.options(eventType, [["", "All Event Types"], ["FREE", "Free Event"], ["PAID", "Paid Event"], ["COMPETITION", "Competition Event"]]);
        fill(tabs, ["All Events (" + events.length + ")", "Upcoming (" + next.length + ")", "Past (" + past.length + ")"]);
        let active = 0;
        function draw() {
            tabs.forEach((tab, i) => {
                tab.className = styles[i === active ? 0 : 1];
                tab.setAttribute("aria-pressed", String(i === active));
            });
            const filtered = [events, next, past][active].filter((event) =>
                (!category.value || event.category === category.value) && (!eventType.value || event.type === eventType.value)
                && [event.title, event.id, event.venue].some((value) => value.toLowerCase().includes(search.value.trim().toLowerCase())));
            filtered.sort(sort.selectedIndex ? byPopularity : byDate);
            S.repeat(host, filtered, (event) => {
                const template = samples.find((row) => q("td:nth-child(3) span", row).textContent === event.category) || samples[0];
                const row = template.cloneNode(true);
                const status = event.status === "APPROVED" ? "" : event.status[0] + event.status.slice(1).toLowerCase();
                const cells = all("td", row).slice(0, 8);
                cells[2] = cells[2].firstElementChild;
                fill(cells, [event.id, join(event.title, status), event.category, type(event),
                    date(event.date), date(event.deadline), event.registrations + " / " + event.capacity, fee(event)]);
                details(row, event);
                return row;
            }, "No events match these filters.", 9);
        }
        tabs.forEach((tab, i) => { tab.onclick = () => { active = i; draw(); }; });
        search.oninput = category.onchange = eventType.onchange = sort.onchange = draw;
        S.action(area, "Reset Filters", () => {
            active = 0;
            search.value = category.value = eventType.value = "";
            sort.selectedIndex = 0;
            draw();
        });
        draw();
    }

    async function create() {
        const id = S.query.get("id");
        const edit = id ? await call("events/" + encodeURIComponent(id)) : null;
        const extractor = q("#ai-extractor");
        const results = extractor.lastElementChild.lastElementChild;
        const announcement = q("#raw-announcement");
        const count = all("span", announcement.previousElementSibling).at(-1);
        const fields = {};
        const names = ["title", "club", "description", "category", "venue", "date", "time", "deadline", "capacity",
            "fee", "paymentInstructions", "teamMin", "teamMax", "prize"];
        all("#event-form input, #event-form textarea, #event-form select").forEach((field, i) => {
            fields[names[i]] = field;
        });
        fields.club.value = S.state.profile.club;
        fields.paymentInstructions.placeholder = "External payment arrangements or club contact";
        fields.paymentInstructions.maxLength = 300;
        S.options(fields.category, S.categories.map((item) => [item, item]));
        fields.category.value = "Workshop";
        const endLabel = fields.time.closest("label").cloneNode(true);
        set(endLabel, "span", "End Time");
        fields.endTime = q("input", endLabel);
        fields.time.closest("label").after(endLabel);
        const feeLabel = fields.fee.closest("label").cloneNode(true);
        set(feeLabel, "span", "Fee per Team (RM, optional)");
        fields.teamFee = q("input", feeLabel);
        q("#comp-section").append(feeLabel);
        const cards = all(".type-card");
        const classes = cards.map((card) => card.className);
        let eventType = "FREE";
        function choose(value) {
            eventType = value;
            cards.forEach((card, index) => {
                const selected = ["FREE", "PAID", "COMPETITION"][index] === value;
                card.className = classes[selected ? 0 : 1];
                card.setAttribute("aria-pressed", String(selected));
            });
            for (const [id, visible] of [["#paid-section", value === "PAID"], ["#comp-section", value === "COMPETITION"]]) {
                const group = q(id);
                group.hidden = !visible;
                group.classList.toggle("hidden", !visible);
            }
        }
        cards.forEach((card, i) => { card.onclick = () => choose(["FREE", "PAID", "COMPETITION"][i]); });
        for (const field of [fields.capacity, fields.teamMin, fields.teamMax]) field.min = "1";
        fields.fee.min = fields.teamFee.min = "0";
        fields.fee.step = fields.teamFee.step = "0.01";
        function reset() {
            for (const key of Object.keys(fields)) {
                if (key !== "club") fields[key].value = "";
            }
            fields.category.value = "Workshop";
            choose("FREE");
            announcement.value = "";
            announcement.oninput();
            results.hidden = true;
        }
        announcement.oninput = () => text(count, announcement.value.length + " characters");
        announcement.oninput();
        results.hidden = true;
        announcement.maxLength = 4000;
        S.action(extractor, "Clear Text", () => { announcement.value = ""; announcement.oninput(); results.hidden = true; });
        let draft;
        const extractionStatus = node("p", null, "font-body text-body-sm text-light-on-surface-variant");
        extractionStatus.setAttribute("role", "status");
        announcement.after(extractionStatus);
        const extract = (control) => run(async () => {
            if (!announcement.value.trim()) throw new Error("Paste an announcement to extract its event details.");
            text(extractionStatus, "Reading announcement?");
            try {
                draft = await S.api.aiExtract(announcement.value.trim());
            } finally {
                text(extractionStatus, "");
            }
            const values = [draft.title, join(draft.category, draft.type), join(draft.date, draft.time),
                draft.venue, join(draft.capacity, draft.fee), draft.deadline];
            const cells = all(":scope > div:nth-child(2) > div > :last-child", results);
            fill(cells, values.map((value) => value || "Needs review"));
            text(q("h3 + span", results), draft.fromFallback ? "Offline extraction" : "Ready to Review");
            results.hidden = false;
        }, control);
        S.action(extractor, "Extract with AI", extract);
        S.action(extractor, "Extract Again", extract);
        S.action(extractor, "Use Extracted Details", () => {
            if (!draft) return;
            for (const name of Object.keys(fields)) {
                const suggestion = name === "description" ? draft.notes : draft[name];
                if (name !== "club" && !fields[name].value && suggestion != null && suggestion !== "") {
                    fields[name].value = suggestion;
                }
            }
            if (draft.category && S.categories.includes(draft.category) && fields.category.value === "Workshop") {
                fields.category.value = draft.category;
            }
            const extracted = String(draft.type || draft.eventType || "").toUpperCase();
            if (["FREE", "PAID", "COMPETITION"].includes(extracted)) choose(extracted);
            fields.title.focus();
        });
        choose(edit?.type || "FREE");
        if (edit) {
            for (const key of Object.keys(fields)) {
                if (key !== "club" && edit[key] != null) fields[key].value = edit[key];
            }
            fields.teamFee.value = edit.type === "COMPETITION" ? edit.registrationPrice : "";
            set(q("header"), "h1", S.query.has("preview") ? "Event Details" : "Edit Event");
            text(q("#open-submit-btn"), "Save Changes");
        }
        if (edit || S.query.get("mode") === "manual") extractor.hidden = true;
        const preview = q("#preview-modal");
        const confirmation = q("#confirm-modal");
        const success = q("#success-modal");
        function values() {
            const data = Object.fromEntries(Object.entries(fields).map(([key, control]) => [key, control.value]));
            data.type = eventType;
            return data;
        }
        function validate(event) {
            if (["title", "description", "category", "venue", "date", "time", "deadline", "capacity"]
                .some((name) => !String(event[name]).trim())) throw new Error("Complete all required event fields.");
            if (eventType === "PAID" && !(Number(event.fee) > 0)) throw new Error("Enter a participation fee greater than zero.");
            if (eventType === "COMPETITION" && (!Number(event.teamMin) || Number(event.teamMax) < Number(event.teamMin))) {
                throw new Error("Enter a valid competition team size range.");
            }
        }
        function showPreview(event) {
            set(preview, "h2", event.title || "Untitled Event");
            const price = event.registrationPrice ?? Number(eventType === "COMPETITION" ? event.teamFee : event.fee);
            fill(all("p", preview), [join(S.state.profile.club, event.category, date(event.date), clock(event.time),
                event.venue, fee({ ...event, registrationPrice: price || 0 }), event.capacity && event.capacity + " seats"),
                event.description || "—"]);
            S.modal(preview, true);
        }
        q("#open-preview-btn").onclick = () => showPreview(values());
        S.action(q("#event-form"), "Cancel", () => location.assign(S.path("my-events")));
        const publish = q("#open-submit-btn");
        const submit = q("#confirm-submit-btn");
        publish.onclick = () => run(() => {
            validate(values());
            if (edit) {
                set(confirmation, "h2", "Save Event Changes?");
                set(confirmation, "p", "Changes take effect immediately. Registered students will be notified if important details change.");
                text(submit, "Confirm & Save");
            }
            S.modal(confirmation, true);
        }, publish);
        submit.onclick = () => run(async () => {
            const saved = await call(edit ? "events/" + encodeURIComponent(id) : "create-event", edit ? "PUT" : "POST", values());
            set(success, "h2", edit ? "Event Updated" : "Event Published Successfully!");
            set(success, "p", join(saved.title, saved.id, S.live(saved) ? "Live for UM students" : saved.status));
            S.modal(success, true);
        }, submit);
        S.action(success, "Create Another Event", () => {
            if (edit) location.assign(S.path("create-event"));
            else { S.modal(success, false); reset(); }
        });
        if (S.query.has("preview") && edit) {
            publish.hidden = true;
            for (const field of Object.values(fields)) field.disabled = true;
            for (const card of cards) card.disabled = true;
            const editButton = node("button", "Edit Event", S.btn);
            editButton.hidden = edit.status === "CANCELLED";
            editButton.onclick = () => location.assign(S.path("create-event", { id: edit.id }));
            q("#open-preview-btn").after(editButton);
            showPreview(edit);
        }
    }

    async function registrations() {
        const { stats, events } = S.state;
        const area = main.lastElementChild;
        fill(all("article p", main.firstElementChild), [stats.registrations, stats.upcomingRegistrations, stats.unique, stats.utilisation + "%"]);
        const [eventSelect, category] = all("select", area);
        const search = q("input[type=search]", area);
        const host = q("tbody", area);
        const sample = host.firstElementChild;
        const details = q("#part-modal");
        const description = area.children[1];
        const add = node("button", "Add Participant", S.btn);
        q("header > div:last-child").prepend(add);
        S.options(category, choiceCategories);
        let selected;
        let recordSet;
        let version = 0;
        let initialSelection = S.query.get("eventId");
        async function load() {
            const key = ++version;
            recordSet = null;
            add.disabled = true;
            const id = eventSelect.value;
            if (!id) {
                description.hidden = true;
                S.repeat(host, [], () => null, "No club events match this category.", 9);
                return;
            }
            const result = await call("events/registrations?" + new URLSearchParams({ eventId: id }));
            if (key !== version) return;
            recordSet = result;
            selected = result.event;
            add.disabled = !S.live(selected);
            description.hidden = false;
            set(description, "h2", selected.title);
            set(description, "p", join(selected.id, type(selected) + " Event", date(selected.date),
                "Deadline " + date(selected.deadline), "Fee: " + fee(selected)));
            const seat = q("h2", description).parentElement.nextElementSibling;
            text(seat, result.seatsLeft + " seats remaining");
            const meter = description.lastElementChild;
            const utilisation = S.percent({ ...selected, registrations: result.total });
            fill(all("span", meter), [result.total + " / " + selected.capacity + " registered", utilisation + "% full"]);
            meter.lastElementChild.firstElementChild.style.width = utilisation + "%";
            draw();
        }

        function draw() {
            if (!recordSet) return;
            const term = search.value.trim().toLowerCase();
            const rows = recordSet.registrations.filter((r) => [r.regId, r.studentId, r.studentName, r.teamName]
                .some((value) => value?.toLowerCase().includes(term)));
            S.repeat(host, rows, (r) => {
                const item = sample.cloneNode(true);
                fill(all("td", item).slice(0, 8), [r.regId, r.studentId, r.studentName, r.faculty || "—",
                    r.teamName || "—", r.teamSize || "—", r.paymentRef || "—", join(date(r.registeredOn), r.cancelledOn && "Cancelled")]);
                q("button", item).onclick = () => participant(r);
                return item;
            }, "No registrations match this search.", 9);
        }

        function participant(record) {
            const values = [record.studentName, join(record.studentId, record.faculty), selected.title,
                join(record.regId, date(record.registeredOn), record.cancelledOn && "Cancelled"),
                record.teamSize ? record.teamName + " (Size: " + record.teamSize + ")" : "—",
                record.paymentRef && record.paymentRef !== "-" ? record.paymentRef + " (Submitted)" : "—"];
            all("p", details).slice(0, 6).forEach((line, i) => { line.lastChild.textContent = " " + values[i]; });
            q(".club-participant-reason", details)?.remove();
            q(".club-participant-remove", details)?.remove();
            if (record.reason) {
                const note = node("p", record.reason, "club-participant-reason text-body-sm");
                details.firstElementChild.insertBefore(note, details.firstElementChild.lastElementChild);
            }
            if (!record.cancelledOn) {
                const remove = node("button", "Remove Participant", S.btn + " club-participant-remove text-hibiscus-red");
                details.firstElementChild.lastElementChild.prepend(remove);
                remove.onclick = () => {
                    S.modal(details, false);
                    S.form("Remove Participant", [{ name: "reason", label: "Cancellation Reason", type: "textarea", required: true }],
                        async (fields) => {
                            await call("participants", "DELETE", { ...fields, eventId: selected.id, regId: record.regId });
                            await load();
                            S.message("Participant removed and student notified.");
                        });
                };
            }
            S.modal(details, true);
        }

        function addStudent() {
            const body = node("div", null, "grid gap-2");
            const label = node("label", "Search Student Accounts", "font-label text-label-sm");
            const input = node("input", null, S.inputClass);
            input.type = "search";
            label.append(input);
            const results = node("div", null, "grid gap-2 max-h-60 overflow-y-auto");
            body.append(label, results);
            const close = S.customDialog("Add Participant", body, []);
            let latest = 0;
            let timer;
            input.oninput = () => {
                const sequence = ++latest;
                clearTimeout(timer);
                timer = setTimeout(() => run(async () => {
                    const rows = await call("participants?" + new URLSearchParams({ eventId: selected.id, q: input.value }));
                    if (sequence !== latest) return;
                    S.repeat(results, rows, (student) => {
                        const choice = node("button", join(student.name, student.id, student.faculty), S.btn);
                        choice.onclick = () => {
                            close();
                            const fields = [];
                            if (selected.type === "PAID") fields.push({ name: "paymentRef", label: "Submitted Payment Reference", required: true });
                            if (selected.type === "COMPETITION") fields.push(
                                { name: "teamName", label: "Team Name", required: true },
                                { name: "teamSize", label: "Team Size", type: "number", required: true, min: selected.teamMin, max: selected.teamMax });
                            fields.push({ name: "reminder", label: "Reminder",
                                options: [["NONE", "No reminder"], ["1H", "1 Hour Before"], ["1D", "1 Day Before"], ["3D", "3 Days Before"]] });
                            S.form("Register " + student.name, fields, async (values) => {
                                await call("participants", "POST", { ...values, eventId: selected.id, studentId: student.id });
                                await load();
                                S.message("Participant registered and notified.");
                            });
                        };
                        return choice;
                    }, "No matching student accounts.");
                }), 180);
            };
        }
        function filterEvents() {
            const preferred = initialSelection || eventSelect.value;
            initialSelection = null;
            const list = events.filter((event) => !category.value || event.category === category.value).sort(byDate);
            S.options(eventSelect, list.map((event) => [event.id, join(event.title, type(event), fee(event))]));
            if (list.some((event) => event.id === preferred)) eventSelect.value = preferred;
            return load();
        }
        add.onclick = addStudent;
        search.oninput = draw;
        category.onchange = () => run(filterEvents);
        eventSelect.onchange = () => run(load);
        S.action(q("header"), "Export CSV", () => {
            if (!recordSet) return S.message("Select an event to export.", true);
            S.download("registrations", selected.id + "-registrations.csv", selected.id);
        });
        await filterEvents();
    }

    return { dashboard, "my-events": myEvents, "create-event": create, registrations };
})();
