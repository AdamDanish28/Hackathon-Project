/**
 * CampusPulse Ask CampusPulse page (Phase 8 redesign).
 *
 * Layout from design-references/Regular User/campuspulse_ask_campuspulse:
 * chat workspace (navy user bubbles, gold-icon AI bubbles), a
 * "Try asking" prompt-chip column and a scope info card. The chat
 * context is chosen entirely in Java; this page only sends the
 * question and renders the answer safely (textContent, never
 * innerHTML with data - AI answers are untrusted).
 */

/* global CampusPulseApi, CampusPulseUI */

const AskPage = (() => {
    "use strict";

    const UI = CampusPulseUI;
    let messages = [];   // { role: "user"|"assistant", text, fallback? }

    const SUGGESTIONS = [
        "Are there any free workshops this week?",
        "What events are happening tomorrow?",
        "Are there any sports events?",
        "Which registration deadlines are approaching?"
    ];

    function render(query, container) {
        const layout = UI.el("div", "ask-grid-cp");
        layout.appendChild(buildWorkspace());
        layout.appendChild(buildSidebar());
        container.appendChild(layout);
        drawLog();
        const input = document.getElementById("chat-input");
        if (input) {
            input.focus();
        }
        return null;
    }

    // ---- chat workspace (left, 8 cols) ----

    function buildWorkspace() {
        const workspace = UI.el("section", "ask-workspace");
        workspace.setAttribute("aria-label", "CampusPulse AI conversation");

        const header = UI.el("div", "ask-header");
        const id = UI.el("div", "ask-header-id");
        const iconTile = UI.el("span", "cp-tile cp-tile-gold");
        iconTile.appendChild(UI.icon("auto_awesome"));
        id.appendChild(iconTile);
        const titles = UI.el("div", "ask-header-titles");
        titles.appendChild(UI.el("span", "cp-title-md", "CampusPulse Guide"));
        titles.appendChild(UI.el("span", "cp-body-sm",
            "Answers strictly from approved UM club events"));
        id.appendChild(titles);
        header.appendChild(id);

        const clear = UI.el("button", "ask-clear-btn");
        clear.appendChild(UI.icon("refresh"));
        clear.appendChild(UI.el("span", null, "Clear chat"));
        clear.addEventListener("click", () => {
            messages = [];
            drawLog();
        });
        header.appendChild(clear);
        workspace.appendChild(header);

        const thread = UI.el("div", "ask-thread");
        thread.setAttribute("id", "chat-log");
        thread.setAttribute("role", "log");
        thread.setAttribute("aria-live", "polite");
        if (messages.length === 0) {
            const intro = UI.el("p", "cp-body-md");
            intro.style.color = "var(--cp-text-muted)";
            intro.textContent = "Your AI campus guide. Ask about workshops, "
                + "deadlines, venues, or clubs - answers come only from "
                + "approved events stored in the app.";
            thread.appendChild(intro);
        }
        workspace.appendChild(thread);

        const form = UI.el("form", "ask-composer");
        form.setAttribute("id", "chat-form");
        const input = UI.el("input", "cp-input");
        input.setAttribute("type", "text");
        input.setAttribute("id", "chat-input");
        input.setAttribute("placeholder",
            "Ask about workshops, deadlines, venues, or clubs...");
        input.setAttribute("aria-label", "Your question");
        form.appendChild(input);
        const send = UI.el("button", "ask-send-btn");
        send.setAttribute("type", "submit");
        send.setAttribute("id", "chat-send");
        send.appendChild(UI.el("span", null, "Send"));
        send.appendChild(UI.icon("send"));
        form.appendChild(send);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            const text = input.value.trim();
            if (!text) {
                return;
            }
            input.value = "";
            sendQuestion(text);
        });
        workspace.appendChild(form);
        return workspace;
    }

    // ---- suggestions + scope (right, 4 cols) ----

    function buildSidebar() {
        const side = UI.el("aside", "ask-side");
        side.setAttribute("aria-label",
            "Suggested prompts and guide scope");

        const tryCard = UI.el("section", "cp-card");
        tryCard.setAttribute("aria-label", "Suggested prompts");
        tryCard.style.gap = "12px";
        tryCard.appendChild(UI.el("h2", "cp-headline-md", "Try asking"));
        const chips = UI.el("div");
        chips.style.display = "flex";
        chips.style.flexDirection = "column";
        chips.style.gap = "8px";
        for (const s of SUGGESTIONS) {
            const chip = UI.el("button", "prompt-chip");
            chip.setAttribute("type", "button");
            chip.appendChild(UI.el("span", null, s));
            chip.appendChild(UI.icon("north_west"));
            chip.addEventListener("click", () => sendQuestion(s));
            chips.appendChild(chip);
        }
        tryCard.appendChild(chips);
        side.appendChild(tryCard);

        const scopeCard = UI.el("section", "cp-card");
        scopeCard.setAttribute("aria-label", "Guide scope");
        scopeCard.style.gap = "12px";
        scopeCard.appendChild(UI.el("h2", "cp-headline-md",
            "What I can check"));
        const scopeList = UI.el("div");
        scopeList.style.display = "flex";
        scopeList.style.flexDirection = "column";
        scopeList.style.gap = "8px";
        for (const text of [
                "Approved UM club events & venues",
                "Ticket fees & remaining seat counts",
                "Closing registration deadlines"]) {
            const row = UI.el("div", "scope-row");
            row.appendChild(UI.icon("check_circle"));
            row.appendChild(UI.el("span", null, text));
            scopeList.appendChild(row);
        }
        scopeCard.appendChild(scopeList);
        side.appendChild(scopeCard);

        return side;
    }

    // ---- conversation ----

    async function sendQuestion(text) {
        messages.push({ role: "user", text: text });
        drawLog();
        appendTyping();
        const sendBtn = document.getElementById("chat-send");
        if (sendBtn) {
            sendBtn.disabled = true;
        }
        try {
            const data = await CampusPulseApi.ask(text);
            messages.push({
                role: "assistant",
                text: data.answer,
                fallback: data.fromFallback
            });
        } catch (err) {
            messages.push({
                role: "assistant",
                text: friendly(err),
                error: true
            });
        }
        if (sendBtn) {
            sendBtn.disabled = false;
        }
        drawLog();
        const input = document.getElementById("chat-input");
        if (input) {
            input.focus();
        }
    }

    /** Redraws the whole log (small lists; simple and predictable). */
    function drawLog() {
        const log = document.getElementById("chat-log");
        if (!log) {
            return;
        }
        log.replaceChildren();
        for (const msg of messages) {
            if (msg.role === "user") {
                const row = UI.el("div", "chat-row-user");
                const bubble = UI.el("div", "chat-bubble-user");
                bubble.textContent = String(msg.text || "");
                row.appendChild(bubble);
                log.appendChild(row);
            } else {
                const row = UI.el("div", "chat-row-ai");
                const iconTile = UI.el("span", "chat-ai-icon");
                iconTile.appendChild(UI.icon("auto_awesome"));
                row.appendChild(iconTile);
                const body = UI.el("div", "chat-ai-body");
                const bubble = UI.el("div", "chat-bubble-ai");
                // safe rendering: text nodes only
                const text = String(msg.text || "");
                bubble.textContent = text;
                if (msg.fallback) {
                    bubble.appendChild(UI.el("div", "cp-label-sm"));
                    const notice = bubble.lastChild;
                    notice.style.color = "var(--cp-text-muted)";
                    notice.style.marginTop = "8px";
                    notice.textContent = "(offline mode - keyword fallback)";
                }
                body.appendChild(bubble);
                row.appendChild(body);
                log.appendChild(row);
            }
        }
        log.scrollTop = log.scrollHeight;
    }

    function appendTyping() {
        const log = document.getElementById("chat-log");
        if (!log) {
            return;
        }
        const row = UI.el("div", "chat-row-ai");
        const iconTile = UI.el("span", "chat-ai-icon");
        iconTile.appendChild(UI.icon("auto_awesome"));
        row.appendChild(iconTile);
        const body = UI.el("div", "chat-ai-body");
        body.appendChild(UI.loading("CampusPulse is thinking\u2026"));
        row.appendChild(body);
        log.appendChild(row);
        log.scrollTop = log.scrollHeight;
    }

    function friendly(err) {
        if (CampusPulseApi.isNetworkError(err)) {
            return "Cannot reach the CampusPulse server. Please try again.";
        }
        return err.message || "Something went wrong.";
    }

    return { render };
})();

window.AskPage = AskPage;
