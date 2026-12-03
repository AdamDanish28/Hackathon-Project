/**
 * CampusPulse Student Dashboard page (Phase 8 redesign).
 *
 * Layout from design-references/Regular User/
 * campuspulse_student_dashboard: KPI row (Events Joined / Upcoming /
 * Event Requests), Joined Activities by Category grid, Your
 * Submitted Event Requests, and the "Next Up for You" list. All
 * numbers come from the Java backend (GET /api/me/dashboard,
 * GET /api/me/requests).
 *
 * SECURITY: textContent only, never innerHTML with data.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const DashboardPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    // per-category icon + description (from the design)
    const CATEGORY_META = {
        "Workshop": ["laptop_mac", "Tech & hands-on", "navy"],
        "Competition": ["emoji_events", "Hackathons & contests", "gold"],
        "Career": ["work", "Clinics & fairs", "green"],
        "Academic Talk": ["school", "Seminars & forums", "white"],
        "Sports": ["sports_tennis", "Games & fitness", "white"],
        "Club Activity": ["groups", "Social & society", "white"],
        "Volunteering": ["volunteer_activism", "Community service", "white"],
        "Community / Social": ["volunteer_activism", "Community & social", "white"]
    };

    function render(query, container) {
        const wrap = UI.el("div");
        wrap.setAttribute("id", "dash-wrap");
        wrap.appendChild(UI.loading("Loading statistics\u2026"));
        container.appendChild(wrap);
        load(wrap);
        return null;
    }

    async function load(box) {
        let data;
        let requests = [];
        try {
            data = await CampusPulseApi.dashboard();
            try {
                requests = await CampusPulseApi.myRequests();
            } catch (reqErr) {
                requests = [];
            }
        } catch (err) {
            box.replaceChildren();
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.replaceChildren();

        // ---- Row 1: KPI cards ----
        const kpis = UI.el("section", "kpi-grid");
        kpis.setAttribute("aria-label", "Activity summary");
        kpis.appendChild(kpiCard("Events Joined",
            String(data.registeredCount),
            categoryCountText(data.myCategories), "event_available",
            "navy"));
        kpis.appendChild(kpiCard("Upcoming",
            String(data.upcomingCount), nextEventText(data.nextEvent),
            "schedule", "gold"));
        kpis.appendChild(kpiCard("Event Requests",
            String((data.requestCounts && data.requestCounts.total) || 0),
            requestCountText(data.requestCounts), "post_add", "navy"));
        box.appendChild(kpis);

        // ---- Row 2: left (categories + requests) / right (next up) ----
        const grid = UI.el("div", "dash-grid");
        const left = UI.el("div", "dash-left");

        // category grid
        left.appendChild(categoryCard(data.myCategories));
        // submitted requests
        left.appendChild(requestsCard(requests));
        grid.appendChild(left);

        // next up
        grid.appendChild(nextUpCard(data));
        box.appendChild(grid);
    }

    function kpiCard(label, value, sub, iconName, tileKind) {
        const card = UI.el("article", "kpi-card");
        const texts = UI.el("div", "kpi-texts");
        texts.appendChild(UI.el("span", "kpi-label", label));
        texts.appendChild(UI.el("span", "kpi-value cp-num", value));
        texts.appendChild(UI.el("span", "kpi-sub", sub));
        card.appendChild(texts);
        const tile = UI.el("div", "cp-tile cp-tile-" + tileKind);
        tile.appendChild(UI.icon(iconName));
        card.appendChild(tile);
        return card;
    }

    function categoryCountText(cats) {
        let distinct = 0;
        for (const c of Object.keys(cats || {})) {
            if (cats[c] > 0) {
                distinct++;
            }
        }
        return "Across " + distinct
            + (distinct === 1 ? " category" : " categories");
    }

    function nextEventText(nextEvent) {
        if (!nextEvent) {
            return "No upcoming events yet";
        }
        return "Next: " + UI.formatDate(nextEvent.date) + " \u00B7 "
            + nextEvent.time;
    }

    function requestCountText(counts) {
        if (!counts || counts.total === 0) {
            return "No requests submitted";
        }
        return counts.pending + " pending \u00B7 " + counts.approved
            + " approved";
    }

    // ---- category card ----

    function categoryCard(cats) {
        const card = UI.el("section", "cp-card");
        card.setAttribute("aria-label", "Joined activities by category");
        const header = UI.el("div", "cp-card-header");
        const titles = UI.el("div", "cp-card-header-titles");
        titles.appendChild(UI.el("h2", "cp-headline-md",
            "Joined Activities by Category"));
        titles.appendChild(UI.el("p", "cp-body-sm",
            "Events you have joined this semester across campus"));
        header.appendChild(titles);
        let joined = 0;
        for (const c of Object.keys(cats || {})) {
            joined += cats[c];
        }
        header.appendChild(UI.el("span", "cp-pill cp-pill-soft cp-num",
            joined + " Joined"));
        card.appendChild(header);

        const tiles = UI.el("div", "category-tiles");
        for (const c of Object.keys(CATEGORY_META)) {
            const count = (cats && cats[c]) || 0;
            tiles.appendChild(categoryTile(c, count));
        }
        card.appendChild(tiles);
        return card;
    }

    function categoryTile(name, count) {
        const meta = CATEGORY_META[name];
        const tile = UI.el("div",
            "category-tile" + (count > 0 ? "" : " empty"));
        const id = UI.el("div", "category-tile-id");
        const iconTile = UI.el("span",
            "category-tile-tile cp-tile-" + (count > 0 ? meta[2] : "white"));
        iconTile.appendChild(UI.icon(meta[0]));
        id.appendChild(iconTile);
        const texts = UI.el("div", "category-tile-texts");
        texts.appendChild(UI.el("span", "category-tile-name", name));
        texts.appendChild(UI.el("span", "category-tile-sub", meta[1]));
        id.appendChild(texts);
        tile.appendChild(id);
        tile.appendChild(UI.el("span", "category-tile-count cp-num",
            String(count)));
        return tile;
    }

    // ---- requests card ----

    function requestsCard(requests) {
        const card = UI.el("section", "cp-card");
        card.setAttribute("aria-label", "Your submitted event requests");
        const header = UI.el("div", "cp-card-header");
        const titles = UI.el("div", "cp-card-header-titles");
        titles.appendChild(UI.el("h2", "cp-headline-md",
            "Your Submitted Event Requests"));
        titles.appendChild(UI.el("p", "cp-body-sm",
            "Independent student proposals sent for campus review"));
        header.appendChild(titles);

        const newBtn = UI.el("a", "cp-btn cp-btn-gold");
        newBtn.href = "#/submit-request";
        newBtn.appendChild(UI.icon("add"));
        newBtn.appendChild(UI.el("span", null, "New Request"));
        header.appendChild(newBtn);
        card.appendChild(header);

        const list = UI.el("div");
        list.style.display = "flex";
        list.style.flexDirection = "column";
        list.style.gap = "12px";
        if (!requests.length) {
            list.appendChild(UI.emptyState("No requests yet",
                "Independent proposals you submit appear here with their "
                + "review status."));
        }
        for (const r of requests.slice(0, 4)) {
            list.appendChild(requestRow(r));
        }
        card.appendChild(list);
        return card;
    }

    function requestRow(r) {
        const row = UI.el("article");
        row.style.borderRadius = "10px";
        row.style.border = "1px solid var(--cp-outline-variant)";
        row.style.background = "var(--cp-card)";
        row.style.padding = "16px";
        row.style.display = "flex";
        row.style.flexWrap = "wrap";
        row.style.alignItems = "center";
        row.style.justifyContent = "space-between";
        row.style.gap = "12px";

        const id = UI.el("div");
        id.style.display = "flex";
        id.style.alignItems = "flex-start";
        id.style.gap = "12px";
        id.style.minWidth = "0";
        const tile = UI.el("div", "cp-tile cp-tile-gold");
        tile.appendChild(UI.icon("volunteer_activism"));
        id.appendChild(tile);
        const texts = UI.el("div");
        texts.style.display = "flex";
        texts.style.flexDirection = "column";
        texts.style.gap = "4px";
        texts.style.minWidth = "0";
        texts.appendChild(UI.el("h3", "cp-title-md", r.title));
        texts.appendChild(UI.el("p", "cp-body-sm",
            r.category + " \u00B7 " + UI.formatDate(r.date)
            + " \u00B7 " + r.time + " \u00B7 " + r.venue));
        id.appendChild(texts);
        row.appendChild(id);

        row.appendChild(statusPill(r.status));
        return row;
    }

    function statusPill(status) {
        if (status === "APPROVED") {
            return UI.el("span", "cp-pill cp-pill-success", "Approved");
        }
        if (status === "REJECTED") {
            return UI.el("span", "cp-pill cp-pill-paid", "Rejected");
        }
        return UI.el("span", "cp-pill cp-pill-paid", "Pending Review");
    }

    // ---- next up card ----

    function nextUpCard(data) {
        const card = UI.el("section", "cp-card");
        card.setAttribute("aria-label", "Your upcoming events");
        const header = UI.el("div", "cp-card-header");
        const titles = UI.el("div", "cp-card-header-titles");
        titles.appendChild(UI.el("h2", "cp-headline-md", "Next Up for You"));
        titles.appendChild(UI.el("p", "cp-body-sm",
            data.upcomingCount + " upcoming events on your schedule"));
        header.appendChild(titles);
        header.appendChild(UI.el("span", "cp-pill cp-pill-paid",
            monthLabel()));
        card.appendChild(header);

        const list = UI.el("div", "nextup-list");
        const upcoming = (data.upcomingEvents || []).slice(0, 4);
        if (!upcoming.length) {
            list.appendChild(UI.emptyState("Nothing scheduled",
                "Register for events from the Event Feed to fill your "
                + "calendar."));
        }
        upcoming.forEach((e, i) => list.appendChild(nextUpItem(e, i === 0)));
        card.appendChild(list);

        const actions = UI.el("div", "dash-footer-actions");
        const cal = UI.el("a", "cp-btn cp-btn-primary");
        cal.href = "#/calendar";
        cal.appendChild(UI.icon("calendar_month"));
        cal.appendChild(UI.el("span", null, "My Calendar"));
        actions.appendChild(cal);
        const feed = UI.el("a", "cp-btn cp-btn-gold");
        feed.href = "#/events";
        feed.appendChild(UI.icon("explore"));
        feed.appendChild(UI.el("span", null, "Browse Events"));
        actions.appendChild(feed);
        card.appendChild(actions);
        return card;
    }

    function monthLabel() {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const now = new Date();
        return months[now.getMonth()] + " " + now.getFullYear();
    }

    function nextUpItem(event, first) {
        const item = UI.el("article",
            "nextup-item" + (first ? "" : " plain"));
        const d = event.date ? new Date(event.date + "T00:00:00")
            : new Date();
        const block = UI.el("div",
            "nextup-date-block" + (first ? "" : " plain"));
        block.appendChild(UI.el("span", "nextup-date-mon",
            monthShort(d)));
        block.appendChild(UI.el("span", "nextup-date-day cp-num",
            String(d.getDate())));
        item.appendChild(block);

        const texts = UI.el("div", "nextup-texts");
        texts.appendChild(UI.el("span", "nextup-cat",
            event.category + " \u00B7 " + event.club));
        texts.appendChild(UI.el("h3", "nextup-title", event.title));
        texts.appendChild(UI.el("p", "nextup-meta",
            event.time + " \u00B7 " + event.venue));
        item.appendChild(texts);

        item.style.cursor = "pointer";
        item.addEventListener("click", () => {
            CampusPulseRouter.go("/event/" + event.id);
        });
        return item;
    }

    function monthShort(d) {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return months[d.getMonth()];
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        return err.message || "Could not load statistics.";
    }

    return { render };
})();

window.DashboardPage = DashboardPage;
