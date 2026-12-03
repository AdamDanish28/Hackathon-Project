/**
 * CampusPulse Dashboard page (Phase 6B).
 *
 * Read-only student statistics from GET /api/me/dashboard: joined
 * counts, upcoming count and per-category breakdowns (personal and
 * campus-wide). All numbers are computed in Java.
 */

/* global CampusPulseApi, CampusPulseUI */

const DashboardPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Dashboard"));
        const box = UI.el("div");
        box.appendChild(UI.loading("Loading statistics\u2026"));
        card.appendChild(box);
        container.appendChild(card);
        load(box);
        return null;
    }

    async function load(box) {
        let data;
        try {
            data = await CampusPulseApi.dashboard();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";

        // stat cards
        const grid = UI.el("div", "stat-grid");
        grid.appendChild(statCard("Events joined", data.registeredCount));
        grid.appendChild(statCard("Upcoming", data.upcomingCount));
        box.appendChild(grid);

        // category breakdown (mine + campus)
        box.appendChild(UI.el("h3", "section-title", "Events by category"));
        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const head = UI.el("thead");
        const headRow = UI.el("tr");
        headRow.appendChild(UI.el("th", null, "Category"));
        headRow.appendChild(UI.el("th", null, "You joined"));
        headRow.appendChild(UI.el("th", null, "Campus (approved)"));
        head.appendChild(headRow);
        table.appendChild(head);
        const body = UI.el("tbody");
        for (const category of Object.keys(data.campusCategories || {})) {
            const row = UI.el("tr");
            row.appendChild(UI.el("td", null, category));
            row.appendChild(UI.el("td", null,
                String((data.myCategories || {})[category] || 0)));
            row.appendChild(UI.el("td", null,
                String((data.campusCategories || {})[category])));
            body.appendChild(row);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        box.appendChild(wrap);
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
            return "The dashboard is only available to students.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.DashboardPage = DashboardPage;
