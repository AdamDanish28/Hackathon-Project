/**
 * CampusPulse Ask CampusPulse chatbot page (Phase 6B).
 *
 * Chat interface over POST /api/ai/ask. The chat context (which
 * events the AI may see) is chosen entirely in Java; this page only
 * sends the question and renders the answer safely (textContent,
 * never innerHTML - AI answers and event text are untrusted).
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
        const card = UI.el("div", "card chat-card");

        const header = UI.el("div", "chat-header");
        header.appendChild(UI.el("h2", "card-title", "Ask CampusPulse"));
        header.appendChild(UI.el("span", "text-muted",
            "Ask anything about campus events"));
        card.appendChild(header);

        if (messages.length === 0) {
            const intro = UI.el("p", "text-muted",
                "Your AI campus guide. It only knows about approved "
                + "CampusPulse events.");
            card.appendChild(intro);
        }

        const logBox = UI.el("div", "chat-log");
        logBox.setAttribute("id", "chat-log");
        logBox.setAttribute("role", "log");
        logBox.setAttribute("aria-live", "polite");
        card.appendChild(logBox);

        // suggested questions (before the first user message)
        if (messages.length === 0) {
            const sugBox = UI.el("div", "chat-suggestions");
            sugBox.appendChild(UI.el("span", "text-muted", "Try asking:"));
            for (const s of SUGGESTIONS) {
                sugBox.appendChild(UI.button(s, "link", () => {
                    sendQuestion(s);
                }, "btn-sm chat-suggestion"));
            }
            card.appendChild(sugBox);
        }

        const form = UI.el("form", "chat-form");
        const input = UI.el("input", "input chat-input");
        input.setAttribute("type", "text");
        input.setAttribute("placeholder", "Type your question\u2026");
        input.setAttribute("aria-label", "Your question");
        form.appendChild(input);
        const send = UI.button("Send", "primary", null);
        send.setAttribute("type", "submit");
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
        card.appendChild(form);

        const footerRow = UI.el("div", "chat-footer mt-2");
        const clear = UI.button("Clear conversation", "link", () => {
            messages = [];
            const page = document.getElementById("page-content");
            if (page) {
                page.innerHTML = "";
                render({}, page);
            }
        }, "btn-sm");
        footerRow.appendChild(clear);
        card.appendChild(footerRow);

        container.appendChild(card);
        drawLog(logBox);
        input.focus();
        return null;
    }

    async function sendQuestion(text) {
        messages.push({ role: "user", text: text });
        const log = document.getElementById("chat-log");
        if (log) {
            drawLog(log);
            appendTyping(log);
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
        const log2 = document.getElementById("chat-log");
        if (log2) {
            drawLog(log2);
        }
    }

    /** Redraws the whole log (small lists; simple and predictable). */
    function drawLog(logBox) {
        logBox.innerHTML = "";
        for (const msg of messages) {
            const bubble = UI.el("div",
                "chat-msg " + (msg.role === "user" ? "chat-user" : "chat-ai"));
            if (msg.role === "assistant" && msg.fallback) {
                bubble.appendChild(UI.badge("offline mode", "warning"));
            }
            if (msg.role === "assistant" && msg.error) {
                bubble.classList.add("chat-error");
            }
            // safe rendering: text nodes + <br>, never innerHTML
            const text = UI.el("div", "chat-text");
            const lines = String(msg.text || "").split("\n");
            for (let i = 0; i < lines.length; i++) {
                if (i > 0) {
                    text.appendChild(document.createElement("br"));
                }
                if (lines[i]) {
                    text.appendChild(document.createTextNode(lines[i]));
                }
            }
            bubble.appendChild(text);
            logBox.appendChild(bubble);
        }
        logBox.scrollTop = logBox.scrollHeight;
    }

    function appendTyping(logBox) {
        const bubble = UI.el("div", "chat-msg chat-ai");
        bubble.setAttribute("id", "chat-typing");
        bubble.appendChild(UI.loading("CampusPulse is thinking\u2026"));
        logBox.appendChild(bubble);
        logBox.scrollTop = logBox.scrollHeight;
        // remove when the answer arrives (drawLog rebuilds anyway)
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
