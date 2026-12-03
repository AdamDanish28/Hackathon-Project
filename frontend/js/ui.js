/**
 * CampusPulse shared UI helpers (Phase 6B).
 *
 * Small DOM-building and formatting helpers reused by every page.
 * EVERYTHING user-generated is inserted with textContent (never
 * innerHTML), so event titles, descriptions and AI answers can
 * never inject scripts (XSS defence).
 */

/* global document, window */

const CampusPulseUI = (() => {
    "use strict";

    /** Creates an element; text (if given) is set via textContent. */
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

    /** Toast notification (auto-dismiss). */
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

    /** Inline alert block (error / success / info). */
    function alert(kind, message) {
        const box = el("div", "alert alert-" + kind, message);
        box.setAttribute("role", "alert");
        return box;
    }

    /** Loading spinner + label. */
    function loading(label) {
        const box = el("div", "loading");
        box.appendChild(el("span", "spinner"));
        box.appendChild(el("span", null, label || "Loading\u2026"));
        return box;
    }

    /** Empty state card. */
    function emptyState(title, hint) {
        const box = el("div", "empty-state");
        box.appendChild(el("div", "empty-icon", "\uD83D\uDD53"));
        box.appendChild(el("h3", null, title));
        if (hint) {
            box.appendChild(el("p", null, hint));
        }
        return box;
    }

    /** Status badge. */
    function badge(text, kind) {
        return el("span", "badge badge-" + (kind || "primary"), text);
    }

    /** Button; onClick optional. */
    function button(label, kind, onClick, extraClass) {
        const btn = el("button",
            "btn btn-" + (kind || "primary") + (extraClass ? " " + extraClass : ""),
            label);
        if (onClick) {
            btn.addEventListener("click", onClick);
        }
        return btn;
    }

    /**
     * Modal dialog with a title, content nodes and action buttons.
     * Returns a controller { close() } - closes on backdrop click,
     * Escape key, or a button click (handlers choose to close).
     */
    function modal(title, contentNodes, actionButtons) {
        const backdrop = el("div", "modal-backdrop");
        const box = el("div", "modal");
        box.setAttribute("role", "dialog");
        box.setAttribute("aria-modal", "true");
        box.setAttribute("aria-label", title);

        const heading = el("h3", "modal-title", title);
        box.appendChild(heading);
        for (const node of (contentNodes || [])) {
            box.appendChild(node);
        }
        const actions = el("div", "modal-actions");
        for (const btn of (actionButtons || [])) {
            actions.appendChild(btn);
        }
        box.appendChild(actions);
        backdrop.appendChild(box);
        document.body.appendChild(backdrop);
        box.querySelector("button, input, select, a") &&
            box.querySelector("button, input, select, a").focus();

        function close() {
            document.removeEventListener("keydown", onKey);
            backdrop.remove();
        }
        function onKey(e) {
            if (e.key === "Escape") {
                close();
            }
        }
        document.addEventListener("keydown", onKey);
        backdrop.addEventListener("mousedown", (e) => {
            if (e.target === backdrop) {
                close();
            }
        });
        return { close: close, box: box };
    }

    /**
     * Confirm dialog (promise-based): resolves true on Confirm.
     */
    function confirmDialog(title, message, confirmLabel) {
        return new Promise((resolve) => {
            const text = el("p", null, message);
            let ctl;
            const ok = button(confirmLabel || "Confirm", "danger", () => {
                ctl.close();
                resolve(true);
            });
            const cancel = button("Cancel", "secondary", () => {
                ctl.close();
                resolve(false);
            });
            ctl = modal(title, [text], [cancel, ok]);
        });
    }

    /** "Mon 15 Dec 2026" from "2026-12-15". */
    function formatDate(iso) {
        if (!iso) {
            return "-";
        }
        const d = new Date(iso + "T00:00:00");
        if (isNaN(d.getTime())) {
            return iso;
        }
        const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return days[d.getDay()] + " " + d.getDate() + " "
            + months[d.getMonth()] + " " + d.getFullYear();
    }

    /** Days from today until the ISO date (negative = past). */
    function daysUntil(iso) {
        const d = new Date(iso + "T00:00:00");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return Math.round((d - today) / 86400000);
    }

    /** Human countdown text, e.g. "in 3 days" / "today" / "2 days ago". */
    function countdownText(iso) {
        const days = daysUntil(iso);
        if (days === 0) {
            return "today";
        }
        if (days === 1) {
            return "tomorrow";
        }
        if (days > 1) {
            return "in " + days + " days";
        }
        return (-days) + " days ago";
    }

    /** Maps an event to the badge kind for its status/registration. */
    function statusBadge(event, myRegistration) {
        if (myRegistration) {
            return badge("Registered", "success");
        }
        const days = daysUntil(event.deadline);
        if (days < 0) {
            return badge("Registration closed", "error");
        }
        if (days === 0) {
            return badge("Deadline today", "warning");
        }
        return badge("Open", "primary");
    }

    /** Material Symbols Outlined icon span (name, e.g. "school"). */
    function icon(name) {
        const node = el("span", "material-symbols-outlined", name);
        node.setAttribute("aria-hidden", "true");
        return node;
    }

    return {
        el, toast, alert, loading, emptyState, badge, button,
        modal, confirmDialog,
        formatDate, daysUntil, countdownText, statusBadge, icon
    };
})();

window.CampusPulseUI = CampusPulseUI;
