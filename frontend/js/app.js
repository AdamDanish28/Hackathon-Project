/**
 * CampusPulse application shell (Phase 6A).
 *
 * Wires the app layout, navigation (role-based, from the backend's
 * /api/auth/me answer), the temporary login page and the
 * frontend-backend connection test page.
 *
 * SECURITY NOTES:
 * - User content is ALWAYS inserted with textContent, never
 *   innerHTML, so event titles/names from other users can never
 *   inject scripts (XSS defence).
 * - The role shown in navigation comes from the Java backend only;
 *   hiding a menu item is convenience, NOT authorization. Java
 *   re-checks every request server-side.
 */

/* global window, document, CampusPulseApi, CampusPulseRouter */

(() => {
    "use strict";

    const app = document.getElementById("app");

    /** Currently logged-in user (or null) - refreshed from /api/auth/me. */
    let currentUser = null;

    // =================================================================
    // small rendering helpers (all XSS-safe)
    // =================================================================

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = String(text);
        }
        return node;
    }

    function toast(message, kind) {
        const host = document.getElementById("toasts");
        if (!host) {
            return;
        }
        const item = el("div", "toast toast-" + (kind || "info"));
        item.setAttribute("role", "status");
        item.appendChild(el("span", null, message));
        const close = el("button", "toast-close", "\u00D7");
        close.setAttribute("aria-label", "Dismiss notification");
        close.addEventListener("click", () => item.remove());
        item.appendChild(close);
        host.appendChild(item);
        window.setTimeout(() => item.remove(), 6000);
    }

    function loadingView(label) {
        const box = el("div", "loading");
        box.appendChild(el("span", "spinner"));
        box.appendChild(el("span", null, label || "Loading\u2026"));
        return box;
    }

    function emptyState(title, hint) {
        const box = el("div", "empty-state");
        box.appendChild(el("div", "empty-icon", "\uD83D\uDD53"));
        box.appendChild(el("h3", null, title));
        if (hint) {
            box.appendChild(el("p", null, hint));
        }
        return box;
    }

    function badge(text, kind) {
        return el("span", "badge badge-" + (kind || "primary"), text);
    }

    // =================================================================
    // application layout (shell with sidebar + topbar)
    // =================================================================

    /**
     * Navigation model, verified against the backend roles
     * (User.getMenuItems()). Items are Phase 6B placeholders -
     * they only route to "not built yet" pages.
     */
    const NAV_BY_ROLE = {
        STUDENT: [
            { label: "Event Feed", path: "/events" },
            { label: "My Calendar", path: "/calendar" },
            { label: "Ask CampusPulse", path: "/ask" },
            { label: "Dashboard", path: "/dashboard" },
            { label: "Profile", path: "/profile" }
        ],
        CLUB_ADMIN: [
            { label: "Dashboard", path: "/club-dashboard" },
            { label: "Event Feed", path: "/events" },
            { label: "My Events", path: "/my-events" },
            { label: "Create Event", path: "/create-event" },
            { label: "Registrations", path: "/registrations" },
            { label: "Profile", path: "/profile" }
        ],
        SYSTEM_ADMIN: [
            { label: "Admin Dashboard", path: "/admin" },
            { label: "Pending Events", path: "/pending" },
            { label: "All Events", path: "/all-events" },
            { label: "User Management", path: "/users" },
            { label: "Club Management", path: "/clubs" },
            { label: "Statistics", path: "/admin-stats" },
            { label: "Event Feed", path: "/events" }
        ]
    };

    function renderShell() {
        app.innerHTML = "";

        const shell = el("div", "main-layout");
        shell.appendChild(buildSidebar());
        shell.appendChild(buildTopbar());
        shell.appendChild(buildMain());
        app.appendChild(shell);

        bindSidebarToggle();
    }

    function buildSidebar() {
        const sidebar = el("aside", "sidebar");
        sidebar.setAttribute("id", "sidebar");

        const brand = el("div", "brand");
        const brandName = el("div", "brand-name");
        brandName.appendChild(el("span", null, "\uD83C\uDF93"));
        brandName.appendChild(el("span", null, "CampusPulse"));
        brand.appendChild(brandName);
        brand.appendChild(el("div", "brand-sub", "Campus events hub \u00B7 UM"));
        sidebar.appendChild(brand);

        const nav = el("nav");
        nav.setAttribute("aria-label", "Main navigation");
        nav.appendChild(el("span", "nav-section-label", "Menu"));
        sidebar.appendChild(nav);

        const items = (NAV_BY_ROLE[currentUser.role] || []);
        for (const item of items) {
            const link = el("a", "nav-item", item.label);
            link.href = "#" + item.path;
            link.dataset.path = item.path;
            if (isActive(item.path)) {
                link.classList.add("active");
            }
            link.addEventListener("click", () => {
                markActive(item.path);
                closeSidebar();
            });
            nav.appendChild(link);
        }

        // tools section (all roles)
        nav.appendChild(el("span", "nav-section-label", "Tools"));
        const testLink = el("a", "nav-item", "Connection Test");
        testLink.href = "#/connection-test";
        testLink.dataset.path = "/connection-test";
        nav.appendChild(testLink);

        const footer = el("div", "sidebar-footer", "CampusPulse \u00B7 FOP project");
        sidebar.appendChild(footer);
        return sidebar;
    }

    /** True when the nav item matches the current route. */
    function isActive(path) {
        const current = CampusPulseRouter.currentPath();
        return current === path || current.indexOf(path + "/") === 0
            || (path === "/events" && current.indexOf("/event/") === 0);
    }

    /** Highlights the nav item + updates the topbar page title. */
    function markActive(path) {
        const links = document.querySelectorAll(".nav-item");
        for (let i = 0; i < links.length; i++) {
            const linkPath = links[i].getAttribute("data-path") || "";
            if (linkPath) {
                links[i].classList.toggle("active", linkPath === path);
            }
        }
        const title = document.getElementById("page-title");
        if (title) {
            const items = (NAV_BY_ROLE[currentUser.role] || []);
            for (const item of items) {
                if (item.path === path) {
                    title.textContent = item.label;
                }
            }
        }
    }

    function buildTopbar() {
        const topbar = el("header", "topbar");

        const left = el("div", "topbar-left");
        const toggle = el("button", "menu-toggle", "\u2630");
        toggle.setAttribute("aria-label", "Toggle navigation menu");
        toggle.setAttribute("aria-expanded", "false");
        left.appendChild(toggle);
        const title = el("h2", "page-title", "CampusPulse");
        title.setAttribute("id", "page-title");
        left.appendChild(title);
        topbar.appendChild(left);

        const right = el("div", "topbar-right");
        const chip = el("div", "user-chip");
        chip.appendChild(el("span", "user-name", currentUser.name));
        chip.appendChild(badge(roleLabel(currentUser.role), "primary"));
        right.appendChild(chip);

        const logoutBtn = el("button", "btn btn-secondary btn-sm", "Logout");
        logoutBtn.addEventListener("click", doLogout);
        right.appendChild(logoutBtn);
        topbar.appendChild(right);
        return topbar;
    }

    function buildMain() {
        const main = el("main", "main-content");
        main.setAttribute("id", "page-content");
        main.appendChild(loadingView("Loading page\u2026"));
        const skip = el("a", "skip-link", "Skip to content");
        skip.href = "#page-content";
        app.appendChild(skip);
        return main;
    }

    function bindSidebarToggle() {
        const toggle = document.querySelector(".menu-toggle");
        const sidebar = document.getElementById("sidebar");
        if (!toggle || !sidebar) {
            return;
        }
        toggle.addEventListener("click", () => {
            const open = sidebar.classList.toggle("open");
            toggle.setAttribute("aria-expanded", open ? "true" : "false");
            if (open) {
                const backdrop = el("div", "sidebar-backdrop");
                backdrop.addEventListener("click", closeSidebar);
                document.body.appendChild(backdrop);
            } else {
                closeSidebar();
            }
        });
    }

    function closeSidebar() {
        const sidebar = document.getElementById("sidebar");
        const toggle = document.querySelector(".menu-toggle");
        const backdrop = document.querySelector(".sidebar-backdrop");
        if (sidebar) {
            sidebar.classList.remove("open");
        }
        if (toggle) {
            toggle.setAttribute("aria-expanded", "false");
        }
        if (backdrop) {
            backdrop.remove();
        }
    }

    function roleLabel(role) {
        if (role === "STUDENT") {
            return "Student";
        }
        if (role === "CLUB_ADMIN") {
            return "Club Admin";
        }
        if (role === "SYSTEM_ADMIN") {
            return "System Admin";
        }
        return "Guest";
    }

    /** Landing page per role (from the backend-confirmed role). */
    function homePathFor(role) {
        if (role === "CLUB_ADMIN") {
            return "/club-dashboard";
        }
        if (role === "SYSTEM_ADMIN") {
            return "/admin";
        }
        return "/events";
    }

    // =================================================================
    // authentication flow
    // =================================================================

    async function doLogout() {
        try {
            await CampusPulseApi.logout();
        } catch (err) {
            // even a failed logout clears the local state
        }
        currentUser = null;
        toast("You have been logged out.", "success");
        CampusPulseRouter.replace("/login");
        renderShellForRoute();
    }

    function renderLoginView() {
        app.innerHTML = "";
        const layout = el("div", "login-layout");

        const card = el("div", "login-card");
        const brand = el("div", "brand");
        brand.appendChild(el("h1", null, "\uD83C\uDF93 CampusPulse"));
        brand.appendChild(el("p", null, "Campus events hub \u00B7 Universiti Malaya"));
        card.appendChild(brand);

        const alertBox = el("div");
        alertBox.setAttribute("id", "login-alert");
        alertBox.style.display = "none";
        card.appendChild(alertBox);

        const form = el("form");
        form.setAttribute("novalidate", "novalidate");

        const idField = el("div", "field");
        const idLabel = el("label", null, "User ID");
        idLabel.setAttribute("for", "login-id");
        const idInput = el("input", "input");
        idInput.setAttribute("id", "login-id");
        idInput.setAttribute("name", "id");
        idInput.setAttribute("autocomplete", "username");
        idInput.setAttribute("placeholder", "e.g. S001");
        idInput.setAttribute("required", "required");
        idField.appendChild(idLabel);
        idField.appendChild(idInput);
        form.appendChild(idField);

        const pwField = el("div", "field");
        const pwLabel = el("label", null, "Password");
        pwLabel.setAttribute("for", "login-password");
        const pwInput = el("input", "input");
        pwInput.setAttribute("id", "login-password");
        pwInput.setAttribute("name", "password");
        pwInput.setAttribute("type", "password");
        pwInput.setAttribute("autocomplete", "current-password");
        pwInput.setAttribute("placeholder", "Your password");
        pwInput.setAttribute("required", "required");
        // show/hide password toggle (eye button, keyboard accessible)
        const pwRow = el("div", "password-row");
        pwRow.appendChild(pwInput);
        const pwToggle = el("button", "password-toggle", "Show");
        pwToggle.setAttribute("type", "button");
        pwToggle.setAttribute("aria-label", "Show password");
        pwToggle.setAttribute("aria-pressed", "false");
        pwToggle.addEventListener("click", () => {
            const hidden = pwInput.getAttribute("type") === "password";
            pwInput.setAttribute("type", hidden ? "text" : "password");
            pwToggle.textContent = hidden ? "Hide" : "Show";
            pwToggle.setAttribute("aria-label",
                hidden ? "Hide password" : "Show password");
            pwToggle.setAttribute("aria-pressed", hidden ? "true" : "false");
            pwInput.focus();
        });
        pwRow.appendChild(pwToggle);
        pwField.appendChild(pwLabel);
        pwField.appendChild(pwRow);
        form.appendChild(pwField);

        const submit = el("button", "btn btn-primary btn-block", "Log in");
        submit.setAttribute("type", "submit");
        form.appendChild(submit);

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            alertBox.style.display = "none";
            const id = idInput.value.trim();
            const password = pwInput.value;
            if (!id || !password) {
                showLoginError("Please enter both your user ID and password.");
                return;
            }
            submit.disabled = true;
            submit.textContent = "Logging in\u2026";
            try {
                const user = await CampusPulseApi.login(id, password);
                currentUser = user;
                toast("Welcome, " + user.name + "!", "success");
                CampusPulseRouter.replace(homePathFor(user.role));
                renderShell();
                CampusPulseRouter.start();
            } catch (err) {
                if (CampusPulseApi.isNetworkError(err)) {
                    showLoginError("Cannot reach the CampusPulse server. "
                        + "Please check that the server is running (see README).");
                } else {
                    showLoginError(err.message || "Login failed.");
                }
            } finally {
                submit.disabled = false;
                submit.textContent = "Log in";
            }
        });

        card.appendChild(form);
        card.appendChild(el("p", "text-muted mt-4",
            "Demo accounts: S001/student123 (student), C001/club123 "
            + "(club admin), A001/admin123 (system admin)."));
        layout.appendChild(card);
        app.appendChild(layout);
        idInput.focus();
    }

    function showLoginError(message) {
        const box = document.getElementById("login-alert");
        if (!box) {
            toast(message, "error");
            return;
        }
        box.innerHTML = "";
        const alertEl = el("div", "alert alert-error", message);
        alertEl.setAttribute("role", "alert");
        box.appendChild(alertEl);
        box.style.display = "block";
    }

    // =================================================================
    // pages
    // =================================================================

    /** Placeholder page for Phase 6B screens. */
    function placeholderPage(title, note) {
        return {
            render(query, container) {
                const card = el("div", "card");
                card.appendChild(el("h2", "card-title", title));
                card.appendChild(el("p", null,
                    note || "This screen is built in a later phase."));
                card.appendChild(el("p", "text-muted",
                    "Placeholder \u2014 Phase 6A only establishes the foundation."));
                container.appendChild(card);
            }
        };
    }

    /**
     * Connection test page: live checks against the real Java server
     * (no mocked results). Demonstrates the full auth flow.
     */
    const connectionTestPage = {
        render(query, container) {
            const card = el("div", "card");
            card.appendChild(el("h2", "card-title",
                "Frontend \u2192 Backend Connection Test"));
            card.appendChild(el("p", "text-muted",
                "Every check below runs live against the Java server. "
                + "Demo accounts: S001/student123, C001/club123, A001/admin123."));

            const list = el("ul", "test-list");
            list.setAttribute("id", "connection-tests");
            card.appendChild(list);

            const runBtn = el("button", "btn btn-primary", "Run all tests");
            runBtn.setAttribute("id", "run-tests");
            card.appendChild(runBtn);

            const suite = [
                { name: "Server connection (GET /api/health)", run: testHealth },
                { name: "Successful login (demo account)", run: () => testLogin("S001", "student123") },
                { name: "Failed login (wrong password)", run: () => testBadLogin() },
                { name: "Profile after login (GET /api/auth/me)", run: testMe },
                { name: "Role recognition from backend", run: testRole },
                { name: "Logout (POST /api/auth/logout)", run: testLogout },
                { name: "Protected request after logout", run: testAfterLogout },
                { name: "Server unavailable handling", run: testUnreachable }
            ];

            runBtn.addEventListener("click", () => runSuite(suite, list));
            container.appendChild(card);

            // auto-run once when the page opens
            window.setTimeout(() => runSuite(suite, list), 100);
        }
    };

    function runSuite(suite, list) {
        list.innerHTML = "";
        (async () => {
            for (const test of suite) {
                const row = el("li");
                row.appendChild(el("span", "test-status pending", "running"));
                row.appendChild(el("span", null, test.name));
                const detail = el("span", "test-detail", "");
                row.appendChild(detail);
                list.appendChild(row);
                const status = row.querySelector(".test-status");
                try {
                    const info = await test.run();
                    status.textContent = "PASS";
                    status.className = "test-status pass";
                    detail.textContent = info || "";
                } catch (err) {
                    status.textContent = "FAIL";
                    status.className = "test-status fail";
                    detail.textContent = (err && err.message) || "unexpected error";
                }
            }
            toast("Connection test finished \u2014 see results above.", "info");
        })();
    }

    async function testHealth() {
        const data = await CampusPulseApi.health();
        return "users=" + data.userCount + " events=" + data.eventCount;
    }

    async function testLogin(id, password) {
        const user = await CampusPulseApi.login(id, password);
        currentUser = user;
        return user.id + " (" + user.role + ")";
    }

    async function testBadLogin() {
        try {
            await CampusPulseApi.login("S001", "wrong-password");
            throw new Error("login unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.errorCode(err) === "INVALID_LOGIN") {
                return "401 INVALID_LOGIN (as expected)";
            }
            throw err;
        }
    }

    async function testMe() {
        const user = await CampusPulseApi.me();
        currentUser = user;
        return "id=" + user.id + " name=" + user.name;
    }

    async function testRole() {
        const user = await CampusPulseApi.me();
        if (!user.role) {
            throw new Error("no role in profile");
        }
        return "role=" + user.role;
    }

    async function testLogout() {
        await CampusPulseApi.logout();
        currentUser = null;
        return "session invalidated";
    }

    async function testAfterLogout() {
        try {
            await CampusPulseApi.me();
            throw new Error("protected request unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.errorCode(err) === "AUTH_REQUIRED") {
                return "401 AUTH_REQUIRED (as expected)";
            }
            throw err;
        }
    }

    /**
     * Server-unavailable check WITHOUT needing to stop the server:
     * request a URL that cannot be resolved, and confirm the client
     * reports a friendly network error (same code path as a dead server).
     */
    async function testUnreachable() {
        try {
            // direct request to an invalid path on a non-routable origin
            await CampusPulseApi.request("GET", "http://127.0.0.1:9/api/health");
            throw new Error("request unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.isNetworkError(err)) {
                return "network error handled gracefully";
            }
            throw err;
        }
    }

    // =================================================================
    // boot: restore session or show login
    // =================================================================

    async function boot() {
        // register pages
        CampusPulseRouter.register("/login", { render: renderLoginPage });
        CampusPulseRouter.register("/connection-test", connectionTestPage);

        // ---- Phase 6B student pages ----
        CampusPulseRouter.register("/events", window.EventsPage);
        CampusPulseRouter.register("/calendar", window.CalendarPage);
        CampusPulseRouter.register("/ask", window.AskPage);
        CampusPulseRouter.register("/dashboard", window.DashboardPage);
        CampusPulseRouter.register("/profile", window.ProfilePage);
        // event details: /event/{id}
        CampusPulseRouter.register("/event", window.EventDetailsPage);
        CampusPulseRouter.registerPattern(/^\/event\/[^/]+$/,
            window.EventDetailsPage);

        // ---- Phase 6C club admin pages ----
        CampusPulseRouter.register("/club-dashboard",
            window.ClubDashboardPage);
        CampusPulseRouter.register("/my-events", window.MyEventsPage);
        CampusPulseRouter.register("/create-event", window.EventFormPage);
        CampusPulseRouter.register("/registrations",
            window.RegistrationsPage);
        // edit event: /edit-event/{id}
        CampusPulseRouter.registerPattern(/^\/edit-event\/[^/]+$/,
            window.EventFormPage);

        // ---- Phase 6D system admin pages ----
        CampusPulseRouter.register("/admin", window.AdminDashboardPage);
        CampusPulseRouter.register("/pending", window.PendingEventsPage);
        CampusPulseRouter.register("/all-events", window.AllEventsPage);
        CampusPulseRouter.register("/users", window.UserManagementPage);
        CampusPulseRouter.register("/clubs", window.ClubManagementPage);
        CampusPulseRouter.register("/admin-stats", window.AdminStatsPage);

        CampusPulseRouter.setNotFound({
            render(query, container) {
                container.appendChild(emptyState(
                    "Page not found",
                    "The page " + CampusPulseRouter.currentPath()
                    + " does not exist."));
            }
        });

        // try to restore an existing session
        try {
            currentUser = await CampusPulseApi.me();
        } catch (err) {
            currentUser = null;
        }

        if (currentUser) {
            renderShell();
            if (CampusPulseRouter.currentPath() === "/"
                    || CampusPulseRouter.currentPath() === "/login") {
                CampusPulseRouter.replace(homePathFor(currentUser.role));
            }
            CampusPulseRouter.start();
        } else {
            renderLoginView();
            if (CampusPulseRouter.currentPath() !== "/login") {
                CampusPulseRouter.replace("/login");
            }
            window.addEventListener("hashchange", () => {
                if (!currentUser && CampusPulseRouter.currentPath() !== "/login") {
                    renderLoginView();
                }
            });
        }
    }

    function renderLoginPage(query, container) {
        // the login view replaces the whole app, not just #page-content
        renderLoginView();
    }

    /** After logout the shell must be swapped back for the login view. */
    function renderShellForRoute() {
        renderLoginView();
    }

    window.addEventListener("DOMContentLoaded", boot);
})();
