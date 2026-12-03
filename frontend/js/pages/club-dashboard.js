/**
 * CampusPulse Club Admin Dashboard (Phase 6C).
 *
 * Read-only statistics from GET /api/club/dashboard: the club's events
 * by status and date, total registrations, and deadline-soon count.
 * All numbers are computed in Java over the real arrays.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const ClubDashboardPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Club Dashboard"));
        const box = UI.el("div");
        box.appendChild(UI.loading("Loading statistics\u2026"));
        card.appendChild(box);

        // quick navigation (Task 3)
        const actions = UI.el("div", "quick-actions mt-4");
        actions.appendChild(UI.button("Create Event", "primary",
            () => CampusPulseRouter.go("/create-event")));
        actions.appendChild(UI.button("My Events", "secondary",
            () => CampusPulseRouter.go("/my-events")));
        actions.appendChild(UI.button("Registrations", "secondary",
            () => CampusPulseRouter.go("/registrations")));
        card.appendChild(actions);

        container.appendChild(card);
        load(box);
        return null;
    }

    async function load(box) {
        let data;
        try {
            data = await CampusPulseApi.clubDashboard();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";

        box.appendChild(UI.el("p", null,
            "Events for club \u201C" + data.club + "\u201D:"));

        const grid = UI.el("div", "stat-grid");
        grid.appendChild(statCard("Total events", data.total));
        grid.appendChild(statCard("Approved", data.approved));
        grid.appendChild(statCard("Pending", data.pending));
        grid.appendChild(statCard("Rejected", data.rejected));
        grid.appendChild(statCard("Upcoming", data.upcoming));
        grid.appendChild(statCard("Past", data.past));
        grid.appendChild(statCard("Registrations", data.registrations));
        grid.appendChild(statCard("Deadlines \u2264 7 days", data.deadlineSoon));
        box.appendChild(grid);
    }

    function statCard(label, value) {
        const card = UI.el("div", "stat-card");
        card.appendChild(UI.el("div", "stat-value", String(value)));
        card.appendChild(UI.el("div", "stat-label", label));
        return card;
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "The club dashboard is only available to club admins.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.ClubDashboardPage = ClubDashboardPage;
