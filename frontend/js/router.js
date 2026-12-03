/**
 * CampusPulse lightweight page router (Phase 6A).
 *
 * Hash-based routing (#/events, #/login, ...) so the app works from
 * the Java static server without any server-side routing config.
 * The router only swaps which page function runs - it does NOT
 * enforce any permissions. Real authorization always happens in
 * Java on every request (the backend rejects unauthorized calls).
 */

/* global window, document, location, history */

const CampusPulseRouter = (() => {
    "use strict";

    /** Page registry: hash -> { render(params, container) } */
    const routes = {};
    let notFoundHandler = null;
    let currentCleanup = null;

    /** Registers a page for a hash path like "/events". */
    function register(path, page) {
        routes[path] = page;
    }

    /** Page shown when no route matches (the app has a 404 view). */
    function setNotFound(handler) {
        notFoundHandler = handler;
    }

    /** Current path without the leading '#', e.g. "/events". */
    function currentPath() {
        const hash = window.location.hash;
        if (!hash || hash.length < 2) {
            return "/";
        }
        return hash.substring(1);
    }

    /** Navigates to a path (adds a history entry). */
    function go(path) {
        window.location.hash = path;
    }

    /** Replaces the current entry (no history spam). */
    function replace(path) {
        history.replaceState(null, "", "#" + path);
        render();
    }

    function parseQuery(path) {
        const query = {};
        const qIndex = path.indexOf("?");
        if (qIndex < 0) {
            return { path: path, query: query };
        }
        const raw = path.substring(qIndex + 1);
        const pairs = raw.split("&");
        for (let i = 0; i < pairs.length; i++) {
            const pair = pairs[i].split("=");
            if (pair[0]) {
                query[decodeURIComponent(pair[0])] =
                        decodeURIComponent(pair[1] || "");
            }
        }
        return { path: path.substring(0, qIndex), query: query };
    }

    /** Renders the page matching the current hash. */
    function render() {
        const parsed = parseQuery(currentPath());
        const page = routes[parsed.path] || notFoundHandler;

        if (typeof currentCleanup === "function") {
            currentCleanup();
            currentCleanup = null;
        }

        const container = document.getElementById("page-content");
        if (!container) {
            return;
        }
        container.innerHTML = "";
        if (page) {
            const cleanup = page.render(parsed.query, container);
            if (typeof cleanup === "function") {
                currentCleanup = cleanup;
            }
        }
    }

    /** Starts listening to hash changes. Call once at app start. */
    function start() {
        window.addEventListener("hashchange", render);
        render();
    }

    return { register, setNotFound, go, replace, start, currentPath };
})();

window.CampusPulseRouter = CampusPulseRouter;
