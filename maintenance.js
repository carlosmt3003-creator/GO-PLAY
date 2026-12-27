(() => {
    "use strict";

    const START_AT = new Date("2026-12-27T17:00:00-03:00").getTime();
    const LOCK_STORAGE_KEY = "goplay_maintenance_lock_v1";
    const MESSAGES = Object.freeze({
        analysis: "IA indisponível",
        agents: "Disponível em breve",
        doubles: "IA em manutenção",
        minutes: "Minutos Quentes desligados temporariamente."
    });
    let toastTimer = null;
    let activated = false;

    function isActive(now = Date.now()) {
        let persistedLock = false;
        try { persistedLock = localStorage.getItem(LOCK_STORAGE_KEY) === "true"; }
        catch (_) { /* A checagem pelo horário continua disponível. */ }
        return now >= START_AT || persistedLock;
    }

    function showMessage(message, kind = "info") {
        const toast = document.getElementById("goplayMaintenanceToast");
        if (!toast) return;
        toast.textContent = message;
        toast.dataset.kind = kind;
        toast.hidden = false;
        toast.classList.remove("is-visible");
        void toast.offsetWidth;
        toast.classList.add("is-visible");
        if (toastTimer !== null) window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            toast.classList.remove("is-visible");
            toast.hidden = true;
            toastTimer = null;
        }, 2400);
    }

    function applyMinutesLock() {
        const panel = document.getElementById("horariosPanel");
        const disabledNote = document.getElementById("minutesMaintenanceNote");
        if (!panel || !isActive()) return;
        panel.classList.add("is-maintenance-disabled");
        panel.setAttribute("aria-disabled", "true");
        panel.querySelectorAll("[data-hr-tab]").forEach(button => {
            button.disabled = true;
            button.setAttribute("aria-disabled", "true");
        });
        if (disabledNote) disabledNote.hidden = false;
    }

    function applyCurrentState() {
        if (!isActive()) return;
        if (activated) return;
        activated = true;
        try { localStorage.setItem(LOCK_STORAGE_KEY, "true"); }
        catch (_) { /* O bloqueio desta aba continua ativo em memória. */ }
        applyMinutesLock();
        document.dispatchEvent(new CustomEvent("goplay:maintenance-activated"));
        window.dispatchEvent(new CustomEvent("goplay:maintenance-activated"));
        document.querySelectorAll(".certeira-module-frame").forEach(frame => {
            try {
                frame.contentWindow?.dispatchEvent(new frame.contentWindow.Event("goplay:maintenance-activated"));
            } catch (_) { /* A checagem em cada clique permanece como proteção principal. */ }
        });
    }

    window.GOPlayMaintenance = Object.freeze({
        startAt: START_AT,
        messages: MESSAGES,
        isActive,
        showMessage,
        applyMinutesLock
    });

    window.addEventListener("DOMContentLoaded", applyCurrentState, { once: true });
    window.addEventListener("pageshow", applyCurrentState);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "hidden") applyCurrentState();
    });
    window.addEventListener("storage", event => {
        if (event.key === LOCK_STORAGE_KEY && isActive()) applyCurrentState();
    });
    window.setTimeout(applyCurrentState, Math.max(0, START_AT - Date.now()));
})();
