/**
 * CampusPulse Create/Edit Event page (Phase 6C).
 *
 * One form serves both creating a new event and editing an existing
 * own-club event (populate mode). Features:
 * - Event type selector switching extra fields (fee / team range)
 * - AI announcement extraction: fills EMPTY fields only, never
 *   overwrites what the admin already typed; extracted fields are
 *   highlighted so the admin reviews everything before saving
 * - AI category suggestion button (7 valid categories only)
 * - All validation in Java; this form only labels required fields
 * The club comes from the admin's profile (server-side, never a form
 * field). New/edited events are PENDING; club admins cannot approve.
 */

/* global CampusPulseApi, CampusPulseUI, CampusPulseRouter */

const EventFormPage = (() => {
    "use strict";

    const UI = CampusPulseUI;
    const CATEGORIES = ["Academic Talk", "Workshop", "Competition",
        "Sports", "Club Activity", "Career", "Volunteering"];

    let editingId = null;      // null = create mode
    let suggestedFields = {};  // fields filled by AI extraction (highlight)

    function render(query, container) {
        editingId = query.id || null;
        suggestedFields = {};

        const card = UI.el("div", "card");
        card.appendChild(UI.el("h2", "card-title",
            editingId ? "Edit Event" : "Create Event"));

        const errorBox = UI.el("div");
        errorBox.setAttribute("id", "form-error");
        errorBox.style.display = "none";
        card.appendChild(errorBox);

        const form = buildForm();
        card.appendChild(form);
        container.appendChild(card);

        if (editingId) {
            populate(editingId);
        }
        return null;
    }

    // =================================================================
    // form construction (semantic, labelled, required-field markers)
    // =================================================================

    function buildForm() {
        const form = UI.el("form");
        form.setAttribute("novalidate", "novalidate");

        // ---- AI announcement extraction (create mode only) ----
        if (!editingId) {
            form.appendChild(buildExtractBox());
        }

        // ---- basic fields ----
        form.appendChild(field("Title", "title", "text",
            "e.g. Coding Night 2.0", true));
        form.appendChild(buildCategoryField());

        // ---- event type + type-specific fields ----
        const typeField = UI.el("div", "field");
        typeField.appendChild(labelEl("Event type", "ev-type", true));
        const typeSel = UI.el("select", "select");
        typeSel.setAttribute("id", "ev-type");
        typeSel.setAttribute("aria-label", "Event type");
        const types = [["FREE", "Free"], ["PAID", "Paid"],
            ["COMPETITION", "Competition"]];
        for (const t of types) {
            const opt = UI.el("option", null, t[1]);
            opt.value = t[0];
            typeSel.appendChild(opt);
        }
        typeSel.addEventListener("change", () => {
            toggleTypeFields(typeSel.value);
        });
        typeField.appendChild(typeSel);
        typeField.appendChild(UI.el("span", "field-hint",
            "Paid events ask students for a payment reference; "
            + "competitions require team details."));
        form.appendChild(typeField);

        // paid-only: fee
        const feeWrap = UI.el("div");
        feeWrap.setAttribute("id", "ev-fee-wrap");
        feeWrap.appendChild(field("Fee (RM)", "fee", "number",
            "e.g. 15", true, "0.01", "10000", "0.01"));
        form.appendChild(feeWrap);

        // competition-only: team range + prize
        const compWrap = UI.el("div");
        compWrap.setAttribute("id", "ev-comp-wrap");
        compWrap.appendChild(field("Minimum team size", "teamMin", "number",
            "e.g. 2", true, "1", "100", "1"));
        compWrap.appendChild(field("Maximum team size", "teamMax", "number",
            "e.g. 4", true, "1", "100", "1"));
        compWrap.appendChild(field("Prize", "prize", "text",
            "e.g. RM500", false));
        compWrap.appendChild(field("Fee per team (RM, optional)", "teamFee", "number",
            "0.00", false, "0", "100000", "0.01"));
        form.appendChild(compWrap);

        // ---- date / time / place ----
        form.appendChild(field("Event date", "date", "date", "", true));
        form.appendChild(field("Start time (24-hour)", "time", "time",
            "e.g. 20:00", true));
        form.appendChild(field("Venue", "venue", "text",
            "e.g. DK1 FSKTM", true));
        form.appendChild(field("Capacity", "capacity", "number",
            "e.g. 60", true, "1", "10000", "1"));
        form.appendChild(field("Registration deadline", "deadline", "date",
            "must not be after the event date", true));
        form.appendChild(field("Description", "description", "textarea",
            "Optional details shown on the event card", false));

        // ---- submit ----
        const submit = UI.button(editingId ? "Save changes" : "Create event",
            "primary", submitForm, "btn-block");
        submit.setAttribute("id", "ev-submit");
        submit.setAttribute("type", "submit");
        form.appendChild(submit);

        form.addEventListener("submit", (e) => e.preventDefault());
        toggleTypeFields("FREE");
        return form;
    }

    /** One labelled input field. */
    function field(labelText, name, type, placeholder, required, min, max,
            step) {
        const wrap = UI.el("div", "field");
        const lbl = labelEl(labelText, "ev-" + name, required);
        wrap.appendChild(lbl);
        let input;
        if (type === "textarea") {
            input = UI.el("textarea", "input");
            input.setAttribute("rows", "3");
        } else {
            input = UI.el("input", "input");
            input.setAttribute("type", type);
        }
        input.setAttribute("id", "ev-" + name);
        input.setAttribute("name", name);
        if (placeholder) {
            input.setAttribute("placeholder", placeholder);
        }
        if (required) {
            input.setAttribute("required", "required");
            input.setAttribute("aria-required", "true");
        }
        if (min !== undefined) {
            input.setAttribute("min", String(min));
        }
        if (max !== undefined) {
            input.setAttribute("max", String(max));
        }
        if (step !== undefined) {
            input.setAttribute("step", String(step));
        }
        wrap.appendChild(input);
        return wrap;
    }

    function labelEl(text, forId, required) {
        const lbl = UI.el("label", null,
            text + (required ? " *" : ""));
        lbl.setAttribute("for", forId);
        return lbl;
    }

    /** Category select + AI suggest button. */
    function buildCategoryField() {
        const wrap = UI.el("div", "field");
        wrap.appendChild(labelEl("Category", "ev-category", true));
        const row = UI.el("div", "category-row");
        const sel = UI.el("select", "select");
        sel.setAttribute("id", "ev-category");
        sel.setAttribute("aria-label", "Event category");
        const placeholder = UI.el("option", null, "Select a category\u2026");
        placeholder.value = "";
        sel.appendChild(placeholder);
        for (const c of CATEGORIES) {
            const opt = UI.el("option", null, c);
            opt.value = c;
            sel.appendChild(opt);
        }
        row.appendChild(sel);

        // AI suggestion: only when both title and description exist
        const suggest = UI.button("Suggest with AI", "secondary",
            suggestCategory, "btn-sm");
        suggest.setAttribute("id", "ev-suggest");
        suggest.setAttribute("type", "button");
        row.appendChild(suggest);
        wrap.appendChild(row);
        wrap.appendChild(UI.el("span", "field-hint",
            "The AI suggestion is filled in only when the category is "
            + "empty \u2014 you can always change it."));
        return wrap;
    }

    /** Shows/hides the type-specific field groups. */
    function toggleTypeFields(type) {
        const feeWrap = document.getElementById("ev-fee-wrap");
        const compWrap = document.getElementById("ev-comp-wrap");
        if (feeWrap) {
            feeWrap.style.display = type === "PAID" ? "" : "none";
        }
        if (compWrap) {
            compWrap.style.display = type === "COMPETITION" ? "" : "none";
        }
    }

    // =================================================================
    // AI announcement extraction (Task 5)
    // =================================================================

    function buildExtractBox() {
        const box = UI.el("div", "extract-box");
        box.appendChild(UI.el("h3", "section-title",
            "Paste a club announcement"));
        box.appendChild(UI.el("p", "text-muted",
            "The AI extracts a draft (English, Malay, Chinese or Manglish). "
            + "Fields it cannot find stay empty \u2014 nothing is invented, "
            + "nothing is created until you review and submit."));

        const ta = UI.el("textarea", "input extract-input");
        ta.setAttribute("id", "extract-input");
        ta.setAttribute("rows", "5");
        ta.setAttribute("placeholder",
            "e.g. \"pekom coding night!! this fri 8pm dk1, free food, "
            + "register before thu ok?\"");
        box.appendChild(ta);

        const noteBox = UI.el("div");
        noteBox.setAttribute("id", "extract-note");
        box.appendChild(noteBox);

        const btn = UI.button("Extract with AI", "secondary", doExtract,
            "btn-sm");
        btn.setAttribute("id", "extract-btn");
        btn.setAttribute("type", "button");
        box.appendChild(btn);
        return box;
    }

    async function doExtract() {
        const ta = document.getElementById("extract-input");
        const note = document.getElementById("extract-note");
        const btn = document.getElementById("extract-btn");
        const text = ta ? ta.value.trim() : "";
        if (!text) {
            note.innerHTML = "";
            note.appendChild(UI.alert("error",
                "Paste an announcement first."));
            return;
        }
        btn.disabled = true;
        btn.textContent = "Extracting\u2026";
        note.innerHTML = "";
        note.appendChild(UI.loading("The AI is reading the announcement\u2026"));
        try {
            const draft = await CampusPulseApi.aiExtract(text);
            note.innerHTML = "";
            applyDraft(draft, note);
        } catch (err) {
            note.innerHTML = "";
            note.appendChild(UI.alert("error", friendly(err)));
        } finally {
            btn.disabled = false;
            btn.textContent = "Extract with AI";
        }
    }

    /**
     * Fills EMPTY form fields from the draft; fields the admin already
     * typed are NEVER overwritten (Task 5 rule 9). Extracted fields are
     * marked so the admin knows they need review.
     */
    function applyDraft(draft, note) {
        const map = [
            ["title", "title"], ["venue", "venue"], ["category", "category"],
            ["capacity", "capacity"], ["notes", "description"]
        ];
        let filled = 0;
        for (const pair of map) {
            const value = draft[pair[0]];
            const input = document.getElementById("ev-" + pair[1]);
            if (!value || !input) {
                continue;
            }
            // AI date/time are free text (e.g. "this fri", "8pm"):
            // shown as review hints, not forced into date inputs
            if (input.value.trim() === "") {
                input.value = value;
                input.classList.add("ai-filled");
                suggestedFields[pair[1]] = true;
                filled++;
            }
        }
        // date/time/deadline/fee arrive as text like "12/12/2026" or
        // "8pm" - show them as hints next to the matching inputs
        const hints = [
            ["date", "date"], ["time", "time"],
            ["deadline", "deadline"], ["fee", "fee"]
        ];
        const hintList = [];
        for (const pair of hints) {
            const value = draft[pair[0]];
            const input = document.getElementById("ev-" + pair[1]);
            if (value && input && input.value === "") {
                hintList.push(pair[0] + ": \u201C" + value + "\u201D");
                suggestedFields[pair[1]] = true;
            }
        }

        if (draft.fromFallback) {
            note.appendChild(UI.alert("warning",
                "The AI was unavailable \u2014 this draft comes from the "
                + "offline keyword extractor. Review it carefully. ("
                + draft.fallbackNote + ")"));
        } else {
            note.appendChild(UI.alert("success",
                "Draft extracted. Fields marked in blue need your "
                + "confirmation before creating the event."));
        }
        if (hintList.length > 0) {
            const hint = UI.el("p", "text-muted",
                "Found but needs reformatting: " + hintList.join(" \u00B7 "));
            note.appendChild(hint);
        }
    }

    // =================================================================
    // AI category suggestion (Task 6)
    // =================================================================

    async function suggestCategory() {
        const title = (document.getElementById("ev-title") || {}).value || "";
        const desc = (document.getElementById("ev-description") || {}).value || "";
        const sel = document.getElementById("ev-category");
        const btn = document.getElementById("ev-suggest");
        const text = (title + " " + desc).trim();
        if (!text) {
            UI.toast("Type a title (and description) first.", "warning");
            return;
        }
        if (sel.value !== "") {
            // never overwrite a chosen category
            UI.toast("A category is already selected.", "info");
            return;
        }
        btn.disabled = true;
        btn.textContent = "Thinking\u2026";
        try {
            const data = await CampusPulseApi.aiCategorise(text);
            if (sel.value === "") {
                sel.value = data.category;
                sel.classList.add("ai-filled");
                suggestedFields.category = true;
                UI.toast("Suggested: " + data.category, "success");
            }
        } catch (err) {
            UI.toast(friendly(err), "error");
        } finally {
            btn.disabled = false;
            btn.textContent = "Suggest with AI";
        }
    }

    // =================================================================
    // populate (edit mode) and submit
    // =================================================================

    async function populate(eventId) {
        const inputs = document.querySelectorAll(".extract-box");
        let event;
        try {
            event = await CampusPulseApi.clubEvent(eventId);
        } catch (err) {
            const box = document.getElementById("form-error");
            if (box) {
                box.innerHTML = "";
                box.appendChild(UI.alert("error", friendly(err)));
                box.style.display = "block";
            }
            return;
        }
        setValue("title", event.title);
        setValue("venue", event.venue);
        setValue("date", event.date);
        setValue("time", event.time);
        setValue("capacity", event.capacity);
        setValue("deadline", event.deadline);
        setValue("description", event.description);
        const cat = document.getElementById("ev-category");
        if (cat) {
            cat.value = event.category || "";
        }
        const type = document.getElementById("ev-type");
        if (type) {
            type.value = event.type || "FREE";
            toggleTypeFields(type.value);
        }
        if (event.type === "PAID" && event.fee !== undefined) {
            setValue("fee", event.fee);
        }
        if (event.type === "COMPETITION") {
            setValue("teamMin", event.teamMin);
            setValue("teamMax", event.teamMax);
            setValue("prize", event.prize);
            setValue("teamFee", event.registrationPrice || "");
        }
    }

    function setValue(name, value) {
        const input = document.getElementById("ev-" + name);
        if (input && value !== undefined && value !== null) {
            input.value = String(value);
        }
    }

    function getValue(name) {
        const input = document.getElementById("ev-" + name);
        return input ? input.value.trim() : "";
    }

    async function submitForm() {
        const submit = document.getElementById("ev-submit");
        const errorBox = document.getElementById("form-error");
        errorBox.style.display = "none";

        // light convenience checks (real validation is in Java)
        const required = ["title", "date", "time", "venue", "capacity",
            "deadline"];
        for (const name of required) {
            if (getValue(name) === "") {
                showFormError("Please fill in all required fields.");
                document.getElementById("ev-" + name).focus();
                return;
            }
        }
        const cat = getValue("category");
        if (cat === "") {
            showFormError("Please select a category.");
            document.getElementById("ev-category").focus();
            return;
        }

        const type = getValue("type");
        const body = {
            type: type,
            title: getValue("title"),
            category: cat,
            date: getValue("date"),
            time: getValue("time"),
            venue: getValue("venue"),
            capacity: getValue("capacity"),
            deadline: getValue("deadline"),
            description: getValue("description")
        };
        if (type === "PAID") {
            body.fee = getValue("fee");
        } else if (type === "COMPETITION") {
            body.teamMin = getValue("teamMin");
            body.teamMax = getValue("teamMax");
            body.prize = getValue("prize");
            body.teamFee = getValue("teamFee");
        }

        submit.disabled = true;
        submit.textContent = editingId ? "Saving\u2026" : "Creating\u2026";
        try {
            let saved;
            if (editingId) {
                saved = await CampusPulseApi.updateEvent(editingId, body);
                UI.toast("Event updated \u2014 status reset to PENDING for "
                    + "re-approval.", "success");
            } else {
                saved = await CampusPulseApi.createEvent(body);
                UI.toast("Event created as PENDING \u2014 a System Admin "
                    + "will review it.", "success");
            }
            CampusPulseRouter.go("/my-events");
        } catch (err) {
            showFormError(friendly(err));
        } finally {
            submit.disabled = false;
            submit.textContent = editingId ? "Save changes" : "Create event";
        }
    }

    function showFormError(message) {
        const box = document.getElementById("form-error");
        box.innerHTML = "";
        box.appendChild(UI.alert("error", message));
        box.style.display = "block";
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server.";
        }
        if (CampusPulseApi.errorCode(err) === "FORBIDDEN") {
            return "This action is only available to club admins.";
        }
        if (CampusPulseApi.errorCode(err) === "NOT_FOUND") {
            return "This event does not exist or belongs to another club.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.EventFormPage = EventFormPage;
