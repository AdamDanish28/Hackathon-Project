/**
 * CampusPulse User Management page (Phase 6D).
 *
 * The System Admin's user list (safe fields - never passwords) with
 * role filter and name search, and account deletion through the
 * existing Java rule. Guards (enforced server-side): an admin cannot
 * delete themself or the last System Admin.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const UserManagementPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    let filters = { role: "", q: "" };

    function render(query, container) {
        const card = UI.el("div", "card mb-4");
        card.appendChild(UI.el("h2", "card-title", "User Management"));
        card.appendChild(UI.el("p", "text-muted",
            "All accounts on the platform. Passwords are never shown."));

        const controls = UI.el("div", "feed-controls");
        const bar = UI.el("form", "search-bar");
        bar.setAttribute("role", "search");
        const input = UI.el("input", "search-input");
        input.setAttribute("type", "search");
        input.setAttribute("id", "users-search");
        input.setAttribute("placeholder", "Search by name\u2026");
        input.setAttribute("aria-label", "Search users by name");
        input.value = filters.q;
        input.addEventListener("input", () => {
            filters.q = input.value;
            scheduleReload();
        });
        bar.appendChild(input);
        controls.appendChild(bar);

        const roleWrap = UI.el("label", "filter-item");
        roleWrap.appendChild(UI.el("span", null, "Role"));
        const roleSel = UI.el("select", "select");
        roleSel.setAttribute("aria-label", "Filter by user role");
        const pairs = [["", "All roles"], ["STUDENT", "Students"],
            ["CLUB_ADMIN", "Club admins"], ["SYSTEM_ADMIN", "System admins"]];
        for (const p of pairs) {
            const opt = UI.el("option", null, p[1]);
            opt.value = p[0];
            roleSel.appendChild(opt);
        }
        roleSel.value = filters.role;
        roleSel.addEventListener("change", () => {
            filters.role = roleSel.value;
            reload();
        });
        roleWrap.appendChild(roleSel);
        const row = UI.el("div", "filter-row");
        row.appendChild(roleWrap);
        controls.appendChild(row);
        card.appendChild(controls);
        container.appendChild(card);

        const listBox = UI.el("div");
        listBox.setAttribute("id", "users-list");
        listBox.appendChild(UI.loading("Loading users\u2026"));
        container.appendChild(listBox);
        load(listBox);
        return null;
    }

    let reloadTimer = null;
    function scheduleReload() {
        if (reloadTimer) {
            window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(reload, 300);
    }

    function reload() {
        const list = document.getElementById("users-list");
        if (list) {
            list.innerHTML = "";
            list.appendChild(UI.loading("Loading users\u2026"));
            load(list);
        }
    }

    async function load(listBox) {
        let users;
        try {
            users = await CampusPulseApi.adminUsers(filters);
        } catch (err) {
            listBox.innerHTML = "";
            listBox.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        const list = users || [];
        listBox.innerHTML = "";
        if (list.length === 0) {
            listBox.appendChild(UI.emptyState(
                "No users found",
                "No accounts match these filters."));
            return;
        }

        const wrap = UI.el("div", "table-wrap");
        const table = UI.el("table", "table");
        const head = UI.el("thead");
        const headRow = UI.el("tr");
        for (const column of ["User", "Role", "Details", "Actions"]) {
            headRow.appendChild(UI.el("th", null, column));
        }
        head.appendChild(headRow);
        table.appendChild(head);

        const body = UI.el("tbody");
        for (const user of list) {
            const tr = UI.el("tr");

            const userCell = UI.el("td");
            userCell.appendChild(UI.el("strong", null, user.id));
            userCell.appendChild(UI.el("span", "text-muted",
                " " + user.name));
            tr.appendChild(userCell);

            tr.appendChild(UI.el("td", null, roleLabel(user.role)));

            tr.appendChild(UI.el("td", null,
                user.club ? "Club: " + user.club
                    : (user.interests ? "Interests: " + user.interests : "-")));

            const actions = UI.el("td");
            const del = UI.button("Delete", "danger", () => {
                deleteFlow(user);
            }, "btn-sm");
            actions.appendChild(del);
            tr.appendChild(actions);

            body.appendChild(tr);
        }
        table.appendChild(body);
        wrap.appendChild(table);
        listBox.appendChild(wrap);
    }

    async function deleteFlow(user) {
        const confirmed = await UI.confirmDialog(
            "Delete user",
            "Delete \u201C" + user.name + "\u201D (" + user.id
            + ")? Their registrations remain in the data files but will "
            + "be skipped with a warning on the next load. This cannot "
            + "be undone.",
            "Delete user");
        if (!confirmed) {
            return;
        }
        try {
            await CampusPulseApi.adminDeleteUser(user.id);
            UI.toast("User deleted.", "success");
            reload();
        } catch (err) {
            UI.toast(friendly(err), "error");
        }
    }

    function roleLabel(role) {
        if (role === "STUDENT") {
            return "Student";
        }
        if (role === "CLUB_ADMIN") {
            return "Club admin";
        }
        if (role === "SYSTEM_ADMIN") {
            return "System admin";
        }
        return role;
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

window.UserManagementPage = UserManagementPage;
