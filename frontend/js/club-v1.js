/* global CampusPulseApi, ClubEvents, ClubTools */
"use strict";

const ClubUI = (() => {
    const api = CampusPulseApi;
    const main = document.querySelector("main");
    const page = document.body.dataset.page;
    const q = (selector, root = document) => root.querySelector(selector);
    const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
    const text = (node, value) => { if (node) node.textContent = value ?? ""; };
    const set = (root, selector, value) => text(q(selector, root), value);
    const fill = (nodes, values) => nodes.forEach((node, index) => text(node, values[index]));
    const section = (label) => q('[aria-label="' + label + '"]', main);
    const path = (route, params) => "/club/" + route + ".html" + (params ? "?" + new URLSearchParams(params) : "");
    const view = (event) => path("create-event", { id: event.id, preview: "1" });
    const regs = (event) => path("registrations", { eventId: event.id });
    const call = (route, method = "GET", body) => api.request(method, "/api/club/" + route, body);
    const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
    const date = (value, options = { dateStyle: "medium" }) => value
        ? new Date(value.slice(0, 10) + "T12:00:00+08:00").toLocaleDateString("en-MY", { ...options, timeZone: "Asia/Kuala_Lumpur" }) : "—";
    const clock = (value) => value ? new Date("2000-01-01T" + value + "+08:00")
        .toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" }) : "";
    const join = (...items) => items.filter(Boolean).join(" · ");
    const percent = (event) => event.capacity ? Math.round(100 * event.registrations / event.capacity) : 0;
    const live = (event) => event.status === "APPROVED";
    const upcoming = (event) => live(event) && event.date >= today();
    const fee = (event) => event.registrationPrice > 0
        ? "RM " + event.registrationPrice.toFixed(2) + (event.type === "COMPETITION" ? " / team" : "") : "Free";
    const categories = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];
    const type = (event) => ({ FREE: "Free", PAID: "Paid", COMPETITION: "Competition" })[event.type];
    const btn = "rounded-lg border border-light-outline-variant bg-light-surface-card px-4 py-2 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle";
    const inputClass = "w-full rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 font-body text-body-md";
    const query = new URLSearchParams(location.search);
    let state;
    let activeDialog;
    let previousFocus;

    function node(tag, value, classes) {
        const item = document.createElement(tag);
        if (classes) item.className = classes;
        if (value != null) text(item, value);
        return item;
    }

    function message(value, error = false) {
        let status = q("#club-feedback");
        if (!status) {
            status = node("div", null, "club-feedback rounded-lg border px-4 py-3 font-body text-body-md");
            status.id = "club-feedback";
            document.body.append(status);
        }
        status.setAttribute("role", error ? "alert" : "status");
        status.classList.toggle("club-feedback-error", error);
        text(status, value);
        status.hidden = false;
        clearTimeout(status.timer);
        status.timer = setTimeout(() => { status.hidden = true; }, 6500);
    }

    async function run(task, control) {
        if (control) control.disabled = true;
        try {
            return await task();
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") location.replace("/#/login");
            else message(error.message || "Could not complete the request.", true);
        } finally {
            if (control) control.disabled = false;
        }
    }

    function action(root, label, fn) {
        const found = all("button, a", root).find((item) => item.textContent.trim() === label
            || all(":scope > span:not([aria-hidden])", item).some((span) => span.textContent.trim() === label));
        if (found) found.onclick = (event) => { event.preventDefault(); fn(found); };
        return found;
    }

    function options(select, values) {
        select.replaceChildren(...values.map(([value, name]) => new Option(name, value)));
    }

    function repeat(host, rows, render, empty, columns = 0) {
        host.replaceChildren(...rows.map(render));
        if (rows.length) return;
        const message = node(columns ? "td" : "p", empty, "p-gutter-md font-body text-body-sm text-light-on-surface-variant");
        if (columns) {
            message.colSpan = columns;
            const row = node("tr");
            row.append(message);
            host.append(row);
        } else host.append(message);
    }

    function modal(dialog, open) {
        if (open) {
            if (activeDialog) modal(activeDialog, false);
            previousFocus = document.activeElement;
            activeDialog = dialog;
            document.body.firstElementChild.inert = true;
        } else {
            activeDialog = null;
            document.body.firstElementChild.inert = false;
        }
        dialog.hidden = !open;
        dialog.classList.toggle("hidden", !open);
        dialog.classList.toggle("flex", open);
        if (open) {
            const heading = q("h2", dialog);
            if (heading && !dialog.hasAttribute("aria-label")) dialog.setAttribute("aria-label", heading.textContent.trim());
            q("input:not([readonly]), textarea, button, a[href]", dialog)?.focus();
        } else previousFocus?.focus();
    }

    function customDialog(title, content, controls) {
        const wrap = node("div", null, "fixed inset-0 z-50 bg-navy-deep/60 items-center justify-center p-4");
        wrap.setAttribute("role", "dialog");
        wrap.setAttribute("aria-modal", "true");
        const body = node("div", null, "w-full max-w-lg rounded-xl bg-light-surface-card border border-light-outline-variant p-card-pad grid gap-gutter-md");
        body.append(node("h2", title, "font-headline text-headline-md"), content);
        const actions = node("div", null, "flex flex-wrap justify-end gap-2");
        const close = node("button", "Close", btn);
        close.onclick = () => { modal(wrap, false); wrap.remove(); };
        actions.append(close, ...controls);
        body.append(actions);
        wrap.append(body);
        document.body.append(wrap);
        modal(wrap, true);
        return close.onclick;
    }

    function form(title, fields, submit) {
        const grid = node("div", null, "grid gap-gutter-md");
        const items = {};
        fields.forEach((field) => {
            const label = node("label", null, "grid gap-1 font-label text-label-sm");
            const control = node(field.options ? "select" : field.type === "textarea" ? "textarea" : "input", null, inputClass);
            if (field.options) options(control, field.options);
            else if (field.type !== "textarea") control.type = field.type || "text";
            control.value = field.value ?? "";
            control.required = field.required || false;
            if (field.min != null) control.min = field.min;
            if (field.max != null) control.max = field.max;
            items[field.name] = control;
            label.append(node("span", field.label), control);
            grid.append(label);
        });
        const save = node("button", "Save Changes", btn + " bg-gold-accent text-on-gold");
        const close = customDialog(title, grid, [save]);
        save.onclick = () => run(async () => {
            if (Object.values(items).some((control) => !control.reportValidity())) return;
            await submit(Object.fromEntries(Object.entries(items).map(([key, control]) => [key, control.value])));
            close();
        }, save);
    }

    function download(format, filename, eventId) {
        return run(async () => {
            const params = new URLSearchParams({ format });
            if (eventId) params.set("eventId", eventId);
            const value = await call("export?" + params);
            const url = URL.createObjectURL(new Blob([value], { type: format === "ics" ? "text/calendar" : "text/csv;charset=utf-8" }));
            const link = node("a");
            link.href = url;
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
    }

    function applyTheme() {
        document.documentElement.classList.toggle("dark", state.profile.theme === "dark");
        const toggle = q("#theme-toggle span");
        text(toggle, state.profile.theme === "dark" ? "light_mode" : "bedtime");
    }

    async function save(values) {
        state = await call("workspace", "PUT", values);
        applyTheme();
        return state;
    }

    const logout = () => run(async () => { await api.logout(); location.replace("/#/login"); });

    function wireShell() {
        const { account, profile, notifications, events } = state;
        const initials = account.name.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase();
        const placeholder = account.name === "NA" ? null : "NA";
        for (const span of all("header span, aside span")) {
            const value = span.textContent.trim();
            if (!span.children.length) {
                if (value === "Nurul Aina") text(span, account.name);
                else if (value === placeholder) text(span, initials);
                else if (value === "PEKOM") text(span, profile.club);
                else if (value === "PEKOM (Assigned Club)") text(span, profile.club + " (Assigned Club)");
            }
        }
        const unread = notifications.filter((item) => !item.read).length;
        const eventCount = q('aside nav a[href="/club/my-events.html"] > span.tabular-nums');
        text(eventCount, events.length);
        const nav = q('aside nav a[href="/club/notifications.html"]');
        const count = nav && Array.from(nav.querySelectorAll("span")).find((item) => /^\d+$/.test(item.textContent.trim()));
        if (count) { text(count, unread); count.hidden = unread === 0; }
        const bell = q('header [aria-label="Notifications"]');
        if (bell) {
            bell.onclick = () => location.assign(path("notifications"));
            if (bell.children[1]) bell.children[1].hidden = unread === 0;
        }
        const theme = q("#theme-toggle");
        if (theme) theme.onclick = () => run(async () => {
            await save({ theme: state.profile.theme === "dark" ? "light" : "dark" });
            document.dispatchEvent(new Event("club-theme"));
        }, theme);
        for (const button of all("aside button, header button, main button")) {
            const icon = q(".material-symbols-outlined", button);
            if (button.classList.contains("open-logout") || icon?.textContent.trim() === "logout"
                || button.textContent.trim() === "Log Out") {
                button.onclick = () => {
                    const confirmation = q("#logout-modal");
                    if (confirmation) modal(confirmation, true);
                    else logout();
                };
            }
        }
        action(document, "Confirm Log Out", logout);
        const menu = q("#profile-menu-btn");
        const dropdown = q("#profile-dropdown");
        if (menu && dropdown) {
            menu.onclick = () => menu.setAttribute("aria-expanded", String(!dropdown.classList.toggle("hidden")));
            document.addEventListener("click", (event) => {
                if (!menu.contains(event.target) && !dropdown.contains(event.target)) {
                    dropdown.classList.add("hidden");
                    menu.setAttribute("aria-expanded", "false");
                }
            });
        }
        for (const control of all("[data-close-modal]")) control.onclick = () => modal(control.closest('[role="dialog"]'), false);
        document.addEventListener("keydown", (event) => {
            if (activeDialog && event.key === "Escape") {
                const dialog = activeDialog;
                modal(dialog, false);
                if (!dialog.id) dialog.remove();
            }
            if (activeDialog && event.key === "Tab") {
                const controls = all("button, a[href], input, select, textarea", activeDialog)
                    .filter((item) => item.offsetParent && !item.disabled);
                const edge = event.shiftKey ? controls[0] : controls.at(-1);
                if (document.activeElement === edge) {
                    event.preventDefault();
                    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
                }
            }
        });
        applyTheme();
    }

    document.addEventListener("DOMContentLoaded", async () => {
        try {
            const user = await api.me();
            if (user.role !== "CLUB_ADMIN") {
                location.replace("/");
                return;
            }
            state = await call("workspace");
            wireShell();
            await ({ ...ClubEvents, ...ClubTools })[page]();
            if (state.profile.language === "ms") ClubTools.localize();
            document.body.firstElementChild.hidden = false;
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") location.replace("/#/login");
            else {
                const warning = node("p", error.message, "p-card-pad font-body text-body-md");
                warning.setAttribute("role", "alert");
                if (state) {
                    main.replaceChildren(warning);
                    document.body.firstElementChild.hidden = false;
                } else document.body.append(warning);
            }
        }
    });

    return { api, q, all, node, main, text, set, fill, section, path, view, regs, call, today,
        date, clock, join, percent, live, upcoming, fee, categories, type, btn, inputClass, query,
        action, options, repeat, modal, form, customDialog, download, message, run, save,
        get state() { return state; } };
})();
