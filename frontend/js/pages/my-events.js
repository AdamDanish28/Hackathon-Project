/**
 * CampusPulse My Events page (Phase 6C).
 *
 * The club's own events with registration counts, seats and status;
 * filters by status / upcoming / past and keyword search. Actions:
 * view details (student view), edit, delete (confirm dialog), and
 * view registrations. Ownership is enforced in Java on every call.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const MyEventsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    let filters = { status: "", when: "", q: "" };

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "My Events"));

        const controls = UI.el("div", "feed-controls");
        const bar = UI.el("form", "search-bar");
        bar.setAttribute("role", "search");
        const input = UI.el("input", "search-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "my-events-search");
        input.setAttribute("placeholder", "Search your events\u2026");
        input.setAttribute("aria-label", "Search your club events");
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
        controls.appendChild(row);
        card.appendChild(controls);

        container.appendChild(card);

        const listBox = UI.el("div");
        listBox.setAttribute("id", "my-events-list");
        listBox.appendChild(UI.loading("Loading your events\u2026"));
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
            ["APPROVED", "Approved"], ["REJECTED", "Rejected"]];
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

    let reloadTimer = null;
    function scheduleReload() {
        if (reloadTimer) {
            window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(reload, 300);
    }

    function reload() {
        const list = document.getElementById("my-events-list");
        if (list) {
            list.innerHTML = "";
            list.appendChild(UI.loading("Loading your events\u2026"));
            load(list);
        }
    }

    async function load(listBox) {
        let events;
        try {
            events = await CampusPulseApi.clubEvents(filters);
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
                    ? "No events match \u201C" + filters.q + "\u201D."
                    : "Your club has no events for these filters yet. "
                    + "Create one with the Create Event page."));
            return;
        }
        for (const event of list) {
            listBox.appendChild(eventRow(event));
        }
    }

    /** One own-club event row (table-like card). */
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
        const dateItem = UI.el("span", null,
            "\uD83D\uDCC5 " + UI.formatDate(event.date));
        const timeItem = UI.el("span", null, "\uD83D\uDD52 " + event.time);
        const venueItem = UI.el("span", null,
            "\uD83D\uDCCD " + event.venue);
        const deadlineItem = UI.el("span", null,
            "Register by " + UI.formatDate(event.deadline));
        const seatsItem = UI.el("span", null,
            event.registrations + "/" + event.capacity
            + " registered (" + event.seatsLeft + " seats left)");
        meta.appendChild(dateItem);
        meta.appendChild(timeItem);
        meta.appendChild(venueItem);
        meta.appendChild(deadlineItem);
        meta.appendChild(seatsItem);
        card.appendChild(meta);

        const footer = UI.el("div", "event-footer");
        const actions = UI.el("div", "reg-actions");
        if (event.status === "APPROVED") {
            actions.appendChild(UI.button("View details", "secondary", () => {
                CampusPulseRouter.go("/event/" + event.id);
            }, "btn-sm"));
        }
        actions.appendChild(UI.button("Registrations", "secondary", () => {
            CampusPulseRouter.go("/registrations?eventId=" + event.id);
        }, "btn-sm"));
        actions.appendChild(UI.button("Edit", "primary", () => {
            CampusPulseRouter.go("/edit-event/" + event.id);
        }, "btn-sm"));
        actions.appendChild(UI.button("Delete", "danger", () => {
            deleteFlow(event);
        }, "btn-sm"));
        footer.appendChild(actions);
        card.appendChild(footer);
        return card;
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
        return UI.badge("Rejected", "error");
    }

    async function deleteFlow(event) {
        const confirmed = await UI.confirmDialog(
            "Delete event",
            "Delete \u201C" + event.title + "\u201D permanently? Its "
            + event.registrations + " registration(s) will also be removed. "
            + "This cannot be undone.",
            "Delete event");
        if (!confirmed) {
            return;
        }
        try {
            await CampusPulseApi.deleteEvent(event.id);
            UI.toast("Event deleted.", "success");
            reload();
        } catch (err) {
            UI.toast(friendly(err), "error");
        }
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "This page is only available to club admins.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.MyEventsPage = MyEventsPage;
