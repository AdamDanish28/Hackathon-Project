/**
 * CampusPulse Event Feed page (Phase 8 redesign).
 *
 * Layout from design-references/Regular User/
 * campuspulse_student_event_feed: AI digest banner ("This Week on
 * Campus" with deadline tiles), unified search/filter bar, and a
 * 3-column event card grid. All data comes from the Java backend
 * (GET /api/events, GET /api/ai/weekly-summary).
 *
 * SECURITY: all user-generated text inserted via textContent only.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const EventsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    let filters = { q: "", category: "", when: "upcoming", fee: "" };

    function render(query, container) {
        container.appendChild(buildDigestBanner());
        container.appendChild(buildFilterCard());

        const listBox = UI.el("div", "event-grid-cp");
        listBox.setAttribute("id", "event-list");
        listBox.appendChild(UI.loading("Loading events\u2026"));
        container.appendChild(listBox);

        loadDigest();
        loadEvents(listBox);
        return null;
    }

    // ---- AI digest banner ----

    function buildDigestBanner() {
        const banner = UI.el("section", "digest-banner");
        banner.setAttribute("aria-label", "This week on campus");
        banner.setAttribute("id", "digest-banner");

        const header = UI.el("div", "digest-banner-header");
        const title = UI.el("div", "digest-banner-title");
        title.appendChild(UI.icon("auto_awesome"));
        title.appendChild(UI.el("span", null, "This Week on Campus"));
        header.appendChild(title);
        const badge = UI.el("span", "cp-pill cp-pill-gold", "AI Digest");
        badge.setAttribute("id", "digest-badge");
        header.appendChild(badge);
        banner.appendChild(header);

        const tiles = UI.el("div", "digest-tiles");
        tiles.setAttribute("id", "digest-tiles");
        tiles.appendChild(UI.loading("Weekly summary\u2026"));
        banner.appendChild(tiles);
        return banner;
    }

    async function loadDigest() {
        const tiles = document.getElementById("digest-tiles");
        const badge = document.getElementById("digest-badge");
        if (!tiles) {
            return;
        }
        let summary = null;
        try {
            summary = await CampusPulseApi.weeklySummary();
        } catch (err) {
            summary = null;
        }

        // deadline tiles: approved events closing within 7 days
        let events = [];
        try {
            events = await CampusPulseApi.events({ when: "upcoming" });
        } catch (err) {
            events = [];
        }
        const urgent = [];
        for (const e of events) {
            const days = UI.daysUntil(e.deadline);
            if (days >= 0 && days <= 7) {
                urgent.push(e);
            }
        }
        // sort by deadline (closest first), max 2 tiles as in the design
        urgent.sort((a, b) => UI.daysUntil(a.deadline)
            - UI.daysUntil(b.deadline));
        const shown = urgent.slice(0, 2);

        tiles.replaceChildren();
        if (shown.length === 0) {
            tiles.appendChild(UI.el("p", "digest-tile-meta",
                "No registration deadlines in the next 7 days."));
        }
        for (const e of shown) {
            tiles.appendChild(digestTile(e));
        }

        if (badge && shown.length > 0) {
            badge.textContent = "AI Digest \u00B7 " + shown.length
                + (shown.length === 1 ? " urgent" : " urgent");
        }

        // append the AI text line after the tiles
        if (summary && summary.text) {
            const note = UI.el("p", "digest-tile-meta", summary.text);
            note.style.margin = "0";
            tiles.appendChild(note);
        }
    }

    function digestTile(event) {
        const tile = UI.el("div", "digest-tile");
        const titleRow = UI.el("div", "digest-tile-title-row");
        titleRow.appendChild(UI.el("span", "digest-tile-title", event.title));
        const days = UI.daysUntil(event.deadline);
        const urgentText = days === 0 ? "Closes today"
            : days === 1 ? "Closes tomorrow"
            : "Closes " + UI.formatDate(event.deadline);
        titleRow.appendChild(UI.el("span", "digest-tile-urgent", urgentText));
        tile.appendChild(titleRow);
        tile.appendChild(UI.el("p", "digest-tile-meta",
            UI.formatDate(event.date) + " \u00B7 " + event.venue
            + " \u00B7 Register by " + UI.formatDate(event.deadline)));
        return tile;
    }

    // ---- search + filter bar ----

    function buildFilterCard() {
        const card = UI.el("section", "feed-filter-card");
        card.setAttribute("aria-label", "Search and filter events");

        const search = UI.el("label", "cp-field");
        search.appendChild(UI.el("span", "cp-label cp-label-sm", "Search"));
        const wrap = UI.el("div", "cp-search-wrap");
        wrap.appendChild(UI.icon("search"));
        const input = UI.el("input", "cp-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "feed-search");
        input.setAttribute("placeholder", "Search events...");
        input.setAttribute("aria-label", "Search events by keyword");
        input.value = filters.q;
        input.addEventListener("input", () => {
            filters.q = input.value;
            scheduleReload();
        });
        wrap.appendChild(input);
        search.appendChild(wrap);
        card.appendChild(search);

        card.appendChild(buildSelect("Category", "filter-category",
            [["", "All categories"]].concat(categoryOptions()),
            filters.category, (v) => { filters.category = v; reload(); }));

        card.appendChild(buildSelect("When", "filter-when", [
            ["upcoming", "Upcoming"],
            ["week", "This week"],
            ["all", "All dates"],
            ["past", "Past"]
        ], filters.when, (v) => { filters.when = v; reload(); }));

        card.appendChild(buildSelect("Fee", "filter-fee", [
            ["", "Any"],
            ["free", "Free"],
            ["paid", "Paid / Prize"]
        ], filters.fee, (v) => { filters.fee = v; reload(); }));

        return card;
    }

    function categoryOptions() {
        const out = [];
        for (const c of ["Academic Talk", "Workshop", "Competition",
                "Sports", "Club Activity", "Career", "Volunteering",
                "Community / Social"]) {
            out.push([c, c]);
        }
        return out;
    }

    function buildSelect(labelText, id, pairs, value, onChange) {
        const field = UI.el("label", "cp-field");
        field.appendChild(UI.el("span", "cp-label cp-label-sm", labelText));
        const sel = UI.el("select", "cp-select");
        sel.setAttribute("id", id);
        sel.setAttribute("aria-label", labelText);
        for (const pair of pairs) {
            const opt = UI.el("option", null, pair[1]);
            opt.value = pair[0];
            sel.appendChild(opt);
        }
        sel.value = value;
        sel.addEventListener("change", () => onChange(sel.value));
        field.appendChild(sel);
        return field;
    }

    // ---- data loading ----

    let reloadTimer = null;

    function scheduleReload() {
        if (reloadTimer) {
            window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(reload, 250);
    }

    function reload() {
        const listBox = document.getElementById("event-list");
        if (listBox) {
            loadEvents(listBox);
        }
    }

    async function loadEvents(listBox) {
        listBox.replaceChildren();
        listBox.appendChild(UI.loading("Loading events\u2026"));
        let events = [];
        try {
            events = await CampusPulseApi.events({
                q: filters.q || undefined,
                category: filters.category || undefined,
                when: filters.when || undefined,
                fee: filters.fee || undefined
            });
        } catch (err) {
            listBox.replaceChildren();
            listBox.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        listBox.replaceChildren();
        if (!events.length) {
            listBox.appendChild(UI.emptyState("No events found",
                "Try a different search or filter."));
            return;
        }
        for (const event of events) {
            listBox.appendChild(eventCard(event));
        }
    }

    function eventCard(event) {
        const card = UI.el("article", "event-card-cp"
            + (event.highlight ? " event-card-cp-highlight" : ""));

        const top = UI.el("div", "event-card-top");
        const pills = UI.el("div", "event-card-pills");
        pills.appendChild(UI.el("span", "cp-pill cp-pill-category",
            event.category));
        pills.appendChild(feePill(event));
        top.appendChild(pills);
        top.appendChild(UI.el("h3", "event-card-title", event.title));

        const meta = UI.el("div", "event-card-meta");
        meta.appendChild(metaRow("calendar_today",
            UI.formatDate(event.date) + " \u00B7 " + event.time));
        meta.appendChild(metaRow("location_on",
            event.club + " \u00B7 " + event.venue));
        meta.appendChild(metaRow("schedule",
            "Register by " + UI.formatDate(event.deadline)));
        top.appendChild(meta);
        card.appendChild(top);

        const footer = UI.el("footer", "event-card-footer");
        footer.appendChild(UI.el("span", "event-card-club", event.club));
        const details = UI.el("button", "cp-btn cp-btn-primary", "Details");
        details.addEventListener("click", () => {
            CampusPulseRouter.go("/event/" + event.id);
        });
        footer.appendChild(details);
        card.appendChild(footer);
        return card;
    }

    function feePill(event) {
        if (event.type === "PAID") {
            return UI.el("span", "cp-pill cp-pill-paid cp-num",
                "RM " + event.feeDisplay.replace("RM", "").trim());
        }
        if (event.type === "COMPETITION") {
            return UI.el("span", "cp-pill cp-pill-paid cp-num",
                "Prize " + (event.prize || ""));
        }
        return UI.el("span", "cp-pill cp-pill-free", "Free");
    }

    function metaRow(iconName, text) {
        const row = UI.el("p", "event-card-meta-row");
        row.appendChild(UI.icon(iconName));
        row.appendChild(UI.el("span", "cp-num", text));
        return row;
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server. "
                + "Please check that the server is running.";
        }
        return (err && err.message) || "Could not load events.";
    }

    return { render };
})();

window.EventsPage = EventsPage;
