/**
 * CampusPulse Event Feed page (Phase 6B).
 *
 * The student's home screen: weekly AI summary, search, category /
 * time / fee filters, and event cards fed by GET /api/events (real
 * Java backend data; only APPROVED events can ever arrive).
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const EventsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    // filter state (the ONLY state; data always comes from the server)
    let filters = { q: "", category: "", when: "upcoming", fee: "" };

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "Event Feed"));

        // ---- weekly summary (AI, cached server-side) ----
        const summaryBox = UI.el("div", "weekly-summary");
        summaryBox.setAttribute("id", "weekly-summary");
        summaryBox.appendChild(UI.loading("Weekly summary\u2026"));
        card.appendChild(summaryBox);

        // ---- search + filters ----
        const controls = UI.el("div", "feed-controls");
        controls.appendChild(buildSearch());
        controls.appendChild(buildFilters());
        card.appendChild(controls);

        container.appendChild(card);

        // ---- results ----
        const listBox = UI.el("div", "event-grid");
        listBox.setAttribute("id", "event-list");
        listBox.appendChild(UI.loading("Loading events\u2026"));
        container.appendChild(listBox);

        loadSummary(summaryBox);
        loadEvents(listBox);
        return null;   // no cleanup
    }

    function buildSearch() {
        const bar = UI.el("form", "search-bar");
        bar.setAttribute("role", "search");
        const input = UI.el("input", "search-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "feed-search");
        input.setAttribute("placeholder", "Search events\u2026");
        input.setAttribute("aria-label", "Search events by keyword");
        input.value = filters.q;
        input.addEventListener("input", () => {
            filters.q = input.value;
            scheduleReload();
        });
        bar.appendChild(input);
        return bar;
    }

    function buildFilters() {
        const row = UI.el("div", "filter-row");

        const cat = UI.el("label", "filter-item");
        cat.appendChild(UI.el("span", null, "Category"));
        const catSel = UI.el("select", "select");
        catSel.setAttribute("aria-label", "Filter by category");
        const catAll = UI.el("option", null, "All categories");
        catAll.value = "";
        catSel.appendChild(catAll);
        const categories = ["Academic Talk", "Workshop", "Competition",
            "Sports", "Club Activity", "Career", "Volunteering"];
        for (const c of categories) {
            const opt = UI.el("option", null, c);
            opt.value = c;
            catSel.appendChild(opt);
        }
        catSel.value = filters.category;
        catSel.addEventListener("change", () => {
            filters.category = catSel.value;
            reload();
        });
        cat.appendChild(catSel);
        row.appendChild(cat);

        const when = UI.el("label", "filter-item");
        when.appendChild(UI.el("span", null, "When"));
        const whenSel = UI.el("select", "select");
        whenSel.setAttribute("aria-label", "Filter upcoming or past events");
        const pairs1 = [["upcoming", "Upcoming"], ["past", "Past events"]];
        for (const pair of pairs1) {
            const opt = UI.el("option", null, pair[1]);
            opt.value = pair[0];
            whenSel.appendChild(opt);
        }
        whenSel.value = filters.when;
        whenSel.addEventListener("change", () => {
            filters.when = whenSel.value;
            reload();
        });
        when.appendChild(whenSel);
        row.appendChild(when);

        const fee = UI.el("label", "filter-item");
        fee.appendChild(UI.el("span", null, "Fee"));
        const feeSel = UI.el("select", "select");
        feeSel.setAttribute("aria-label", "Filter free or paid events");
        const pairs2 = [["", "Any"], ["free", "Free"], ["paid", "Paid"]];
        for (const pair of pairs2) {
            const opt = UI.el("option", null, pair[1]);
            opt.value = pair[0];
            feeSel.appendChild(opt);
        }
        feeSel.value = filters.fee;
        feeSel.addEventListener("change", () => {
            filters.fee = feeSel.value;
            reload();
        });
        fee.appendChild(feeSel);
        row.appendChild(fee);

        return row;
    }

    /** Debounced reload while typing in the search box. */
    let reloadTimer = null;
    function scheduleReload() {
        if (reloadTimer) {
            window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(reload, 300);
    }

    function reload() {
        const list = document.getElementById("event-list");
        if (list) {
            list.innerHTML = "";
            list.appendChild(UI.loading("Loading events\u2026"));
            loadEvents(list);
        }
    }

    async function loadEvents(listBox) {
        let events;
        try {
            events = await CampusPulseApi.events(filters);
        } catch (err) {
            listBox.innerHTML = "";
            listBox.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        const list = events || [];
        listBox.innerHTML = "";
        if (list.length === 0) {
            listBox.appendChild(UI.emptyState(
                "No events found",
                filters.q
                    ? "No events match \u201C" + filters.q + "\u201D. Try another keyword."
                    : "There are no events to show for these filters."));
            return;
        }
        for (const event of list) {
            listBox.appendChild(eventCard(event));
        }
    }

    /** One event card (all text via textContent - XSS safe). */
    function eventCard(event) {
        const card = UI.el("article", "event-card");
        if (event.highlight) {
            card.classList.add("event-highlight");
        }

        const header = UI.el("div", "event-header");
        header.appendChild(UI.badge(event.category, "primary"));
        header.appendChild(UI.badge(event.feeDisplay,
            event.type === "FREE" ? "success" : "warning"));
        if (event.highlight) {
            header.appendChild(UI.badge("Matches your interests", "warning"));
        }
        card.appendChild(header);

        card.appendChild(UI.el("h3", "event-title", event.title));

        const meta = UI.el("div", "event-meta");
        const dateItem = UI.el("span", null,
            "\uD83D\uDCC5 " + UI.formatDate(event.date));
        const timeItem = UI.el("span", null, "\uD83D\uDD52 " + event.time);
        const placeItem = UI.el("span", null,
            "\uD83D\uDCCD " + event.club + " \u00B7 " + event.venue);
        const deadlineItem = UI.el("span", null,
            "Register by " + UI.formatDate(event.deadline));
        meta.appendChild(dateItem);
        meta.appendChild(timeItem);
        meta.appendChild(placeItem);
        meta.appendChild(deadlineItem);
        card.appendChild(meta);

        const footer = UI.el("div", "event-footer");
        footer.appendChild(UI.el("span", "text-muted",
            filters.when === "past" ? "Past event" : event.club));
        const details = UI.button("View details", "primary",
            () => CampusPulseRouter.go("/event/" + event.id), "btn-sm");
        footer.appendChild(details);
        card.appendChild(footer);
        return card;
    }

    async function loadSummary(summaryBox) {
        let data;
        try {
            data = await CampusPulseApi.weeklySummary();
        } catch (err) {
            summaryBox.innerHTML = "";
            return;   // summary is optional: never block the feed
        }
        summaryBox.innerHTML = "";
        const heading = UI.el("div", "summary-heading");
        heading.appendChild(UI.el("strong", null, "This week"));
        if (data.fromFallback) {
            heading.appendChild(UI.badge("offline mode", "warning"));
        } else {
            heading.appendChild(UI.badge("AI", "primary"));
        }
        summaryBox.appendChild(heading);
        const text = UI.el("div", "summary-text");
        // preserve line breaks (safe: text nodes + <br>, never innerHTML)
        const lines = String(data.text || "").split("\n");
        for (let i = 0; i < lines.length; i++) {
            if (i > 0) {
                text.appendChild(document.createElement("br"));
            }
            if (lines[i]) {
                text.appendChild(document.createTextNode(lines[i]));
            }
        }
        summaryBox.appendChild(text);
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server. Please check that "
                + "the server is running.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.EventsPage = EventsPage;
