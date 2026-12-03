/**
 * CampusPulse My Calendar page (Phase 6B).
 *
 * Month grid of the student's registered events, day selection with
 * that day's events, upcoming list with countdowns, reminder editor
 * and the .ics export. All data comes from GET /api/calendar
 * (registrations joined with events in Java).
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const CalendarPage = (() => {
    "use strict";

    const UI = CampusPulseUI;
    const MONTHS = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];

    let viewYear = new Date().getFullYear();
    let viewMonth = new Date().getMonth();
    let selectedDate = null;
    let calendarData = null;

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "My Calendar"));
        const grid = UI.el("div", "calendar-grid");
        grid.setAttribute("id", "calendar-grid");
        grid.appendChild(UI.loading("Loading calendar\u2026"));
        card.appendChild(grid);
        container.appendChild(card);

        const dayCard = UI.el("div", "card mb-4");
        dayCard.setAttribute("id", "day-card");
        container.appendChild(dayCard);

        const upCard = UI.el("div", "card");
        upCard.appendChild(UI.el("h2", "card-title", "Upcoming events"));
        const upBox = UI.el("div");
        upBox.setAttribute("id", "upcoming-list");
        upBox.appendChild(UI.loading("Loading\u2026"));
        upCard.appendChild(upBox);
        const exportRow = UI.el("div", "mt-4");
        exportRow.appendChild(UI.button("Export calendar (.ics)", "secondary",
            downloadIcs));
        exportRow.appendChild(UI.el("span", "text-muted",
            "  \u2014 for Google Calendar, Outlook, phone calendars"));
        upCard.appendChild(exportRow);
        container.appendChild(upCard);

        loadData();
        return null;
    }

    async function loadData() {
        try {
            calendarData = await CampusPulseApi.calendar();
        } catch (err) {
            const grid = document.getElementById("calendar-grid");
            if (grid) {
                grid.innerHTML = "";
                grid.appendChild(UI.alert("error", friendly(err)));
            }
            const up = document.getElementById("upcoming-list");
            if (up) {
                up.innerHTML = "";
            }
            return;
        }
        drawGrid();
        drawUpcoming();
        drawDay();
    }

    // ----- month grid -----

    function eventsOn(dateIso) {
        const regs = (calendarData && calendarData.registrations) || [];
        const out = [];
        for (const reg of regs) {
            if (reg.eventDate === dateIso) {
                out.push(reg);
            }
        }
        return out;
    }

    function drawGrid() {
        const grid = document.getElementById("calendar-grid");
        if (!grid) {
            return;
        }
        grid.innerHTML = "";

        // month navigation
        const nav = UI.el("div", "calendar-nav");
        nav.appendChild(UI.button("\u2039", "secondary", () => {
            shiftMonth(-1);
        }, "btn-sm"));
        const title = UI.el("strong", null,
            MONTHS[viewMonth] + " " + viewYear);
        title.setAttribute("id", "calendar-title");
        nav.appendChild(title);
        nav.appendChild(UI.button("\u203A", "secondary", () => {
            shiftMonth(1);
        }, "btn-sm"));
        nav.appendChild(UI.button("Today", "link", () => {
            viewYear = new Date().getFullYear();
            viewMonth = new Date().getMonth();
            selectedDate = null;
            drawGrid();
            drawDay();
        }, "btn-sm"));
        grid.appendChild(nav);

        // weekday header
        const head = UI.el("div", "calendar-head");
        for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
            head.appendChild(UI.el("div", "calendar-dow", day));
        }
        grid.appendChild(head);

        // day cells (leading blanks for the first weekday)
        const first = new Date(viewYear, viewMonth, 1);
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const cells = UI.el("div", "calendar-body");
        for (let i = 0; i < first.getDay(); i++) {
            cells.appendChild(UI.el("div", "calendar-cell calendar-blank"));
        }
        const today = new Date();
        for (let day = 1; day <= daysInMonth; day++) {
            const iso = isoOf(viewYear, viewMonth, day);
            const hasEvents = eventsOn(iso).length > 0;
            const cell = UI.el("div",
                "calendar-cell" + (hasEvents ? " has-events" : ""));
            if (today.getFullYear() === viewYear
                    && today.getMonth() === viewMonth
                    && today.getDate() === day) {
                cell.classList.add("today");
            }
            if (selectedDate === iso) {
                cell.classList.add("selected");
            }
            const num = UI.el("span", "calendar-day", String(day));
            cell.appendChild(num);
            if (hasEvents) {
                cell.appendChild(UI.el("span", "calendar-dot", "\u2022"));
                cell.setAttribute("title",
                    eventsOn(iso).length + " event(s)");
            }
            cell.setAttribute("role", "button");
            cell.setAttribute("tabindex", "0");
            cell.setAttribute("aria-label",
                iso + (hasEvents ? ", " + eventsOn(iso).length
                    + " event(s)" : ""));
            const pick = () => {
                selectedDate = iso;
                drawGrid();
                drawDay();
            };
            cell.addEventListener("click", pick);
            cell.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick();
                }
            });
            cells.appendChild(cell);
        }
        grid.appendChild(cells);
    }

    function shiftMonth(delta) {
        viewMonth += delta;
        if (viewMonth < 0) {
            viewMonth = 11;
            viewYear--;
        } else if (viewMonth > 11) {
            viewMonth = 0;
            viewYear++;
        }
        drawGrid();
        drawDay();
    }

    function isoOf(year, month, day) {
        const mm = month + 1 < 10 ? "0" + (month + 1) : String(month + 1);
        const dd = day < 10 ? "0" + day : String(day);
        return year + "-" + mm + "-" + dd;
    }

    // ----- selected day -----

    function drawDay() {
        const card = document.getElementById("day-card");
        if (!card) {
            return;
        }
        card.innerHTML = "";
        if (!selectedDate) {
            card.appendChild(UI.el("p", "text-muted",
                "Select a day in the calendar to see its events."));
            return;
        }
        card.appendChild(UI.el("h3", "card-title",
            UI.formatDate(selectedDate)));
        const events = eventsOn(selectedDate);
        if (events.length === 0) {
            card.appendChild(UI.el("p", "text-muted",
                "No events on this day."));
            return;
        }
        const list = UI.el("div", "day-events");
        for (const reg of events) {
            list.appendChild(regRow(reg, false));
        }
        card.appendChild(list);
    }

    /** One registration row with reminder edit + cancel + details. */
    function regRow(reg, withCountdown) {
        const row = UI.el("div", "reg-row");

        const main = UI.el("div", "reg-main");
        main.appendChild(UI.el("strong", null, reg.title || reg.eventId));
        const meta = UI.el("div", "event-meta");
        meta.appendChild(UI.el("span", null,
            "\uD83D\uDD52 " + (reg.eventTime || "")));
        if (reg.venue) {
            meta.appendChild(UI.el("span", null, "\uD83D\uDCCD " + reg.venue));
        }
        if (reg.feeDisplay) {
            meta.appendChild(UI.el("span", null, reg.feeDisplay));
        }
        if (withCountdown && reg.isUpcoming) {
            meta.appendChild(UI.badge(UI.countdownText(reg.eventDate), "primary"));
        }
        if (reg.reminder && reg.reminder !== "NONE") {
            meta.appendChild(UI.badge("reminder " + reg.reminder, "warning"));
        }
        main.appendChild(meta);
        row.appendChild(main);

        const actions = UI.el("div", "reg-actions");
        actions.appendChild(UI.button("Details", "secondary", () => {
            CampusPulseRouter.go("/event/" + reg.eventId);
        }, "btn-sm"));
        actions.appendChild(UI.button("Reminder", "secondary", () => {
            reminderFlow(reg);
        }, "btn-sm"));
        actions.appendChild(UI.button("Cancel", "danger", () => {
            cancelFromCalendar(reg);
        }, "btn-sm"));
        row.appendChild(actions);
        return row;
    }

    // ----- upcoming -----

    function drawUpcoming() {
        const box = document.getElementById("upcoming-list");
        if (!box) {
            return;
        }
        box.innerHTML = "";
        const upcoming = (calendarData && calendarData.upcoming) || [];
        if (upcoming.length === 0) {
            box.appendChild(UI.emptyState(
                "No upcoming events",
                "Register for events from the Event Feed to see them here."));
            return;
        }
        const list = UI.el("div", "day-events");
        for (const reg of upcoming) {
            list.appendChild(regRow(reg, true));
        }
        box.appendChild(list);
        if (calendarData.remindersDue > 0) {
            box.appendChild(UI.alert("warning",
                "You have " + calendarData.remindersDue
                + " reminder(s) due today."));
        }
    }

    // ----- reminder editor -----

    function reminderFlow(reg) {
        const field = UI.el("div", "field");
        field.appendChild(UI.el("label", null, "Reminder"));
        const sel = UI.el("select", "select");
        const pairs = [["NONE", "No reminder"], ["1H", "1 hour before"],
            ["1D", "1 day before"], ["3D", "3 days before"]];
        for (const pair of pairs) {
            const opt = UI.el("option", null, pair[1]);
            opt.value = pair[0];
            if (reg.reminder === pair[0]) {
                opt.selected = true;
            }
            sel.appendChild(opt);
        }
        field.appendChild(sel);
        field.appendChild(UI.el("span", "field-hint",
            "Java validates the choice (a reminder must be set before "
            + "it would fire)."));

        const errorBox = UI.el("div");
        errorBox.style.display = "none";
        let ctl;
        const save = UI.button("Save", "primary", async () => {
            save.disabled = true;
            try {
                await CampusPulseApi.setReminder(reg.eventId, sel.value);
                ctl.close();
                UI.toast("Reminder updated.", "success");
                loadData();
            } catch (err) {
                save.disabled = false;
                errorBox.innerHTML = "";
                errorBox.appendChild(UI.alert("error", friendly(err)));
                errorBox.style.display = "block";
            }
        });
        const cancel = UI.button("Cancel", "secondary", () => ctl.close());
        ctl = UI.modal("Reminder for " + (reg.title || reg.eventId),
            [field, errorBox], [cancel, save]);
    }

    async function cancelFromCalendar(reg) {
        const confirmed = await UI.confirmDialog(
            "Cancel registration",
            "Cancel your registration for \u201C" + (reg.title || reg.eventId)
            + "\u201D? Your seat will be freed.",
            "Cancel registration");
        if (!confirmed) {
            return;
        }
        try {
            await CampusPulseApi.cancelRegistration(reg.eventId);
            UI.toast("Registration cancelled.", "success");
            loadData();
        } catch (err) {
            UI.toast(friendly(err), "error");
        }
    }

    // ----- .ics export -----

    /** Triggers a file download of the iCalendar file via the API. */
    function downloadIcs() {
        const url = "/api/calendar/export.ics";
        fetch(url, {
            method: "GET",
            headers: { "X-Requested-With": "XMLHttpRequest" },
            credentials: "same-origin"
        }).then(async (response) => {
            if (!response.ok) {
                let message = "Export failed.";
                try {
                    const body = await response.json();
                    if (body && body.message) {
                        message = body.message;
                    }
                } catch (e) {
                    // not JSON: generic message
                }
                throw new Error(message);
            }
            return response.blob();
        }).then((blob) => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = "campuspulse-calendar.ics";
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(link.href);
            UI.toast("Calendar exported.", "success");
        }).catch((err) => {
            UI.toast(err.message || "Export failed.", "error");
        });
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.CalendarPage = CalendarPage;
