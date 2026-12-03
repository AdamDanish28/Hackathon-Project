/**
 * CampusPulse Submit Event Request page (Phase 8).
 *
 * Layout from design-references/Regular User/
 * campuspulse_submit_event_request: independent student event
 * proposal form (left) + My Requests tracker and approval
 * guidelines (right). All rules are enforced by the Java backend
 * (POST /api/me/requests); this page only collects the input.
 *
 * SECURITY: textContent only, never innerHTML with data.
 */

/* global CampusPulseApi, CampusPulseUI */

const SubmitRequestPage = (() => {
    "use strict";

    const UI = CampusPulseUI;

    function render(query, container) {
        const layout = UI.el("div", "request-grid-cp");
        layout.appendChild(buildFormCard());
        layout.appendChild(buildSide());
        container.appendChild(layout);
        loadRequests();
        return null;
    }

    // ---- left: the proposal form ----

    function buildFormCard() {
        const card = UI.el("section", "cp-card");
        card.setAttribute("aria-label", "Event request form");

        const info = UI.el("div", "cp-info-banner");
        info.appendChild(UI.icon("info"));
        const infoText = UI.el("div");
        infoText.style.display = "flex";
        infoText.style.flexDirection = "column";
        infoText.style.gap = "4px";
        infoText.appendChild(UI.el("span", "cp-label cp-label-md",
            "Independent Student Event"));
        infoText.appendChild(UI.el("p", "cp-body-sm",
            "Not part of a registered club? Submit your proposal here for "
            + "System Admin review before it appears on the UM Event Feed."));
        info.appendChild(infoText);
        card.appendChild(info);

        const form = UI.el("form", "request-form");
        form.setAttribute("id", "request-form");
        form.setAttribute("novalidate", "novalidate");

        // Event Title
        form.appendChild(inputField("Event Title", "event-title-input",
            "text", "e.g. UM Indie Study Jam & Peer Coding Night"));

        // Category + Expected Attendance
        const row2 = UI.el("div", "request-form-row request-form-row-2");
        row2.appendChild(categoryField());
        row2.appendChild(inputField("Expected Attendance",
            "event-capacity-input", "number", "e.g. 40", "5"));
        form.appendChild(row2);

        // Date / Start / End
        const row3 = UI.el("div", "request-form-row request-form-row-3");
        row3.appendChild(inputField("Date", "event-date-input", "date"));
        row3.appendChild(inputField("Start Time", "event-time-input", "time"));
        row3.appendChild(inputField("End Time", "event-end-input", "time"));
        form.appendChild(row3);

        // Venue
        form.appendChild(inputField("Proposed Venue", "event-venue-input",
            "text", "e.g. Perdanasiswa Courtyard or DK2, FCSIT"));

        // Description
        const descField = UI.el("label", "cp-field");
        descField.appendChild(UI.el("span", "cp-label cp-label-md",
            "Event Description & Purpose"));
        const desc = UI.el("textarea", "cp-textarea");
        desc.setAttribute("id", "event-desc-input");
        desc.setAttribute("rows", "3");
        desc.setAttribute("placeholder",
            "Briefly describe what students will do, who can join, and why "
            + "this event benefits the UM community.");
        descField.appendChild(desc);
        form.appendChild(descField);

        // confirmation (hidden until submit succeeds)
        const confirm = UI.el("div", "cp-success-note");
        confirm.setAttribute("id", "submit-confirmation");
        confirm.classList.add("hidden");
        confirm.appendChild(UI.icon("check_circle"));
        confirm.appendChild(UI.el("span", null,
            "Your event request has been sent to System Admin for review."));
        form.appendChild(confirm);

        // error box
        const errorBox = UI.el("div");
        errorBox.setAttribute("id", "request-error");
        errorBox.style.display = "none";
        form.appendChild(errorBox);

        // actions
        const actions = UI.el("div", "request-actions");
        const reset = UI.el("button", "cp-btn cp-btn-outline",
            "Clear Form");
        reset.setAttribute("type", "reset");
        reset.addEventListener("click", () => {
            hideConfirm();
        });
        actions.appendChild(reset);

        const submit = UI.el("button", "cp-btn cp-btn-gold");
        submit.setAttribute("type", "submit");
        submit.setAttribute("id", "request-submit");
        submit.appendChild(UI.icon("send"));
        submit.appendChild(UI.el("span", null, "Submit Event Request"));
        actions.appendChild(submit);
        form.appendChild(actions);

        form.addEventListener("submit", (e) => {
            e.preventDefault();
            submitRequest(form, submit);
        });

        card.appendChild(form);
        return card;
    }

    function inputField(labelText, id, type, placeholder, min) {
        const field = UI.el("label", "cp-field");
        field.appendChild(UI.el("span", "cp-label cp-label-md", labelText));
        const input = UI.el("input", "cp-input");
        input.setAttribute("type", type);
        input.setAttribute("id", id);
        if (placeholder) {
            input.setAttribute("placeholder", placeholder);
        }
        if (min) {
            input.setAttribute("min", min);
            input.setAttribute("max", "500");
        }
        field.appendChild(input);
        return field;
    }

    function categoryField() {
        const field = UI.el("label", "cp-field");
        field.appendChild(UI.el("span", "cp-label cp-label-md", "Category"));
        const sel = UI.el("select", "cp-select");
        sel.setAttribute("id", "event-category-input");
        for (const c of ["Academic Talk", "Workshop", "Competition",
                "Sports", "Community / Social", "Career"]) {
            const opt = UI.el("option", null, c);
            opt.value = c;
            if (c === "Workshop") {
                opt.selected = true;
            }
            sel.appendChild(opt);
        }
        field.appendChild(sel);
        return field;
    }

    async function submitRequest(form, submitBtn) {
        hideError();
        hideConfirm();
        const title = value("event-title-input");
        const category = value("event-category-input");
        const capacity = value("event-capacity-input");
        const date = value("event-date-input");
        const time = value("event-time-input");
        const endTime = value("event-end-input");
        const venue = value("event-venue-input");
        const description = value("event-desc-input");

        if (!title || !category || !capacity || !date || !time || !venue) {
            showError("Please fill in the title, category, attendance, "
                + "date, time and venue.");
            return;
        }

        submitBtn.disabled = true;
        try {
            await CampusPulseApi.submitRequest({
                title: title,
                category: category,
                capacity: capacity,
                date: date,
                time: time,
                endTime: endTime || undefined,
                venue: venue,
                description: description
            });
            showConfirm();
            form.reset();
            loadRequests();
        } catch (err) {
            showError(friendly(err));
        } finally {
            submitBtn.disabled = false;
        }
    }

    function value(id) {
        const node = document.getElementById(id);
        return node ? node.value.trim() : "";
    }

    function showConfirm() {
        const box = document.getElementById("submit-confirmation");
        if (box) {
            box.classList.remove("hidden");
        }
    }

    function hideConfirm() {
        const box = document.getElementById("submit-confirmation");
        if (box) {
            box.classList.add("hidden");
        }
    }

    function showError(message) {
        const box = document.getElementById("request-error");
        if (!box) {
            UI.toast(message, "error");
            return;
        }
        box.replaceChildren();
        box.appendChild(UI.alert("error", message));
        box.style.display = "block";
    }

    function hideError() {
        const box = document.getElementById("request-error");
        if (box) {
            box.style.display = "none";
            box.replaceChildren();
        }
    }

    // ---- right: my requests + guidelines ----

    function buildSide() {
        const side = UI.el("aside", "request-side");

        const myCard = UI.el("section", "cp-card");
        myCard.setAttribute("aria-label", "My submitted requests");
        const header = UI.el("div", "cp-card-header");
        const titles = UI.el("div", "cp-card-header-titles");
        titles.appendChild(UI.el("h2", "cp-headline-md", "My Requests"));
        titles.appendChild(UI.el("p", "cp-body-sm",
            "Track independent proposals you submitted"));
        header.appendChild(titles);
        const count = UI.el("span", "cp-pill cp-pill-soft cp-num", "0 total");
        count.setAttribute("id", "request-count");
        header.appendChild(count);
        myCard.appendChild(header);

        const list = UI.el("div");
        list.setAttribute("id", "request-list");
        list.style.display = "flex";
        list.style.flexDirection = "column";
        list.style.gap = "12px";
        list.appendChild(UI.loading("Loading\u2026"));
        myCard.appendChild(list);
        side.appendChild(myCard);

        const guide = UI.el("section", "cp-card");
        guide.setAttribute("aria-label", "Submission guidelines");
        guide.style.gap = "12px";
        guide.appendChild(UI.el("h2", "cp-headline-md", "Approval Guidelines"));
        const list2 = UI.el("ul", "guidelines-list");
        for (const item of [
                ["check_circle", "Events must be open to Universiti Malaya "
                    + "students and hosted safely on or near campus."],
                ["check_circle", "Commercial promotions or external paid "
                    + "ticket sales are not eligible."],
                ["schedule", "System Admins typically review independent "
                    + "requests within 2-3 working days."]]) {
            const li = UI.el("li");
            li.appendChild(UI.icon(item[0]));
            li.appendChild(UI.el("span", null, item[1]));
            list2.appendChild(li);
        }
        guide.appendChild(list2);
        side.appendChild(guide);

        return side;
    }

    async function loadRequests() {
        const list = document.getElementById("request-list");
        const countEl = document.getElementById("request-count");
        if (!list) {
            return;
        }
        let requests = [];
        try {
            requests = await CampusPulseApi.myRequests();
        } catch (err) {
            list.replaceChildren();
            list.appendChild(UI.alert("error", friendly(err)));
            return;
        }
        list.replaceChildren();
        if (countEl) {
            countEl.textContent = requests.length + " total";
        }
        if (!requests.length) {
            list.appendChild(UI.emptyState("No requests yet",
                "Submit your first independent event proposal using the form."));
            return;
        }
        for (const r of requests) {
            list.appendChild(requestItem(r));
        }
    }

    function requestItem(r) {
        const item = UI.el("article", "request-item");
        const header = UI.el("div", "request-item-header");
        header.appendChild(statusPill(r.status));
        header.appendChild(UI.el("span", "request-item-date cp-num",
            "Submitted for " + UI.formatDate(r.date)));
        item.appendChild(header);
        item.appendChild(UI.el("h3", "request-item-title", r.title));
        item.appendChild(UI.el("p", "request-item-meta",
            r.category + " \u00B7 " + UI.formatDate(r.date)
            + " \u00B7 " + r.time + (r.venue ? " \u00B7 " + r.venue : "")));
        return item;
    }

    function statusPill(status) {
        if (status === "APPROVED") {
            return UI.el("span", "cp-pill cp-pill-success", "Approved");
        }
        if (status === "REJECTED") {
            return UI.el("span", "cp-pill cp-pill-paid", "Rejected");
        }
        return UI.el("span", "cp-pill cp-pill-paid", "Pending Review");
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server. "
                + "Please try again.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.SubmitRequestPage = SubmitRequestPage;
