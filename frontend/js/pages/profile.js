/**
 * CampusPulse Profile page (Phase 6B).
 *
 * Read-only safe profile from GET /api/me/profile: name, user ID,
 * role and interests. No password is ever available here (the server
 * never sends it).
 */

/* global CampusPulseApi, CampusPulseUI */

const ProfilePage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title", "My profile"));
        const box = UI.el("div");
        box.appendChild(UI.loading("Loading profile\u2026"));
        card.appendChild(box);
        container.appendChild(card);
        load(box);
        return null;
    }

    async function load(box) {
        let data;
        try {
            data = await CampusPulseApi.profile();
        } catch (err) {
            box.innerHTML = "";
            box.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        box.innerHTML = "";
        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const body = UI.el("tbody");
        const rows = [
            ["Name", data.name],
            ["User ID", data.id],
            ["Role", data.roleDescription || data.role]
        ];
        if (data.interests !== undefined) {
            rows.push(["Interests", data.interests || "-"]);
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
        wrap.appendChild(table);
        box.appendChild(wrap);
        box.appendChild(UI.el("p", "text-muted mt-4",
            "Profile editing is not part of the current requirements."));
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.ProfilePage = ProfilePage;
