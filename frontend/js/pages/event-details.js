/**
 * CampusPulse Event Details page (Phase 6B).
 *
 * Full event information, register (free/paid/competition flows with
 * the type-specific fields the backend requires), cancel, and AI
 * translation. All rules are enforced by Java; this page only
 * collects input and displays the backend's answers and errors.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const EventDetailsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;
    let currentEvent = null;

    function render(query, container) {
        const box = UI.el("div", "page");
        box.appendChild(UI.loading("Loading event\u2026"));
        container.appendChild(box);
        load(query.id, box);
        return null;
    }

    async function load(eventId, box) {
        let data;
        try {
            data = await CampusPulseApi.eventDetails(eventId);
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            box.appendChild(UI.button("\u2190 Back to Event Feed", "secondary",
                () => CampusPulseRouter.go("/events")));
            return;
        }
        currentEvent = data;
        box.innerHTML = "";
        box.appendChild(buildCard(data));
    }

    function buildCard(event) {
        const card = UI.el("div", "cp-card");
        card.style.gap = "12px";

        const header = UI.el("div", "event-card-pills");
        header.appendChild(UI.el("span", "cp-pill cp-pill-category",
            event.category));
        header.appendChild(UI.el("span",
            "cp-pill " + (event.type === "FREE" ? "cp-pill-free"
                : "cp-pill-paid"), event.feeDisplay));
        header.appendChild(UI.statusBadge(event, event.myRegistration));
        card.appendChild(header);

        card.appendChild(UI.el("h2", "event-card-title", event.title));

        card.appendChild(infoTable(event));
        if (event.description) {
            card.appendChild(UI.el("h3", "section-title", "Description"));
            card.appendChild(UI.el("p", "event-description",
                event.description));
        }
        if (event.type === "COMPETITION") {
            card.appendChild(UI.el("h3", "section-title", "Competition details"));
            const comp = UI.el("p", null,
                "Teams of " + event.teamMin + "\u2013" + event.teamMax
                + " members. Prize: " + event.prize + ".");
            card.appendChild(comp);
        }

        // ---- translation (AI, server-side) ----
        card.appendChild(UI.el("h3", "section-title", "Translate this event"));
        card.appendChild(buildTranslateControls(event));

        // ---- actions ----
        const actions = UI.el("div", "event-actions mt-4");
        actions.appendChild(UI.button("\u2190 Back to Event Feed",
            "secondary", () => CampusPulseRouter.go("/events")));
        if (event.myRegistration) {
            actions.appendChild(UI.button("Cancel my registration", "danger",
                () => cancelFlow(event)));
        } else {
            actions.appendChild(UI.button("Register", "primary",
                () => registerFlow(event)));
        }
        card.appendChild(actions);
        return card;
    }

    /** Key/value info table (textContent only). */
    function infoTable(event) {
        const endTimeText = event.endTime
            ? " \u2013 " + event.endTime : " (events last about 2 hours)";
        const rows = [
            ["Organising club", event.club],
            ["Date", UI.formatDate(event.date)],
            ["Time", event.time + endTimeText],
            ["Venue", event.venue],
            ["Register by", UI.formatDate(event.deadline)
                + " (" + UI.countdownText(event.deadline) + ")"],
            ["Capacity", String(event.capacity)],
            ["Seats left", String(event.seatsLeft)],
            ["Status", event.status]
        ];
        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const body = UI.el("tbody");
        for (const row of rows) {
            const tr = UI.el("tr");
            const th = UI.el("th", null, row[0]);
            th.setAttribute("scope", "row");
            const td = UI.el("td", null, row[1]);
            tr.appendChild(th);
            tr.appendChild(td);
            body.appendChild(tr);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        return wrap;
    }

    function buildTranslateControls(event) {
        const row = UI.el("div", "translate-controls");
        const select = UI.el("select", "select");
        select.setAttribute("aria-label", "Translation language");
        for (const lang of ["English", "Malay", "Chinese"]) {
            const opt = UI.el("option", null, "Translate to " + lang);
            opt.value = lang;
            select.appendChild(opt);
        }
        row.appendChild(select);
        const output = UI.el("div", "translation-output mt-2");
        row.appendChild(UI.button("Translate", "secondary", async () => {
            output.innerHTML = "";
            output.appendChild(UI.loading("Translating\u2026"));
            try {
                const data = await CampusPulseApi.translate(event.id, select.value);
                output.innerHTML = "";
                if (data.fromFallback) {
                    output.appendChild(UI.badge("offline mode", "warning"));
                }
                const pre = UI.el("div", "translation-text");
                const lines = String(data.text || "").split("\n");
                for (let i = 0; i < lines.length; i++) {
                    if (i > 0) {
                        pre.appendChild(document.createElement("br"));
                    }
                    if (lines[i]) {
                        pre.appendChild(document.createTextNode(lines[i]));
                    }
                }
                output.appendChild(pre);
            } catch (err) {
                output.innerHTML = "";
                output.appendChild(UI.alert("error", friendly(err)));
            }
        }));
        const outputSlot = UI.el("div");
        outputSlot.appendChild(output);
        row.appendChild(outputSlot);
        return row;
    }

    // =================================================================
    // registration flow (all rules checked by Java)
    // =================================================================

    function registerFlow(event) {
        const fields = [];

        // reminder choice (all event types)
        const reminderField = UI.el("div", "field");
        reminderField.appendChild(UI.el("label", null, "Reminder"));
        const reminderSel = UI.el("select", "select");
        const pairs = [["NONE", "No reminder"], ["1H", "1 hour before"],
            ["1D", "1 day before"], ["3D", "3 days before"]];
        for (const pair of pairs) {
            const opt = UI.el("option", null, pair[1]);
            opt.value = pair[0];
            reminderSel.appendChild(opt);
        }
        reminderField.appendChild(reminderSel);
        reminderField.appendChild(UI.el("span", "field-hint",
            "Reminders are shown when you open CampusPulse."));
        fields.push(reminderField);

        // payment reference (paid events only)
        if (event.type === "PAID") {
            const payField = UI.el("div", "field");
            payField.appendChild(UI.el("label", null,
                "Payment reference (required)"));
            const payInput = UI.el("input", "input");
            payInput.setAttribute("type", "text");
            payInput.setAttribute("placeholder",
                "e.g. the receipt / transaction number");
            payField.appendChild(payInput);
            payField.appendChild(UI.el("span", "field-hint",
                "This event costs " + event.feeDisplay
                + ". Enter your payment reference."));
            fields.push(payField);
        }

        // team details (competitions only)
        if (event.type === "COMPETITION") {
            const teamField = UI.el("div", "field");
            teamField.appendChild(UI.el("label", null,
                "Team name (required)"));
            const teamInput = UI.el("input", "input");
            teamInput.setAttribute("type", "text");
            teamInput.setAttribute("placeholder", "e.g. Team Rocket");
            teamField.appendChild(teamInput);
            fields.push(teamField);

            const sizeField = UI.el("div", "field");
            sizeField.appendChild(UI.el("label", null,
                "Team size (" + event.teamMin + "\u2013" + event.teamMax
                + ", required)"));
            const sizeInput = UI.el("input", "input");
            sizeInput.setAttribute("type", "number");
            sizeInput.setAttribute("min", String(event.teamMin));
            sizeInput.setAttribute("max", String(event.teamMax));
            sizeField.appendChild(sizeInput);
            fields.push(sizeField);
        }

        const errorBox = UI.el("div");
        errorBox.style.display = "none";
        fields.push(errorBox);

        let ctl;
        const submit = UI.button("Register", "primary", async () => {
            submit.disabled = true;
            submit.textContent = "Registering\u2026";
            try {
                const options = { reminder: reminderSel.value };
                if (event.type === "PAID") {
                    options.paymentRef = payValue();
                }
                if (event.type === "COMPETITION") {
                    options.teamName = teamValue();
                    options.teamSize = teamSizeValue();
                }
                await CampusPulseApi.register(event.id, options);
                ctl.close();
                UI.toast("Registered for " + event.title + "!", "success");
                CampusPulseRouter.go("/calendar");
            } catch (err) {
                submit.disabled = false;
                submit.textContent = "Register";
                errorBox.innerHTML = "";
                errorBox.appendChild(UI.alert("error", friendly(err)));
                errorBox.style.display = "block";
            }
        });

        function payValue() {
            const input = document.getElementById("reg-payment");
            return input ? input.value.trim() : "";
        }
        function teamValue() {
            const input = document.getElementById("reg-team");
            return input ? input.value.trim() : "";
        }
        function teamSizeValue() {
            const input = document.getElementById("reg-team-size");
            return input ? parseInt(input.value, 10) : 0;
        }

        // give the inputs ids so the submit handler can read them
        let payInput = null;
        let teamInput = null;
        let sizeInput = null;
        for (const field of fields) {
            const input = field.querySelector("input");
            if (input && input.getAttribute("type") === "text") {
                if (!payInput && event.type === "PAID"
                        && field.textContent.indexOf("Payment reference") >= 0) {
                    payInput = input;
                } else if (!teamInput) {
                    teamInput = input;
                }
            }
            if (input && input.getAttribute("type") === "number") {
                sizeInput = input;
            }
        }
        if (payInput) {
            payInput.setAttribute("id", "reg-payment");
        }
        if (teamInput) {
            teamInput.setAttribute("id", "reg-team");
        }
        if (sizeInput) {
            sizeInput.setAttribute("id", "reg-team-size");
        }

        const cancel = UI.button("Cancel", "secondary", () => ctl.close());
        ctl = UI.modal("Register for " + event.title, fields, [cancel, submit]);
    }

    async function cancelFlow(event) {
        const confirmed = await UI.confirmDialog(
            "Cancel registration",
            "Cancel your registration for \u201C" + event.title
            + "\u201D? Your seat will be freed.",
            "Cancel registration");
        if (!confirmed) {
            return;
        }
        try {
            await CampusPulseApi.cancelRegistration(event.id);
            UI.toast("Registration cancelled.", "success");
            CampusPulseRouter.go("/calendar");
        } catch (err) {
            UI.toast(friendly(err), "error");
        }
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server. Please check that "
                + "the server is running.";
        }
        if (CampusPulseApi.errorCode(err) === "NOT_FOUND") {
            return "This event does not exist or is not open.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.EventDetailsPage = EventDetailsPage;
