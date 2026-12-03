/**
 * CampusPulse Registrations page (Phase 6C).
 *
 * Registration list for one of the club's own events: student id and
 * name, registration date, reminder, and (for the owning admin) team
 * or payment details. Event-level totals and seats. Ownership and
 * sensitive-data rules are enforced in Java.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const RegistrationsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Registrations"));

        // event picker: the club's own events (from Java)
        const picker = UI.el("div", "field");
        picker.appendChild(UI.el("label", null, "Event"));
        const sel = UI.el("select", "select");
        sel.setAttribute("id", "reg-event-picker");
        sel.setAttribute("aria-label", "Choose one of your events");
        sel.appendChild(UI.el("option", null, "Loading your events\u2026"));
        picker.appendChild(sel);
        card.appendChild(picker);

        const box = UI.el("div");
        box.setAttribute("id", "reg-list-box");
        box.appendChild(UI.el("p", "text-muted",
            "Choose one of your events to see its registrations."));
        card.appendChild(box);

        container.appendChild(card);
        setupPicker(sel, query.eventId, box);
        return null;
    }

    async function setupPicker(sel, preselect, box) {
        let events;
        try {
            events = await CampusPulseApi.clubEvents({});
        } catch (err) {
            sel.innerHTML = "";
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        sel.innerHTML = "";
        if (!events || events.length === 0) {
            const opt = UI.el("option", null,
                "Your club has no events yet");
            opt.value = "";
            sel.appendChild(opt);
            box.innerHTML = "";
            box.appendChild(UI.emptyState(
                "No events",
                "Create an event first \u2014 then its registrations "
                + "appear here."));
            return;
        }
        for (const event of events) {
            const opt = UI.el("option", null,
                event.title + " (" + event.registrations + " reg)");
            opt.value = event.id;
            sel.appendChild(opt);
        }
        sel.addEventListener("change", () => {
            if (sel.value) {
                loadRegistrations(sel.value, box);
            }
        });
        if (preselect && events.some(e => e.id === preselect)) {
            sel.value = preselect;
            loadRegistrations(preselect, box);
        }
    }

    async function loadRegistrations(eventId, box) {
        box.innerHTML = "";
        box.appendChild(UI.loading("Loading registrations\u2026"));
        let data;
        try {
            data = await CampusPulseApi.clubRegistrations(eventId);
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";

        // event summary
        const ev = data.event;
        const summary = UI.el("div", "reg-summary");
        summary.appendChild(UI.el("strong", null, ev.title));
        const meta = UI.el("span", "text-muted",
            " " + data.total + "/" + data.capacity
            + " registered \u00B7 " + data.seatsLeft + " seats left \u00B7 "
            + "status " + ev.status);
        summary.appendChild(meta);
        box.appendChild(summary);

        const regs = data.registrations || [];
        if (regs.length === 0) {
            box.appendChild(UI.emptyState(
                "No registrations yet",
                "Students will appear here once they register."));
            return;
        }

        // table (semantic, sortable later if ever needed)
        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const head = UI.el("thead");
        const headRow = UI.el("tr");
        const columns = ["Student", "Registered on", "Reminder"];
        if (regs[0].teamName !== undefined) {
            columns.push("Team");
        }
        if (regs[0].paymentRef !== undefined) {
            columns.push("Payment ref");
        }
        for (const column of columns) {
            headRow.appendChild(UI.el("th", null, column));
        }
        head.appendChild(headRow);
        table.appendChild(head);

        const body = UI.el("tbody");
        for (const reg of regs) {
            const row = UI.el("tr");
            const studentCell = UI.el("td");
            studentCell.appendChild(UI.el("strong", null, reg.studentId));
            studentCell.appendChild(UI.el("span", "text-muted",
                " " + reg.studentName));
            row.appendChild(studentCell);
            row.appendChild(UI.el("td", null,
                UI.formatDate(reg.registeredOn)));
            row.appendChild(UI.el("td", null, reg.reminder));
            if (reg.teamName !== undefined) {
                row.appendChild(UI.el("td", null,
                    reg.teamName + " (" + reg.teamSize + ")"));
            }
            if (reg.paymentRef !== undefined) {
                row.appendChild(UI.el("td", null, reg.paymentRef));
            }
            body.appendChild(row);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        box.appendChild(wrap);
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "This page is only available to club admins.";
        }
        if (CampusPulseApi.errorCode(err) === "NOT_FOUND") {
            return "This event does not exist or belongs to another club.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.RegistrationsPage = RegistrationsPage;
