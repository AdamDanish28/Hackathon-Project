/**
 * CampusPulse System Admin Dashboard (Phase 6D).
 *
 * Platform-wide statistics from GET /api/admin/dashboard, all
 * computed in Java over the real arrays, plus quick navigation to
 * the admin screens.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const AdminDashboardPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Admin Dashboard"));
        const box = UI.el("div");
        box.appendChild(UI.loading("Loading platform statistics\u2026"));
        card.appendChild(box);

        const actions = UI.el("div", "quick-actions mt-4");
        actions.appendChild(UI.button("Pending Events", "primary",
            () => CampusPulseRouter.go("/pending")));
        actions.appendChild(UI.button("All Events", "secondary",
            () => CampusPulseRouter.go("/all-events")));
        actions.appendChild(UI.button("User Management", "secondary",
            () => CampusPulseRouter.go("/users")));
        actions.appendChild(UI.button("Club Management", "secondary",
            () => CampusPulseRouter.go("/clubs")));
        card.appendChild(actions);

        container.appendChild(card);
        load(box);
        return null;
    }

    async function load(box) {
        let data;
        try {
            data = await CampusPulseApi.adminDashboard();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";

        box.appendChild(UI.el("h3", "section-title", "Users"));
        const usersGrid = UI.el("div", "stat-grid");
        usersGrid.appendChild(statCard("Students", data.students));
        usersGrid.appendChild(statCard("Club admins", data.clubAdmins));
        usersGrid.appendChild(statCard("System admins", data.systemAdmins));
        usersGrid.appendChild(statCard("Clubs", data.clubs));
        box.appendChild(usersGrid);

        box.appendChild(UI.el("h3", "section-title", "Events"));
        const eventsGrid = UI.el("div", "stat-grid");
        eventsGrid.appendChild(statCard("Total events", data.totalEvents));
        eventsGrid.appendChild(statCard("Pending review", data.pendingEvents));
        eventsGrid.appendChild(statCard("Approved", data.approvedEvents));
        eventsGrid.appendChild(statCard("Rejected", data.rejectedEvents));
        eventsGrid.appendChild(statCard("Upcoming", data.upcomingEvents));
        eventsGrid.appendChild(statCard("Past", data.pastEvents));
        box.appendChild(eventsGrid);

        box.appendChild(UI.el("h3", "section-title", "Activity"));
        const activityGrid = UI.el("div", "stat-grid");
        activityGrid.appendChild(statCard("Registrations",
            data.registrations));
        box.appendChild(activityGrid);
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
            return "This page is only available to system admins.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.AdminDashboardPage = AdminDashboardPage;
