/* global CampusPulseApi */
"use strict";

const StudentUI = (() => {
    const api = CampusPulseApi;
    const main = document.querySelector("main");
    const page = document.body.dataset.page;
    const q = (selector, root = document) => root.querySelector(selector);
    const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
    const section = (label) => q('[aria-label="' + label + '"]', main);
    const url = (name) => "/student/" + name + ".html";
    const eventUrl = (id) => url("event-details") + "?id=" + encodeURIComponent(id);
    const text = (node, value) => { node.textContent = value ?? ""; };
    const set = (root, selector, value) => text(q(selector, root), value);
    const fill = (nodes, values) => nodes.forEach((node, index) => text(node, values[index]));
    const action = (root, label, handler) => {
        const button = all("button", root).find((node) => node.textContent.trim() === label);
        if (button) button.addEventListener("click", handler);
        return button;
    };
    const timeZone = "Asia/Kuala_Lumpur";
    const today = () => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    const dateObject = (date) => new Date(date + "T12:00:00Z");
    const date = (value, options = { dateStyle: "medium" }) =>
        value ? dateObject(value).toLocaleDateString(preferences?.language === "ms" ? "ms-MY" : "en-MY", { ...options, timeZone }) : "";
    const clock = (value) => value ? new Date("2000-01-01T" + value + "+08:00")
        .toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit", timeZone }) : "";
    const join = (...values) => values.filter(Boolean).join(" · ");
    const days = (value) => Math.round((dateObject(value) - dateObject(today())) / 86400000);
    const countdown = (value) => days(value) < 0 ? "Past event" : days(value) === 0
        ? "Today" : "Starts in " + days(value) + (days(value) === 1 ? " day" : " days");
    const reminders = { NONE: "No reminder", "1H": "1 Hour Before", "1D": "1 Day Before", "3D": "3 Days Before" };
    const categories = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];
    const account = (method = "GET", body = null) => api.request(method, "/api/me/student-account", body);
    const btnClass = "rounded-lg border border-light-outline-variant px-3 py-2 font-label text-label-md hover:bg-light-surface-subtle";
    const fieldClass = "w-full rounded-lg border-light-outline-variant bg-light-surface-card text-light-on-surface font-body text-body-md";
    let user;
    let preferences;
    let notificationCount = 0;
    let activeDialog;

    function node(tag, value, classes) {
        const element = document.createElement(tag);
        if (classes) element.className = classes;
        if (value != null) text(element, value);
        return element;
    }

    function say(message, error = false) {
        let status = q("#student-feedback");
        if (!status) {
            status = node("div", "", "student-feedback rounded-lg border px-4 py-3 font-body text-body-md");
            status.id = "student-feedback";
            document.body.append(status);
        }
        status.setAttribute("role", error ? "alert" : "status");
        status.classList.toggle("feedback-error", error);
        status.hidden = false;
        text(status, message);
        clearTimeout(status.dismissTimer);
        status.dismissTimer = setTimeout(() => { status.hidden = true; }, 6500);
    }

    async function run(task, button) {
        if (button) button.disabled = true;
        try {
            return await task();
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") location.replace("/#/login");
            else say(error.message || "Something went wrong.", true);
        } finally {
            if (button) button.disabled = false;
        }
    }

    function repeat(host, rows, render, empty) {
        host.replaceChildren();
        for (const row of rows) host.append(render(row));
        if (!rows.length) host.append(node("p", empty, "p-gutter-md text-body-sm text-light-on-surface-variant col-span-full"));
    }

    function options(select, choices) {
        select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
    }

    function tabs(buttons, current, switched) {
        const active = buttons[0].className;
        const inactive = buttons[buttons.length - 1].className;
        const select = (index) => {
            buttons.forEach((button, i) => {
                button.className = i === index ? active : inactive;
                button.setAttribute("aria-selected", String(i === index));
            });
            switched(index);
        };
        buttons.forEach((button, index) => button.addEventListener("click", () => select(index)));
        select(current);
    }

    function modal(dialog, visible) {
        dialog.classList.toggle("hidden", !visible);
        dialog.classList.toggle("flex", visible);
        const shell = document.body.firstElementChild;
        if (visible) {
            activeDialog = dialog;
            dialog.previousFocus = document.activeElement;
            shell.inert = true;
            const focusable = all("input,select,button,a[href]", dialog)
                .filter((element) => element.offsetParent && !element.disabled);
            (focusable[0] || dialog).focus();
        } else {
            activeDialog = null;
            shell.inert = false;
            dialog.previousFocus?.focus();
        }
    }

    function formDialog(title, fields, submit) {
        const dialog = node("dialog", null, "student-dialog bg-light-surface-card text-light-on-surface rounded-xl border border-light-outline-variant p-card-pad");
        dialog.setAttribute("aria-label", title);
        const form = node("form", null, "grid gap-gutter-md");
        form.append(node("h2", title, "font-headline text-headline-md"));
        const controls = {};
        for (const field of fields) {
            const label = node("label", null, "grid gap-gutter-xs font-label text-label-md");
            label.append(node("span", field.label));
            const control = node(field.options ? "select" : "input", null, fieldClass);
            if (field.options) options(control, field.options);
            else control.type = field.type || "text";
            control.required = Boolean(field.required);
            control.value = field.value ?? "";
            controls[field.name] = control;
            if (field.datalist) {
                const list = node("datalist");
                list.id = "profile-options-" + field.name;
                control.setAttribute("list", list.id);
                options(list, field.datalist.map((value) => [value, value]));
                label.append(list);
            }
            label.append(control);
            form.append(label);
        }
        const buttons = node("div", null, "flex justify-end gap-gutter-sm");
        const cancel = node("button", "Cancel", btnClass);
        cancel.type = "button";
        cancel.onclick = () => dialog.close();
        const save = node("button", "Save", btnClass + " bg-gold-accent text-on-gold");
        buttons.append(cancel, save);
        form.append(buttons);
        form.onsubmit = (event) => {
            event.preventDefault();
            run(async () => {
                await submit(controls);
                dialog.close();
            }, save);
        };
        dialog.append(form);
        document.body.append(dialog);
        dialog.addEventListener("close", () => dialog.remove());
        dialog.showModal();
    }

    function applyTheme() {
        document.documentElement.classList.toggle("dark", preferences.theme === "dark");
        set(q("#theme-toggle"), ".material-symbols-outlined", preferences.theme === "dark" ? "light_mode" : "bedtime");
    }

    async function save(body) {
        preferences = await account("PUT", body);
        applyTheme();
        return preferences;
    }

    function updateBadge(count) {
        notificationCount = count;
        const link = q('aside nav a[href="' + url("notifications") + '"]');
        const badge = q(".tabular-nums", link);
        if (badge) {
            badge.hidden = !count;
            text(badge, count);
        }
        const bell = q('header [aria-label="Notifications"]');
        if (bell?.children[1]) bell.children[1].hidden = !count;
    }

    function wireShell() {
        const sidebar = q("body > div > aside");
        const header = q("header");
        const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
        all("span", header).forEach((span) => {
            if (span.textContent.trim() === "AH") text(span, initials);
            if (span.textContent.trim() === "Aiman Hakim") text(span, user.name);
        });
        const profile = q("#profile-menu-btn");
        if (profile) {
            const dropdown = q("#profile-dropdown");
            profile.onclick = () => profile.setAttribute("aria-expanded",
                String(!dropdown.classList.toggle("hidden")));
            document.addEventListener("click", (event) => {
                if (!profile.contains(event.target) && !dropdown.contains(event.target)) {
                    dropdown.classList.add("hidden");
                    profile.setAttribute("aria-expanded", "false");
                }
            });
        } else {
            const avatar = all("span", header).find((span) => span.textContent === initials && span.classList.contains("rounded-full"));
            if (avatar) {
                const link = node("a");
                link.href = url("my-profile");
                const old = avatar.parentElement;
                link.className = old.className;
                link.append(...old.childNodes);
                old.replaceWith(link);
            }
        }
        const logout = async () => {
            await api.logout();
            location.replace("/#/login");
        };
        for (const button of all("button")) {
            if (/^Log Out$/i.test(button.textContent.trim()) || q(".material-symbols-outlined", button)?.textContent === "logout") {
                button.onclick = () => run(logout, button);
            }
        }
        all('a[href="#logout"]').forEach((link) => link.onclick = (event) => {
            event.preventDefault();
            run(logout);
        });
        const password = q('a[href="#change-password"]');
        if (password) password.onclick = (event) => {
            event.preventDefault();
            StudentAccount.passwordDialog();
        };
        const bell = q('header [aria-label="Notifications"]');
        if (bell) bell.onclick = () => location.assign(url("notifications"));
        q("#theme-toggle").onclick = () => run(async () => {
            await save({ theme: preferences.theme === "dark" ? "light" : "dark" });
            document.dispatchEvent(new Event("student-theme-changed"));
        }, q("#theme-toggle"));
        sidebar.querySelector("nav").setAttribute("aria-label", "Student navigation");
        document.addEventListener("keydown", (event) => {
            if (!activeDialog) return;
            if (event.key === "Escape") {
                modal(activeDialog, false);
                return;
            }
            if (event.key !== "Tab") return;
            const controls = all("input,select,button,a[href]", activeDialog)
                .filter((element) => element.offsetParent && !element.disabled);
            const end = event.shiftKey ? controls[0] : controls.at(-1);
            if (document.activeElement === end) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
            }
        });
    }

    document.addEventListener("DOMContentLoaded", async () => {
        try {
            user = await api.me();
            if (user.role !== "STUDENT") {
                location.replace("/");
                return;
            }
            if (user.onboardingStatus === "NOT_STARTED") {
                location.replace("/student/onboarding.html");
                return;
            }
            preferences = await account();
            wireShell();
            applyTheme();
            updateBadge(preferences.unreadCount);
            const handler = { ...StudentEvents, ...StudentAccount }[page];
            await handler();
            if (preferences.language === "ms") StudentAccount.translateInterface();
            document.body.firstElementChild.hidden = false;
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") location.replace("/#/login");
            else {
                const retry = node("button", "Retry", btnClass);
                retry.onclick = () => location.reload();
                const feedback = node("section", null, "rounded-xl bg-light-surface-card border border-light-outline-variant p-card-pad");
                feedback.setAttribute("role", "alert");
                feedback.append(node("p", error.message || "Could not load this page.", "pb-gutter-md"), retry);
                if (user?.role === "STUDENT" && preferences) {
                    main.replaceChildren(feedback);
                    document.body.firstElementChild.hidden = false;
                } else {
                    document.body.append(feedback);
                }
            }
        }
    });

    return { api, main, page, q, all, section, url, eventUrl, text, set, fill, today, date, clock,
        join, days, countdown, reminders, categories, account, fieldClass, btnClass, node, say, run,
        repeat, options, tabs, modal, formDialog, action, save, updateBadge,
        get user() { return user; }, get preferences() { return preferences; },
        get unreadCount() { return notificationCount; } };
})();
