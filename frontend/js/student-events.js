/* global StudentUI */
"use strict";

const StudentEvents = (() => {
    const S = StudentUI;
    const { api, main, q, all, section, set, fill, text, node, date, clock, join,
        eventUrl, today, days, countdown, repeat, run, options } = S;
    const fee = (event) => event.registrationPrice > 0
        ? "RM " + event.registrationPrice.toFixed(2) + (event.type === "COMPETITION" ? " / team" : "")
        : "Free";
    const stamp = (event) => join(date(event.date || event.eventDate), clock(event.time || event.eventTime));
    const typeName = (event) => ({ FREE: "Free Event", PAID: "Paid Event", COMPETITION: "Competition Event" })[event.type];
    const shortDate = (value) => date(value, { month: "short", day: "numeric" });
    const registrations = () => api.request("GET", "/api/me/student-registrations");
    const registeredIds = (rows) => new Set(rows.filter((row) => !row.cancelledOn).map((row) => row.eventId));

    function availability(event, registered) {
        if (registered) return "Already Registered";
        if (event.status !== "APPROVED" || event.deadline < today() || event.date < today()) return "Registration Closed";
        if (event.remainingSeats <= 0) return "Fully Booked";
        return days(event.deadline) <= 3 ? "Closing Soon" : "Registration Open";
    }

    function capacity(bar, event) {
        const remaining = Math.max(0, event.remainingSeats);
        const filled = event.capacity - remaining;
        const percent = event.capacity ? Math.min(100, Math.round(filled / event.capacity * 100)) : 0;
        bar.style.width = percent + "%";
        return { filled, remaining, percent };
    }

    function eventLink(root, id) {
        q("a", root).href = eventUrl(id);
    }

    async function home() {
        const welcome = section("Welcome");
        set(welcome, "h2", "Welcome back, " + S.user.name + "!");
        text(all("span", welcome).at(-1), date(today(), { weekday: "long", day: "numeric", month: "short", year: "numeric" }));
        const summary = section("AI Weekly Summary");
        set(summary, "p", "Loading the weekly summary…");
        const refresh = q("button", summary);
        const loadSummary = async (force = false) => {
            try {
                const result = await api.request("GET", "/api/ai/weekly-summary" + (force ? "?refresh=true" : ""));
                set(summary, "p", result.text);
            } catch (error) {
                set(summary, "p", "The weekly summary is currently unavailable.");
                throw error;
            }
        };
        refresh.onclick = () => run(() => loadSummary(true), refresh);
        const [feed, calendar] = await Promise.all([api.events(), api.calendar()]);
        const events = feed;
        const upcoming = calendar.upcoming.slice().sort((a, b) => a.eventDate.localeCompare(b.eventDate)
            || a.eventTime.localeCompare(b.eventTime));
        const registered = registeredIds(calendar.registrations);
        const recommended = section("Recommended for you");
        const interests = S.preferences.interests;
        set(recommended, "p", interests ? "Matched to your selected interests: " + interests.split(",").join(", ")
            : "Upcoming campus events you can explore.");
        const recHost = recommended.lastElementChild;
        const templates = all("article", recHost);
        repeat(recHost, events.filter((event) => (!interests || event.highlight) && !registered.has(event.id)).slice(0, 3), (event) => {
            const card = templates[(event.category === "Competition") ? 1 : event.category === "Career" ? 2 : 0].cloneNode(true);
            const spans = all("span", card);
            text(spans[0], event.category);
            text(spans[1], ({ Workshop: "code", Competition: "emoji_events", Career: "work",
                Sports: "sports_soccer", Volunteering: "volunteer_activism" })[event.category] || "event");
            text(spans[2], fee(event));
            text(spans[3], Math.max(0, event.remainingSeats) + " seats left");
            set(card, "h3", event.title);
            fill(all("p", card), [join(event.club, stamp(event)), event.venue]);
            eventLink(card, event.id);
            return card;
        }, interests ? "No matching upcoming events." : "No upcoming events.");
        const upcomingHost = section("Your upcoming events").lastElementChild;
        const upcomingTemplate = upcomingHost.firstElementChild;
        const eventById = new Map(events.map((event) => [event.id, event]));
        repeat(upcomingHost, upcoming.slice(0, 3), (row) => {
            const card = upcomingTemplate.cloneNode(true);
            set(card, "h3", row.title);
            set(card, "p", join(stamp(row), row.venue, eventById.get(row.eventId)?.club));
            const badges = all("h3 + p + div > span", card);
            text(badges[0], countdown(row.eventDate));
            badges[1].lastChild.textContent = S.reminders[row.reminder];
            eventLink(card, row.eventId);
            return card;
        }, "Your upcoming registrations will appear here.");
        const deadlineHost = section("Register Soon!").lastElementChild;
        const deadlineTemplate = deadlineHost.firstElementChild;
        const deadlines = events.filter((event) => !registered.has(event.id) && availability(event) === "Closing Soon")
            .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 3);
        repeat(deadlineHost, deadlines, (event) => {
            const row = deadlineTemplate.cloneNode(true);
            set(row, "h3", event.title);
            set(row, "p", join("Closes " + shortDate(event.deadline), days(event.deadline) + " days left",
                event.remainingSeats + " seats", fee(event)));
            eventLink(row, event.id);
            return row;
        }, "No registration deadlines in the next three days.");
        all("a", section("AI Assistant Shortcut")).filter((link) => link.textContent.trim().endsWith("?"))
            .forEach((link) => { link.href = S.url("ask-eva") + "?q=" + encodeURIComponent(link.textContent.trim()); });
        run(() => loadSummary());
    }

    async function explore() {
        const [feed, records] = await Promise.all([api.events(), registrations()]);
        const events = feed;
        const mine = registeredIds(records);
        const filter = section("Filter and sort events");
        const grid = section("Approved campus events");
        const templates = all("article", grid);
        // Keep the category and availability tints from their respective designs.
        const categoryCards = ["Workshop", "Competition", "Club Activity", "Academic Talk", "Sports", "Volunteering"];
        const filters = all("label select", filter);
        const [type, when, available, club, price] = filters;
        const sort = q('[aria-label="Sort events"]');
        const search = q("#event-search-input");
        const categoryTabs = all('[aria-label="Event categories"] button');
        options(type, [["", "All Types"], ["FREE", "Free Event"], ["PAID", "Paid Event"], ["COMPETITION", "Competition Event"]]);
        options(available, [["", "All Availability"], ["open", "Registration Open"], ["seats", "Seats Available"],
            ["full", "Fully Booked"], ["closed", "Registration Closed"]]);
        options(club, [["", "All Clubs"], ...Array.from(new Set(events.map((event) => event.club))).sort().map((name) => [name, name])]);
        const range = node("div", null, "flex flex-wrap gap-gutter-md");
        range.hidden = true;
        const dateFields = ["From", "Through"].map((label) => {
            const wrapper = node("label", null, "grid gap-gutter-xs font-label text-label-sm");
            const input = node("input", null, S.fieldClass);
            input.type = "date";
            wrapper.append(node("span", label), input);
            range.append(wrapper);
            return input;
        });
        filter.children[0].after(range);
        when.onchange = () => { range.hidden = when.selectedIndex !== 5; };
        let criteria = { type: "", when: 0, available: "", club: "", price: 0, from: "", through: "" };
        let category = "";
        let timer;
        let requestVersion = 0;
        const apply = () => {
            const [from, through] = dateFields.map((input) => input.value);
            if (when.selectedIndex === 5 && (!from || !through || from > through)) {
                S.say("Choose a valid start and end date.", true);
                return;
            }
            criteria = { type: type.value, when: when.selectedIndex, available: available.value,
                club: club.value, price: price.selectedIndex, from, through };
            draw();
        };
        async function draw() {
            const version = ++requestVersion;
            const rows = await run(() => api.events({
                q: search.value.trim(), category, type: criteria.type, club: criteria.club,
                availability: criteria.available, fee: ["", "free", "paid"][criteria.price],
                when: ["upcoming", "today", "tomorrow", "week", "month", "custom"][criteria.when],
                from: criteria.from, through: criteria.through,
                sort: ["earliest", "latest", "deadline", "price-low", "price-high", "name"][sort.selectedIndex]
            }));
            if (!rows || version !== requestVersion) return;
            repeat(grid, rows, (event) => {
                const status = availability(event, mine.has(event.id));
                const index = ["Registration Open", "Closing Soon", "Already Registered", "Fully Booked"].indexOf(status);
                const card = templates[index < 0 ? 3 : index].cloneNode(true);
                const categoryIndex = categoryCards.indexOf(event.category);
                if (categoryIndex >= 0) q("span", card).className = q("span", templates[categoryIndex]).className;
                const { filled, remaining } = capacity(q(".rounded-full.overflow-hidden > div", card), event);
                fill(all("span", card), [event.category, status, filled + " / " + event.capacity + " filled",
                    remaining + " seats left", fee(event)]);
                set(card, "h2", event.title);
                fill(all("p", card), [join(event.club, stamp(event)), join(event.venue, "Closes " + shortDate(event.deadline))]);
                eventLink(card, event.id);
                return card;
            }, "No approved events match your search and filters.");
        }
        let ready = false;
        S.tabs(categoryTabs, 0, (index) => {
            category = index ? S.categories[index - 1] : "";
            if (ready) draw();
        });
        ready = true;
        await draw();
        search.oninput = () => {
            clearTimeout(timer);
            timer = setTimeout(draw, 200);
        };
        sort.onchange = draw;
        q("#clear-search-btn").onclick = () => { search.value = ""; search.focus(); draw(); };
        S.action(filter, "Apply Filters", apply);
        S.action(filter, "Reset Filters", () => {
            filters.forEach((select) => { select.selectedIndex = 0; });
            sort.selectedIndex = 0;
            search.value = "";
            range.hidden = true;
            dateFields.forEach((input) => { input.value = ""; });
            categoryTabs[0].click();
            apply();
        });
        const original = grid.className;
        const viewButtons = all('button[aria-label$="view"]', filter);
        const viewClass = viewButtons.map((button) => button.className);
        viewButtons.forEach((button, index) => {
            button.onclick = () => {
                grid.className = index ? original.replace(/(?:sm:|md:|lg:)grid-cols-\d+\s*/g, "") : original;
                viewButtons.forEach((item, i) => {
                    item.className = viewClass[i === index ? 0 : 1];
                    item.setAttribute("aria-pressed", String(i === index));
                });
            };
        });
    }

    async function details() {
        const id = new URLSearchParams(location.search).get("id");
        if (!id) {
            main.replaceChildren(node("p", "Choose an event from Explore Events."));
            return;
        }
        const event = await api.eventDetails(id);
        const hero = section("Event header");
        const aside = q("aside", main);
        const register = q("#open-comp-reg");
        const dialog = q("#comp-reg-modal");
        const success = q("#success-reg-modal");
        const statusNodes = [all("span", hero)[2], q("h3 + span", aside)];
        let registered = Boolean(event.myRegistration);
        const remaining = event.remainingSeats;
        set(hero, "h2", event.title);
        set(hero, "p", "Organised by " + event.club);
        fill(all(":scope > div:first-of-type > div:first-of-type > span", hero), [event.category, typeName(event), availability(event, registered)]);
        text(q("#event-desc"), event.description || "No description provided.");
        const announcement = q("#event-desc").nextElementSibling;
        const match = event.description?.match(/(?:Important Announcement|Announcement):\s*(.+)/i);
        if (match) announcement.lastChild.textContent = " " + match[1];
        else announcement.hidden = true;
        const info = q("#event-desc").closest("section").nextElementSibling;
        fill(all("p", info), [date(event.date, { dateStyle: "full" }),
            [clock(event.time), clock(event.endTime)].filter(Boolean).join(" – "),
            event.venue, "", event.club, "", "Team Size: " + event.teamMin + " – " + event.teamMax + " members",
            "Prize Pool: " + (event.prize || "—")]);
        info.lastElementChild.hidden = event.type !== "COMPETITION";
        const bar = q(".overflow-hidden > div", aside);
        function refresh() {
            const state = availability(event, registered);
            statusNodes.forEach((item) => text(item, state));
            const { filled, remaining: seats, percent } = capacity(bar, event);
            fill(all("strong", aside), [fee(event), date(event.deadline), event.capacity + " participants", seats + " seats left"]);
            fill(all(".tabular-nums.mb-1\\.5 > span", aside), [filled + " registered", percent + "% full"]);
            text(register, registered ? "View My Registration" : state === "Registration Open" || state === "Closing Soon"
                ? "Register Now" + (event.type === "COMPETITION" ? " (Competition)" : "") : state);
            register.disabled = !registered && state !== "Registration Open" && state !== "Closing Soon";
        }
        refresh();
        const translateButtons = all("[data-lang]", main);
        const translateClasses = translateButtons.map((button) => button.className);
        for (const button of translateButtons) {
            button.onclick = () => run(async () => {
                const lang = button.dataset.lang;
                const translated = lang === "en" ? null : await api.translate(id, lang);
                text(q("#event-desc"), translated ? translated.text : event.description);
                text(q("#lang-badge"), lang === "en" ? "Original (English)"
                    : button.textContent + (translated.fromFallback ? " · translation unavailable" : ""));
                translateButtons.forEach((item) => { item.className = translateClasses[item === button ? 0 : 1]; });
            }, button);
        }
        const fields = all("label", dialog);
        const team = q("input[type=text]", dialog);
        const size = q("input[type=number]", dialog);
        const reminder = q("select", dialog);
        const paymentLabel = fields[0].cloneNode(true);
        const payment = q("input", paymentLabel);
        set(paymentLabel, "span", "Payment Reference *");
        payment.placeholder = "Enter your payment reference";
        fields[0].before(paymentLabel);
        if (event.paymentInstructions) {
            paymentLabel.append(S.node("span", event.paymentInstructions, "font-body text-body-sm text-light-on-surface-variant"));
        }
        paymentLabel.hidden = event.type !== "PAID";
        fields[0].hidden = fields[1].hidden = event.type !== "COMPETITION";
        size.min = event.teamMin ?? 1;
        size.max = event.teamMax ?? 1;
        size.value = size.min;
        set(fields[1], "span", "Team Size (Min " + size.min + ", Max " + size.max + ") *");
        text(q("#comp-reg-title"), typeName(event).replace(" Event", "") + " Registration");
        fill(all("p", dialog), [event.title, join("Student: " + S.user.name,
            S.preferences.matric, event.type === "COMPETITION" ? "Prize: " + event.prize : fee(event))]);
        options(reminder, Object.entries(S.reminders).filter(([key]) => {
            const hours = ({ "1H": 1, "1D": 24, "3D": 72 })[key];
            const start = new Date(event.date + "T" + event.time + "+08:00");
            return !hours || start - Date.now() >= hours * 3600000;
        }));
        if (all("option", reminder).some((option) => option.value === S.preferences.reminder)) {
            reminder.value = S.preferences.reminder;
        }
        register.onclick = () => {
            if (registered) location.assign(S.url("my-registrations"));
            else S.modal(dialog, true);
        };
        all("[data-close-modal]", dialog).forEach((button) => { button.onclick = () => S.modal(dialog, false); });
        q("[data-close-modal]", success).onclick = () => location.assign(S.url("explore-events"));
        const confirm = q("[data-confirm-reg]", dialog);
        confirm.onclick = () => run(async () => {
            if (event.type === "COMPETITION" && (!team.value.trim() || !size.value || !size.checkValidity())) {
                throw new Error("Enter a team name and a valid team size.");
            }
            if (event.type === "PAID" && !payment.value.trim()) throw new Error("Enter a payment reference.");
            const options = { reminder: reminder.value };
            if (event.type === "COMPETITION") {
                options.teamName = team.value.trim();
                options.teamSize = Number(size.value);
            }
            if (event.type === "PAID") options.paymentRef = payment.value.trim();
            const row = await api.register(id, options);
            const values = [event.title, stamp(event), event.venue, row.regId, S.reminders[row.reminder]];
            all("p", success).forEach((line, index) => { line.lastChild.textContent = " " + values[index]; });
            event.remainingSeats = Math.max(0, remaining - 1);
            registered = true;
            refresh();
            S.modal(dialog, false);
            S.modal(success, true);
            S.updateBadge((await S.account()).unreadCount);
        }, confirm);
    }

    async function myRegistrations() {
        let records = await registrations();
        let tab = 0;
        const list = section("Registered events list");
        const templates = all("article", list);
        const summary = section("Registration summary");
        const search = q("input[type=search]", main);
        const [category, sort] = all("select", main);
        options(category, [["", "All Categories"], ...S.categories.map((item) => [item, item])]);
        const dialog = q("#cancel-modal");
        let selection;
        const current = (row) => row.eventDate >= today();
        const tabButtons = all('[role="tablist"] button', main);
        function draw() {
            const active = records.filter((row) => !row.cancelledOn);
            const upcoming = active.filter(current).length;
            fill(all("article p", summary), [active.length, upcoming, active.length - upcoming]);
            const rows = records.filter((row) => (tab === 3 ? row.cancelledOn
                : !row.cancelledOn && (tab === 0 || (tab === 1 ? current(row) : !current(row))))
                && (!category.value || row.category === category.value)
                && (row.title || row.eventId).toLowerCase().includes(search.value.trim().toLowerCase()));
            rows.sort((a, b) => sort.selectedIndex ? b.registeredOn.localeCompare(a.registeredOn)
                : (a.eventDate || "").localeCompare(b.eventDate || ""));
            repeat(list, rows, (row) => {
                const type = row.type === "COMPETITION" ? 2 : row.type === "PAID"
                    || (!row.type && row.paymentRef && row.paymentRef !== "-") ? 1 : 0;
                const card = templates[type].cloneNode(true);
                const team = "Team: " + row.teamName + " (" + row.teamSize + " members)";
                const payment = join("Fee: " + fee(row), type === 1 && "Ref: " + row.paymentRef);
                const remind = "Reminder: " + S.reminders[row.reminder];
                fill(all("span", card), [row.category || "Event", row.cancelledOn ? "Cancelled" : "Confirmed",
                    join("ID: " + row.regId, "Registered " + shortDate(row.registeredOn)),
                    row.cancelledOn ? "Cancelled " + date(row.cancelledOn) : countdown(row.eventDate),
                    type === 2 ? team : type === 1 ? payment : remind, type ? remind : payment]);
                set(card, "h2", row.title || row.eventId);
                set(card, "p", join(row.club, stamp(row), row.venue));
                const [view, cancel] = all("button", card);
                view.hidden = !row.eventDate;
                view.onclick = () => location.assign(eventUrl(row.eventId));
                cancel.hidden = Boolean(row.cancelledOn) || !current(row);
                cancel.onclick = () => { selection = row; S.modal(dialog, true); };
                return card;
            }, "No registrations match this view.");
        }
        S.tabs(tabButtons, 0, (index) => { tab = index; draw(); });
        search.oninput = category.onchange = sort.onchange = draw;
        q("#keep-reg-btn").onclick = () => S.modal(dialog, false);
        const confirm = q("#confirm-cancel-btn");
        confirm.onclick = () => run(async () => {
            await api.cancelRegistration(selection.eventId);
            S.modal(dialog, false);
            records = await registrations();
            draw();
            S.updateBadge((await S.account()).unreadCount);
            S.say("Registration cancelled.");
        }, confirm);
    }

    async function calendarPage() {
        let calendar = await api.calendar();
        let selected = today();
        let month = selected.slice(0, 7);
        const grid = section("Monthly calendar").lastElementChild;
        const normal = grid.children[1].className;
        const eventStyle = q("span.truncate", grid).className;
        const agenda = section("Daily agenda");
        const agendaTemplate = agenda.lastElementChild;
        agendaTemplate.remove();
        const upcoming = section("Upcoming registered events").lastElementChild;
        const listTemplate = upcoming.firstElementChild;
        const displayMonth = q('[aria-label="Previous Month"]').nextElementSibling;
        const order = (a, b) => a.eventDate.localeCompare(b.eventDate) || a.eventTime.localeCompare(b.eventTime);
        const dayKey = (day) => day.toISOString().slice(0, 10);
        function draw() {
            text(displayMonth, date(month + "-01", { month: "long", year: "numeric" }));
            const first = new Date(month + "-01T12:00:00Z");
            const offset = (first.getUTCDay() + 6) % 7;
            const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
            const count = Math.ceil((offset + length) / 7) * 7;
            grid.replaceChildren();
            for (let i = 0; i < count; i++) {
                const day = new Date(first.getTime() + (i - offset) * 86400000);
                const key = dayKey(day);
                const button = node("button", day.getUTCDate(), normal + " w-full text-left align-top overflow-hidden hover:bg-light-surface-subtle");
                button.type = "button";
                button.setAttribute("aria-label", date(key, { dateStyle: "full" }));
                button.setAttribute("aria-pressed", String(key === selected));
                if (!key.startsWith(month)) button.classList.add("text-light-on-surface-variant");
                if (key === selected) button.classList.add("border", "border-navy-brand", "bg-light-surface-subtle");
                if (key === today()) button.append(node("span", "Today", "block text-[10px] text-on-gold bg-gold-soft"));
                calendar.registrations.filter((row) => row.eventDate === key).sort(order).slice(0, 2)
                    .forEach((row) => button.append(node("span", row.title, eventStyle)));
                button.onclick = () => { selected = key; month = key.slice(0, 7); draw(); q('[aria-pressed="true"]', grid)?.focus(); };
                grid.append(button);
            }
            set(agenda, "h2", date(selected, { dateStyle: "full" }));
            all(":scope > :not(:first-child)", agenda).forEach((item) => item.remove());
            const dayEvents = calendar.registrations.filter((row) => row.eventDate === selected).sort(order);
            set(agenda, "p", dayEvents.length + " scheduled " + (dayEvents.length === 1 ? "event" : "events"));
            for (const row of dayEvents) {
                const card = agendaTemplate.cloneNode(true);
                set(card, "span", row.category);
                set(card, "h3", row.title);
                fill(all("p", card), [join(clock(row.eventTime), row.venue), "Reminder: " + S.reminders[row.reminder]]);
                eventLink(card, row.eventId);
                const edit = q("button", card);
                edit.hidden = row.eventDate < today();
                edit.onclick = () => S.formDialog("Edit Reminder", [
                    { name: "reminder", label: "Event Reminder", options: Object.entries(S.reminders), value: row.reminder }
                ], async (fields) => {
                    await api.setReminder(row.eventId, fields.reminder.value);
                    calendar = await api.calendar();
                    draw();
                    S.say("Reminder updated.");
                });
                agenda.append(card);
            }
            repeat(upcoming, calendar.upcoming.filter((row) => row.eventDate.startsWith(month)).sort(order), (row) => {
                const item = listTemplate.cloneNode(true);
                set(item, "strong", join(shortDate(row.eventDate), row.title));
                set(item, "span", " · " + join(clock(row.eventTime), row.venue, countdown(row.eventDate),
                    "Reminder: " + S.reminders[row.reminder]));
                eventLink(item, row.eventId);
                return item;
            }, "No upcoming registered events this month.");
        }
        for (const [label, adjustment] of [["Previous Month", -1], ["Next Month", 1]]) {
            q('[aria-label="' + label + '"]').onclick = () => {
                const first = new Date(month + "-01T12:00:00Z");
                first.setUTCMonth(first.getUTCMonth() + adjustment);
                selected = dayKey(first);
                month = selected.slice(0, 7);
                draw();
            };
        }
        S.action(q("header"), "Today", () => { selected = today(); month = selected.slice(0, 7); draw(); });
        const dialog = q("#export-modal");
        q("#open-export-modal").onclick = () => S.modal(dialog, true);
        q("#close-export-modal").onclick = () => S.modal(dialog, false);
        q("#confirm-export-modal").onclick = () => {
            const link = node("a");
            link.href = "/api/calendar/export.ics";
            link.download = "campuspulse-calendar.ics";
            link.click();
            S.modal(dialog, false);
        };
        draw();
    }

    return { home, "explore-events": explore, "event-details": details,
        "my-registrations": myRegistrations, "my-calendar": calendarPage };
})();
