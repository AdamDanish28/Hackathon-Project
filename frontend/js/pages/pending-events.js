/**
 * CampusPulse Pending Events page (Phase 6D).
 *
 * The System Admin's approval queue: every pending event with its
 * submitter, full details on demand, and Approve / Reject actions
 * wired to the existing Java logic (only PENDING events can be
 * decided; the permission check is server-side).
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const PendingEventsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "Pending Events"));
        card.appendChild(UI.el("p", "text-muted",
            "Events submitted by club admins, waiting for your review."));

        const bar = UI.el("form", "search-bar");
        bar.setAttribute("role", "search");
        const input = UI.el("input", "search-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "pending-search");
        input.setAttribute("placeholder", "Filter by title\u2026");
        input.setAttribute("aria-label", "Filter pending events");
        bar.appendChild(input);
        card.appendChild(bar);
        container.appendChild(card);

        const listBox = UI.el("div");
        listBox.setAttribute("id", "pending-list");
        listBox.appendChild(UI.loading("Loading pending events\u2026"));
        container.appendChild(listBox);

        let filterText = "";
        input.addEventListener("input", () => {
            filterText = input.value.trim().toLowerCase();
            draw(listBox);
        });

        load(listBox).then(() => draw(listBox, filterText));
        return null;
    }

    let pendingEvents = [];

    async function load(listBox) {
        try {
            pendingEvents = (await CampusPulseApi.adminPending()) || [];
        } catch (err) {
            pendingEvents = [];
            listBox.innerHTML = "";
            listBox.appendChild(UI.alert("error", friendly(err)));
            return;
        }
    }

    function draw(listBox, filterText) {
        if (pendingEvents.length === 0
                && !listBox.querySelector(".alert-error")) {
            listBox.innerHTML = "";
            listBox.appendChild(UI.emptyState(
                "No pending events",
                "New submissions from club admins will appear here."));
            return;
        }
        if (listBox.querySelector(".alert-error")) {
            return;
        }
        listBox.innerHTML = "";
        const text = (filterText || "").toLowerCase();
        let shown = 0;
        for (const event of pendingEvents) {
            if (text && !event.title.toLowerCase().contains
                    && event.title.toLowerCase().indexOf(text) < 0
                    && (event.submittedBy || "").toLowerCase()
                            .indexOf(text) < 0) {
                continue;
            }
            shown++;
            listBox.appendChild(eventRow(event, listBox));
        }
        if (shown === 0) {
            listBox.appendChild(UI.emptyState(
                "No matches", "No pending events match this filter."));
        }
    }

    /** One pending event card with details/approve/reject. */
    function eventRow(event, listBox) {
        const card = UI.el("article", "event-card my-event-row");

        const header = UI.el("div", "event-header");
        header.appendChild(UI.badge(event.category, "primary"));
        header.appendChild(UI.badge(typeLabel(event.type),
            event.type === "FREE" ? "success" : "warning"));
        header.appendChild(UI.badge("Pending review", "warning"));
        card.appendChild(header);

        card.appendChild(UI.el("h3", "event-title", event.title));

        const meta = UI.el("div", "event-meta");
        meta.appendChild(UI.el("span", null, event.id + " \u00B7 "
            + event.club));
        meta.appendChild(UI.el("span", null,
            "\uD83D\uDCC5 " + UI.formatDate(event.date)));
        meta.appendChild(UI.el("span", null, "\uD83D\uDD52 " + event.time));
        meta.appendChild(UI.el("span", null, "\uD83D\uDCCD " + event.venue));
        if (event.submittedBy) {
            meta.appendChild(UI.el("span", null,
                "\u2709 Submitted by " + event.submittedBy));
        }
        card.appendChild(meta);

        const footer = UI.el("div", "event-footer");
        const actions = UI.el("div", "reg-actions");
        actions.appendChild(UI.button("View details", "secondary", () => {
            showDetails(event);
        }, "btn-sm"));
        actions.appendChild(UI.button("Approve", "primary", () => {
            decide(event, "APPROVED", listBox);
        }, "btn-sm"));
        actions.appendChild(UI.button("Reject", "danger", () => {
            decide(event, "REJECTED", listBox);
        }, "btn-sm"));
        footer.appendChild(actions);
        card.appendChild(footer);
        return card;
    }

    /** Full event inspection before deciding (Task 4). */
    function showDetails(event) {
        const content = [];
        const info = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const body = UI.el("tbody");
        const rows = [
            ["Event ID", event.id],
            ["Title", event.title],
            ["Organising club", event.club],
            ["Submitted by", event.submittedBy || "-"],
            ["Category", event.category],
            ["Type", typeLabel(event.type)
                + (event.fee !== undefined
                    ? " (RM" + event.fee + ")" : "")],
            ["Date", UI.formatDate(event.date)],
            ["Time", event.time + " (about 2 hours)"],
            ["Venue", event.venue],
            ["Register by", UI.formatDate(event.deadline)],
            ["Capacity", String(event.capacity)],
            ["Description", event.description || "-"]
        ];
        if (event.requestOrganizer) rows.push(["Lead organizer", event.requestOrganizer]);
        if (event.requestEmail) rows.push(["UM contact email", event.requestEmail]);
        if (event.teamMin !== undefined) {
            rows.push(["Team size", event.teamMin + "\u2013" + event.teamMax]);
            rows.push(["Prize", event.prize]);
        }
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
        content.push(info);

        let ctl;
        const close = UI.button("Close", "secondary", () => ctl.close());
        const approve = UI.button("Approve", "primary", () => {
            ctl.close();
            decide(event, "APPROVED", document.getElementById("pending-list"));
        });
        const reject = UI.button("Reject", "danger", () => {
            ctl.close();
            decide(event, "REJECTED", document.getElementById("pending-list"));
        });
        ctl = UI.modal(event.title, content, [close, reject, approve]);
    }

    /** Approve or reject (with confirm for reject). server-side rule. */
    async function decide(event, status, listBox) {
        if (status === "REJECTED") {
            const confirmed = await UI.confirmDialog(
                "Reject event",
                "Reject \u201C" + event.title + "\u201D? The club admin can "
                + "edit and resubmit it. Students never see rejected events.",
                "Reject event");
            if (!confirmed) {
                return;
            }
        }
        try {
            await CampusPulseApi.setEventStatus(event.id, status);
            UI.toast(status === "APPROVED"
                ? "Event approved." : "Event rejected.", "success");
            await load(listBox);
            draw(listBox, "");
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

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "This action is only available to system admins.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.PendingEventsPage = PendingEventsPage;
