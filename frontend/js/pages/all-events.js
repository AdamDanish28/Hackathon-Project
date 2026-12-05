/**
 * CampusPulse All Events page (Phase 6D).
 *
 * The System Admin's platform-wide event list with filters
 * (status/when/category/club/keyword) and a read-only detail view.
 * Editing and deleting stay with the Club Admin screens per the
 * existing business rules; System Admins moderate approval only.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const AllEventsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    let filters = { status: "", when: "", category: "", club: "", q: "" };

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "All Events"));
        card.appendChild(UI.el("p", "text-muted",
            "Every event on the platform, across all clubs."));

        const controls = UI.el("div", "feed-controls");
        const bar = UI.el("form", "search-bar");
        bar.setAttribute("role", "search");
        const input = UI.el("input", "search-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "all-events-search");
        input.setAttribute("placeholder", "Search title/venue/club\u2026");
        input.setAttribute("aria-label", "Search all events");
        input.value = filters.q;
        input.addEventListener("input", () => {
            filters.q = input.value;
            scheduleReload();
        });
        bar.appendChild(input);
        controls.appendChild(bar);

        const row = UI.el("div", "filter-row");
        row.appendChild(statusFilter());
        row.appendChild(whenFilter());
        row.appendChild(categoryFilter());
        controls.appendChild(row);
        card.appendChild(controls);
        container.appendChild(card);

        const listBox = UI.el("div");
        listBox.setAttribute("id", "all-events-list");
        listBox.appendChild(UI.loading("Loading events\u2026"));
        container.appendChild(listBox);
        load(listBox);
        return null;
    }

    function statusFilter() {
        const wrap = UI.el("label", "filter-item");
        wrap.appendChild(UI.el("span", null, "Status"));
        const sel = UI.el("select", "select");
        sel.setAttribute("aria-label", "Filter by approval status");
        const pairs = [["", "All statuses"], ["PENDING", "Pending"],
            ["APPROVED", "Approved"], ["REJECTED", "Rejected"], ["CANCELLED", "Cancelled"]];
        for (const p of pairs) {
            const opt = UI.el("option", null, p[1]);
            opt.value = p[0];
            sel.appendChild(opt);
        }
        sel.value = filters.status;
        sel.addEventListener("change", () => {
            filters.status = sel.value;
            reload();
        });
        wrap.appendChild(sel);
        return wrap;
    }

    function whenFilter() {
        const wrap = UI.el("label", "filter-item");
        wrap.appendChild(UI.el("span", null, "When"));
        const sel = UI.el("select", "select");
        sel.setAttribute("aria-label", "Filter upcoming or past events");
        const pairs = [["", "Any time"], ["upcoming", "Upcoming"],
            ["past", "Past"]];
        for (const p of pairs) {
            const opt = UI.el("option", null, p[1]);
            opt.value = p[0];
            sel.appendChild(opt);
        }
        sel.value = filters.when;
        sel.addEventListener("change", () => {
            filters.when = sel.value;
            reload();
        });
        wrap.appendChild(sel);
        return wrap;
    }

    function categoryFilter() {
        const wrap = UI.el("label", "filter-item");
        wrap.appendChild(UI.el("span", null, "Category"));
        const sel = UI.el("select", "select");
        sel.setAttribute("aria-label", "Filter by category");
        const all = UI.el("option", null, "All categories");
        all.value = "";
        sel.appendChild(all);
        const categories = ["Academic Talk", "Workshop", "Competition",
            "Sports", "Club Activity", "Career", "Volunteering"];
        for (const c of categories) {
            const opt = UI.el("option", null, c);
            opt.value = c;
            sel.appendChild(opt);
        }
        sel.value = filters.category;
        sel.addEventListener("change", () => {
            filters.category = sel.value;
            reload();
        });
        wrap.appendChild(sel);
        return wrap;
    }

    let reloadTimer = null;
    function scheduleReload() {
        if (reloadTimer) {
            window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(reload, 300);
    }

    function reload() {
        const list = document.getElementById("all-events-list");
        if (list) {
            list.innerHTML = "";
            list.appendChild(UI.loading("Loading events\u2026"));
            load(list);
        }
    }

    async function load(listBox) {
        let events;
        try {
            events = await CampusPulseApi.adminEvents(filters);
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
                "No events match these filters."));
            return;
        }
        for (const event of list) {
            listBox.appendChild(eventRow(event));
        }
    }

    function eventRow(event) {
        const card = UI.el("article", "event-card my-event-row");

        const header = UI.el("div", "event-header");
        header.appendChild(UI.badge(event.category, "primary"));
        header.appendChild(UI.badge(typeLabel(event.type),
            event.type === "FREE" ? "success" : "warning"));
        header.appendChild(statusBadge(event.status));
        card.appendChild(header);

        card.appendChild(UI.el("h3", "event-title", event.title));

        const meta = UI.el("div", "event-meta");
        meta.appendChild(UI.el("span", null,
            event.id + " \u00B7 " + event.club));
        meta.appendChild(UI.el("span", null,
            "\uD83D\uDCC5 " + UI.formatDate(event.date)));
        meta.appendChild(UI.el("span", null, "\uD83D\uDD52 " + event.time));
        meta.appendChild(UI.el("span", null, "\uD83D\uDCCD " + event.venue));
        meta.appendChild(UI.el("span", null,
            event.registrations + "/" + event.capacity + " registered"));
        card.appendChild(meta);

        const footer = UI.el("div", "event-footer");
        const actions = UI.el("div", "reg-actions");
        actions.appendChild(UI.button("View details", "secondary", () => {
            showDetails(event);
        }, "btn-sm"));
        // approve/reject only for pending items (decided server-side too)
        if (event.status === "PENDING") {
            actions.appendChild(UI.button("Approve", "primary", () => {
                decide(event, "APPROVED");
            }, "btn-sm"));
        }
        if (event.status === "PENDING"
                || (event.status === "APPROVED" && !event.submitterId && event.club !== "INDEPENDENT")) {
            actions.appendChild(UI.button("Reject", "danger", () => {
                decide(event, "REJECTED");
            }, "btn-sm"));
        }
        footer.appendChild(actions);
        card.appendChild(footer);
        return card;
    }

    function showDetails(event) {
        const info = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const body = UI.el("tbody");
        const rows = [
            ["Event ID", event.id],
            ["Title", event.title],
            ["Club", event.club],
            ["Category", event.category],
            ["Type", typeLabel(event.type)],
            ["Date", UI.formatDate(event.date)],
            ["Time", event.time + " (about 2 hours)"],
            ["Venue", event.venue],
            ["Register by", UI.formatDate(event.deadline)],
            ["Capacity", String(event.capacity)],
            ["Registrations", String(event.registrations)],
            ["Status", event.status],
            ["Description", event.description || "-"]
        ];
        for (const row of rows) {
            const tr = UI.el("tr");
            const th = UI.el("th", null, row[0]);
            th.setAttribute("scope", "row");
            tr.appendChild(th);
            tr.appendChild(UI.el("td", null, row[1]));
            body.appendChild(tr);
        }
        table.appendChild(body);
        info.appendChild(table);
        let ctl;
        const close = UI.button("Close", "secondary", () => ctl.close());
        ctl = UI.modal(event.title, [info], [close]);
    }

    async function decide(event, status) {
        if (status === "REJECTED") {
            const confirmed = await UI.confirmDialog(
                "Reject event",
                "Reject \u201C" + event.title + "\u201D?", "Reject event");
            if (!confirmed) {
                return;
            }
        }
        try {
            await CampusPulseApi.setEventStatus(event.id, status);
            UI.toast(status === "APPROVED"
                ? "Event approved." : "Event rejected.", "success");
            reload();
        } catch (err) {
            UI.toast(friendly(err), "error");
        }
    }

    function typeLabel(type) {
        if (type === "PAID") {
            return "Paid";
        }
        if (type === "COMPETITION") {
            return "Competition";
        }
        return "Free";
    }

    function statusBadge(status) {
        if (status === "APPROVED") {
            return UI.badge("Approved", "success");
        }
        if (status === "PENDING") {
            return UI.badge("Pending review", "warning");
        }
        return UI.badge(status === "CANCELLED" ? "Cancelled" : "Rejected", "error");
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "This page is only available to system admins.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.AllEventsPage = AllEventsPage;
