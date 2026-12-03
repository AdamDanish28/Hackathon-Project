/**
 * CampusPulse My Calendar page (Phase 8 redesign).
 *
 * Layout from design-references/Regular User/
 * campuspulse_student_my_calendar: monthly calendar with large day
 * cells and event chips, month toolbar (chevrons + Today + legend),
 * a right-hand selected-day agenda, and an upcoming-events jump
 * list. Data comes from GET /api/calendar (real Java backend).
 *
 * Reminder editing, cancellation and .ics export (Phase 6B) are
 * preserved. SECURITY: textContent only, never innerHTML with data.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter, fetch, URL */

const CalendarPage = (() => {
    "use strict";

    const UI = CampusPulseUI;
    const MONTHS = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];

    let calendarData = null;
    let viewYear = 0;
    let viewMonth = 0;
    let selectedDate = null;

    function render(query, container) {
        const today = new Date();
        viewYear = today.getFullYear();
        viewMonth = today.getMonth();
        selectedDate = isoOf(viewYear, viewMonth, today.getDate());

        const layout = UI.el("div", "calendar-grid-cp");

        // left: monthly calendar
        const calCard = UI.el("section", "cp-card");
        calCard.setAttribute("aria-label", "Monthly calendar");
        const grid = UI.el("div", "cal-body-cp");
        grid.setAttribute("id", "calendar-grid");
        const toolbar = UI.el("div");
        toolbar.setAttribute("id", "calendar-toolbar");
        const weekdays = UI.el("div", "cal-weekdays");
        for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
            weekdays.appendChild(UI.el("span", null, day));
        }
        calCard.appendChild(toolbar);
        calCard.appendChild(weekdays);
        calCard.appendChild(grid);
        layout.appendChild(calCard);

        // right: agenda + upcoming
        const aside = UI.el("aside");
        aside.style.display = "flex";
        aside.style.flexDirection = "column";
        aside.style.gap = "24px";

        const agendaCard = UI.el("section", "cp-card");
        agendaCard.setAttribute("aria-label", "Day agenda");
        const agendaHeader = UI.el("div", "agenda-header");
        const titles = UI.el("div");
        titles.style.flex = "1";
        titles.style.minWidth = "0";
        titles.appendChild(UI.el("span", "cp-label-sm", "Selected Day"));
        const agendaTitle = UI.el("h2", "cal-month-title", "");
        agendaTitle.setAttribute("id", "agenda-date");
        titles.appendChild(agendaTitle);
        agendaHeader.appendChild(titles);
        const agendaBadge = UI.el("span", "cp-pill cp-pill-soft", "");
        agendaBadge.setAttribute("id", "agenda-badge");
        agendaHeader.appendChild(agendaBadge);
        agendaCard.appendChild(agendaHeader);

        const agendaBody = UI.el("div");
        agendaBody.setAttribute("id", "agenda-body");
        agendaBody.style.display = "flex";
        agendaBody.style.flexDirection = "column";
        agendaBody.style.gap = "12px";
        agendaBody.appendChild(UI.loading("Loading calendar\u2026"));
        agendaCard.appendChild(agendaBody);
        aside.appendChild(agendaCard);

        const upCard = UI.el("section", "cp-card");
        const upHeader = UI.el("div", "agenda-header");
        const upTitles = UI.el("div");
        upTitles.appendChild(UI.el("h2", "cal-month-title",
            "Upcoming in " + MONTHS[viewMonth].slice(0, 3)));
        upTitles.setAttribute("id", "upcoming-title");
        const upCount = UI.el("span", "cp-label-sm");
        upCount.setAttribute("id", "upcoming-count");
        upCount.classList.add("cp-num");
        upHeader.appendChild(upTitles);
        upHeader.appendChild(upCount);
        upCard.appendChild(upHeader);
        const upBox = UI.el("div", "jump-list");
        upBox.setAttribute("id", "upcoming-list");
        upBox.appendChild(UI.loading("Loading\u2026"));
        upCard.appendChild(upBox);

        const exportBtn = UI.el("button", "cp-btn cp-btn-outline");
        exportBtn.appendChild(UI.icon("download"));
        exportBtn.appendChild(UI.el("span", null, "Export .ics"));
        exportBtn.addEventListener("click", downloadIcs);
        upCard.appendChild(exportBtn);
        aside.appendChild(upCard);

        layout.appendChild(aside);
        container.appendChild(layout);
        loadData();
        return null;
    }

    async function loadData() {
        let data;
        try {
            data = await CampusPulseApi.calendar();
        } catch (err) {
            const body = document.getElementById("agenda-body");
            if (body) {
                body.replaceChildren();
                body.appendChild(UI.alert("error", friendly(err)));
            }
            return;
        }
        calendarData = data;
        drawToolbar();
        drawGrid();
        drawDay();
        drawUpcoming();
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

    function drawToolbar() {
        const toolbar = document.getElementById("calendar-toolbar");
        if (!toolbar) {
            return;
        }
        toolbar.replaceChildren();
        toolbar.className = "cal-toolbar";

        const left = UI.el("div", "cal-toolbar-left");
        const navPair = UI.el("div");
        navPair.style.display = "flex";
        navPair.style.alignItems = "center";
        navPair.style.gap = "6px";

        const prev = UI.el("button", "cal-nav-btn material-symbols-outlined",
            "chevron_left");
        prev.setAttribute("aria-label", "Previous month");
        prev.addEventListener("click", () => shiftMonth(-1));
        navPair.appendChild(prev);

        const next = UI.el("button", "cal-nav-btn material-symbols-outlined",
            "chevron_right");
        next.setAttribute("aria-label", "Next month");
        next.addEventListener("click", () => shiftMonth(1));
        navPair.appendChild(next);
        left.appendChild(navPair);

        const title = UI.el("h2", "cal-month-title",
            MONTHS[viewMonth] + " " + viewYear);
        left.appendChild(title);

        const todayBtn = UI.el("button", "cal-today-btn", "Today");
        todayBtn.addEventListener("click", () => {
            const now = new Date();
            viewYear = now.getFullYear();
            viewMonth = now.getMonth();
            selectedDate = isoOf(viewYear, viewMonth, now.getDate());
            drawToolbar();
            drawGrid();
            drawDay();
        });
        left.appendChild(todayBtn);
        toolbar.appendChild(left);

        const legend = UI.el("div", "cal-legend");
        const item1 = UI.el("span", "cal-legend-item");
        item1.appendChild(UI.el("span", "cal-legend-dot cal-legend-dot-navy"));
        item1.appendChild(UI.el("span", null, "Registered"));
        legend.appendChild(item1);
        const item2 = UI.el("span", "cal-legend-item");
        item2.appendChild(UI.el("span", "cal-legend-dot cal-legend-dot-gold"));
        item2.appendChild(UI.el("span", null, "Workshop"));
        legend.appendChild(item2);
        toolbar.appendChild(legend);
    }

    function drawGrid() {
        const grid = document.getElementById("calendar-grid");
        if (!grid) {
            return;
        }
        grid.replaceChildren();
        const first = new Date(viewYear, viewMonth, 1);
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        for (let i = 0; i < first.getDay(); i++) {
            grid.appendChild(UI.el("div"));
            grid.lastChild.setAttribute("aria-hidden", "true");
        }
        const today = new Date();
        for (let day = 1; day <= daysInMonth; day++) {
            const iso = isoOf(viewYear, viewMonth, day);
            const dayEvents = eventsOn(iso);
            const cell = UI.el("button", "cal-day");
            cell.setAttribute("type", "button");
            cell.setAttribute("data-day", String(day));
            cell.setAttribute("aria-label",
                iso + (dayEvents.length ? ", " + dayEvents.length
                    + " event(s)" : ""));

            const isToday = today.getFullYear() === viewYear
                && today.getMonth() === viewMonth && today.getDate() === day;
            if (isToday) {
                cell.classList.add("today");
            }
            if (selectedDate === iso) {
                cell.classList.add("selected");
            }

            const numRow = UI.el("div");
            numRow.style.width = "100%";
            numRow.style.display = "flex";
            numRow.style.justifyContent = "space-between";
            numRow.appendChild(UI.el("span", "cal-day-number cp-num",
                String(day)));
            if (isToday) {
                numRow.appendChild(UI.el("span", "cp-label-sm",
                    "Today")).style.color = "var(--cp-navy)";
            }
            cell.appendChild(numRow);

            if (dayEvents.length > 0) {
                const chip = UI.el("span", "cal-day-chip",
                    chipText(dayEvents[0]));
                if (dayEvents[0].category === "Workshop") {
                    chip.classList.add("cal-day-chip-gold");
                }
                cell.appendChild(chip);
            }

            cell.addEventListener("click", () => {
                selectedDate = iso;
                drawGrid();
                drawDay();
            });
            grid.appendChild(cell);
        }
    }

    function chipText(reg) {
        const title = reg.title || "Event";
        return title.length > 10 ? title.substring(0, 10) : title;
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
        drawToolbar();
        drawGrid();
        drawDay();
        drawUpcoming();
    }

    function isoOf(year, month, day) {
        const mm = month + 1 < 10 ? "0" + (month + 1) : String(month + 1);
        const dd = day < 10 ? "0" + day : String(day);
        return year + "-" + mm + "-" + dd;
    }

    // ----- selected day agenda -----

    function drawDay() {
        const body = document.getElementById("agenda-body");
        const dateEl = document.getElementById("agenda-date");
        const badge = document.getElementById("agenda-badge");
        if (!body || !dateEl) {
            return;
        }
        body.replaceChildren();
        dateEl.textContent = UI.formatDate(selectedDate);

        const events = eventsOn(selectedDate);
        if (events.length === 0) {
            badge.textContent = "Free Day";
            badge.className = "cp-pill cp-pill-soft";
            const box = UI.el("div", "agenda-event-box");
            box.appendChild(UI.el("span", "cp-body-md",
                "No registered events on this day."));
            const browse = UI.el("button", "cp-btn cp-btn-outline");
            browse.appendChild(UI.el("span", null, "Browse Event Feed"));
            browse.appendChild(UI.icon("arrow_forward"));
            browse.addEventListener("click", () => {
                CampusPulseRouter.go("/events");
            });
            box.appendChild(browse);
            body.appendChild(box);
            return;
        }

        badge.textContent = events.length === 1 ? "1 Event"
            : events.length + " Events";
        badge.className = "cp-pill cp-pill-success";
        for (const reg of events) {
            body.appendChild(agendaEvent(reg));
        }
    }

    function agendaEvent(reg) {
        const box = UI.el("div", "agenda-event-box");
        const titleRow = UI.el("div", "agenda-event-title-row");
        titleRow.appendChild(UI.el("span", "agenda-event-title",
            reg.title || reg.eventId));
        titleRow.appendChild(UI.el("span", "cp-pill cp-pill-gold",
            reg.category || "Event"));
        box.appendChild(titleRow);

        const meta = UI.el("div", "agenda-meta");
        meta.appendChild(metaRow("schedule",
            (reg.eventTime || "") + eventEndText(reg)));
        meta.appendChild(metaRow("location_on", reg.venue || "-"));
        meta.appendChild(metaRow("groups",
            reg.club ? "Hosted by " + reg.club : "Hosted by UM"));
        box.appendChild(meta);

        const actions = UI.el("div", "agenda-actions");
        const view = UI.el("button", "cp-btn cp-btn-gold");
        view.appendChild(UI.el("span", null, "View Event Details"));
        view.appendChild(UI.icon("arrow_forward"));
        view.addEventListener("click", () => {
            CampusPulseRouter.go("/event/" + reg.eventId);
        });
        actions.appendChild(view);
        box.appendChild(actions);

        const manage = UI.el("div", "agenda-actions");
        manage.appendChild(UI.button("Reminder", "secondary", () => {
            reminderFlow(reg);
        }, "cp-btn cp-btn-outline btn-sm"));
        manage.appendChild(UI.button("Cancel registration", "danger", () => {
            cancelFromCalendar(reg);
        }, "cp-btn cp-btn-outline btn-sm"));
        box.appendChild(manage);
        return box;
    }

    function eventEndText(reg) {
        return reg.endTime ? " \u2013 " + reg.endTime : "";
    }

    function metaRow(iconName, text) {
        const row = UI.el("div", "agenda-meta-row");
        row.appendChild(UI.icon(iconName));
        row.appendChild(UI.el("span", null, text));
        return row;
    }

    // ----- upcoming jump list -----

    function drawUpcoming() {
        const box = document.getElementById("upcoming-list");
        const count = document.getElementById("upcoming-count");
        if (!box) {
            return;
        }
        box.replaceChildren();
        const upcoming = (calendarData && calendarData.upcoming) || [];
        if (count) {
            count.textContent = upcoming.length
                + (upcoming.length === 1 ? " event" : " events");
        }
        if (upcoming.length === 0) {
            box.appendChild(UI.emptyState("No upcoming events",
                "Register for events from the Event Feed to see them here."));
            return;
        }
        for (const reg of upcoming) {
            box.appendChild(jumpRow(reg));
        }
        if (calendarData.remindersDue > 0) {
            const note = UI.alert("warning",
                "You have " + calendarData.remindersDue
                + " reminder(s) due today.");
            box.appendChild(note);
        }
    }

    function jumpRow(reg) {
        const btn = UI.el("button", "jump-event-btn");
        const d = reg.eventDate ? new Date(reg.eventDate + "T00:00:00")
            : new Date();
        const block = UI.el("div", "jump-date-block"
            + (reg.category === "Workshop" ? "" : " jump-navy"));
        block.appendChild(UI.el("span", "jump-date-day cp-num",
            String(d.getDate())));
        block.appendChild(UI.el("span", "jump-date-mon",
            MONTHS[d.getMonth()].slice(0, 3).toUpperCase()));
        btn.appendChild(block);

        const titles = UI.el("div", "jump-titles");
        titles.appendChild(UI.el("span", "jump-title",
            reg.title || reg.eventId));
        titles.appendChild(UI.el("span", "jump-sub",
            (reg.eventTime || "") + " \u00B7 " + (reg.venue || "-")));
        btn.appendChild(titles);

        btn.addEventListener("click", () => {
            selectedDate = reg.eventDate;
            drawGrid();
            drawDay();
        });
        return btn;
    }

    // ----- reminder editor (Phase 6B, preserved) -----

    function reminderFlow(reg) {
        const field = UI.el("div", "cp-field");
        field.appendChild(UI.el("label", "cp-label cp-label-md", "Reminder"));
        const sel = UI.el("select", "cp-select");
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
        field.appendChild(UI.el("span", "cp-label-sm",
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
                errorBox.replaceChildren();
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

    // ----- .ics export (Phase 6B, preserved) -----

    function downloadIcs() {
        fetch("/api/calendar/export.ics", {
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
