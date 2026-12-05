/**
 * CampusPulse Club Management page (Phase 6D).
 *
 * Shows each club?s assignments and activity for System Admins.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const ClubManagementPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "Club Management"));
        card.appendChild(UI.el("p", "text-muted",
            "Every club on the platform with its admins and activity. "
            + "Clubs come from the admin accounts and their events."));
        const box = UI.el("div");
        box.appendChild(UI.loading("Loading clubs\u2026"));
        card.appendChild(box);
        container.appendChild(card);
        load(box);
        return null;
    }

    async function load(box) {
        let clubs;
        try {
            clubs = await CampusPulseApi.adminClubs();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        const list = clubs || [];
        box.innerHTML = "";
        if (list.length === 0) {
            box.appendChild(UI.emptyState(
                "No clubs yet",
                "Clubs appear when a club admin registers or an event "
                + "is created."));
            return;
        }

        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const head = UI.el("thead");
        const headRow = UI.el("tr");
        for (const column of ["Club", "Admins", "Events",
                "Registrations", "Actions"]) {
            headRow.appendChild(UI.el("th", null, column));
        }
        head.appendChild(headRow);
        table.appendChild(head);

        const body = UI.el("tbody");
        for (const club of list) {
            const tr = UI.el("tr");
            tr.appendChild(UI.el("td", null, club.club));
            tr.appendChild(UI.el("td", null, club.admins));
            tr.appendChild(UI.el("td", null, String(club.events)));
            tr.appendChild(UI.el("td", null, String(club.registrations)));
            const actions = UI.el("td");
            if (club.club !== "INDEPENDENT") {
                actions.appendChild(UI.button("Edit Club", "secondary", () => editClub(club, box), "btn-sm"));
            }
            tr.appendChild(actions);
            body.appendChild(tr);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        box.appendChild(wrap);
    }

    function editClub(club, box) {
        const status = UI.el("p", "text-muted", "");
        status.setAttribute("role", "alert");
        const content = UI.el("div");
        const fields = {};
        for (const [key, label, value] of [
            ["name", "Club Name", club.club],
            ["faculty", "Faculty", club.faculty || ""],
            ["administratorId", "Assign Club Admin by ID (optional)", ""]
        ]) {
            const wrap = UI.el("label", "field");
            wrap.appendChild(UI.el("span", "field-label", label));
            const input = UI.el("input", "input");
            input.value = value;
            fields[key] = input;
            wrap.appendChild(input);
            content.appendChild(wrap);
        }
        content.appendChild(status);
        let dialog;
        const save = UI.button("Save Changes", "primary", async () => {
            save.disabled = true;
            try {
                const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]));
                await CampusPulseApi.request("PUT", "/api/admin/clubs", { club: club.club, ...values });
                dialog.close();
                await load(box);
            } catch (error) {
                status.textContent = friendly(error);
            } finally {
                save.disabled = false;
            }
        });
        dialog = UI.modal("Edit Club", [content], [UI.button("Cancel", "secondary", () => dialog.close()), save]);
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

window.ClubManagementPage = ClubManagementPage;
