/**
 * CampusPulse Platform Statistics page (Phase 6D).
 *
 * Statistics from GET /api/admin/stats: events by category (approved
 * and all), and registrations by club (most active first). Presented
 * as tables plus a simple CSS bar chart - no charting dependencies.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const AdminStatsPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Platform Statistics"));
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
            data = await CampusPulseApi.adminStats();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";

        // --- events by category ---
        box.appendChild(UI.el("h3", "section-title",
            "Events by category"));
        const categories = Object.keys(data.eventsByCategoryAll || {});
        const catRows = categories.map(c => ({
            label: c,
            all: (data.eventsByCategoryAll || {})[c] || 0,
            approved: (data.eventsByCategoryApproved || {})[c] || 0
        }));
        box.appendChild(barChart(catRows));

        // --- registrations by club ---
        box.appendChild(UI.el("h3", "section-title",
            "Registrations by club (most active first)"));
        const clubRows = (data.registrationsByClub || []).map(c => ({
            label: c.club,
            value: c.registrations
        }));
        if (clubRows.length === 0) {
            box.appendChild(UI.emptyState(
                "No registrations yet", "Activity will appear here."));
        } else {
            box.appendChild(barChart(clubRows));
        }
    }

    /**
     * Simple CSS bar chart: rows of label + proportional bars.
     * Two series supported via rows of {label, value} or
     * {label, all, approved}.
     */
    function barChart(rows) {
        const max = 1;
        let maxVal = 0;
        for (const row of rows) {
            const v = row.value !== undefined ? row.value : row.all;
            if (v > maxVal) {
                maxVal = v;
            }
        }
        const chart = UI.el("div", "bar-chart");
        for (const row of rows) {
            const line = UI.el("div", "bar-row");
            const label = UI.el("span", "bar-label", row.label);
            line.appendChild(label);
            const track = UI.el("div", "bar-track");
            if (row.value !== undefined) {
                track.appendChild(bar(row.value, maxVal, "primary"));
            } else {
                track.appendChild(bar(row.all, maxVal, "muted"));
                track.appendChild(bar(row.approved, maxVal, "success"));
            }
            line.appendChild(track);
            const valueText = row.value !== undefined
                ? String(row.value)
                : row.approved + " / " + row.all;
            const value = UI.el("span", "bar-value", valueText);
            line.appendChild(value);
            chart.appendChild(line);
        }
        return chart;
    }

    function bar(value, maxVal, kind) {
        const pct = Math.round((value / (maxVal || 1)) * 100);
        const fill = UI.el("div", "bar-fill bar-" + kind);
        fill.style.width = Math.max(pct, value > 0 ? 4 : 0) + "%";
        return fill;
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

window.AdminStatsPage = AdminStatsPage;
