(() => {
    "use strict";

    const HISTORY_KEY = "goplay_ai_entry_history_v1";
    const RETENTION_KEY = "goplay_ai_entry_history_retention_v1";
    const RETENTION_OPTIONS = [24, 48, 72];
    let list = null;
    let empty = null;
    let totalCount = null;
    let greenCount = null;
    let redCount = null;
    let efficiencyCard = null;
    let efficiencyValue = null;
    let efficiencyLabel = null;
    let select = null;
    let expirationTimer = null;

    function readRetention() {
        try {
            const hours = Number(localStorage.getItem(RETENTION_KEY));
            return RETENTION_OPTIONS.includes(hours) ? hours : 24;
        } catch (_) { return 24; }
    }

    function readEntries() {
        try {
            const value = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
            return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && Number.isFinite(Number(item.createdAt)) && Number.isFinite(Number(item.expiresAt))) : [];
        } catch (_) { return []; }
    }

    function writeEntries(entries) {
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(entries)); }
        catch (_) { /* O histórico permanece disponível durante esta sessão se o armazenamento estiver cheio. */ }
        render();
    }

    function pruneExpired(entries = readEntries(), now = Date.now()) {
        const live = entries.filter(entry => Number(entry.expiresAt) > now);
        if (live.length !== entries.length) {
            try { localStorage.setItem(HISTORY_KEY, JSON.stringify(live)); }
            catch (_) { /* Entradas expiradas são ocultadas mesmo sem gravação. */ }
        }
        return live;
    }

    function idForEntry() {
        try { if (typeof crypto.randomUUID === "function") return crypto.randomUUID(); }
        catch (_) { /* Fallback abaixo. */ }
        return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    }

    function formatDate(timestamp) {
        try {
            return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(timestamp));
        } catch (_) { return new Date(timestamp).toLocaleString("pt-BR"); }
    }

    function formatExpiration(timestamp) {
        return `Expira em ${formatDate(timestamp)}`;
    }

    function scheduleExpiry(entries) {
        clearTimeout(expirationTimer);
        if (!entries.length) return;
        const nextExpiry = Math.min(...entries.map(entry => Number(entry.expiresAt)));
        expirationTimer = window.setTimeout(() => {
            pruneExpired();
            render();
        }, Math.max(0, Math.min(nextExpiry - Date.now(), 2_147_000_000)));
    }

    function render() {
        if (!list) return;
        const entries = pruneExpired().sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
        const greens = entries.filter(entry => entry.feedback === "green").length;
        const reds = entries.filter(entry => entry.feedback === "red").length;
        const evaluated = greens + reds;
        const percentage = evaluated > 0 ? Math.round((greens / evaluated) * 100) : null;
        const efficiencyBand = percentage === null ? "is-neutral" : percentage >= 70 ? "is-good" : percentage >= 50 ? "is-medium" : "is-low";
        const efficiencyText = { "is-neutral": "SEM AVALIAÇÕES", "is-good": "BOM", "is-medium": "MÉDIO", "is-low": "BAIXO" }[efficiencyBand];
        if (totalCount) totalCount.textContent = String(entries.length);
        if (greenCount) greenCount.textContent = String(greens);
        if (redCount) redCount.textContent = String(reds);
        if (efficiencyCard && efficiencyValue && efficiencyLabel) {
            efficiencyCard.classList.remove("is-neutral", "is-good", "is-medium", "is-low");
            efficiencyCard.classList.add(efficiencyBand);
            efficiencyValue.textContent = percentage === null ? "—" : `${percentage}%`;
            efficiencyLabel.textContent = efficiencyText;
            efficiencyCard.setAttribute("aria-label", percentage === null ? "Aproveitamento: sem avaliações GREEN ou RED" : `Aproveitamento: ${percentage} por cento, ${efficiencyText.toLowerCase()}`);
        }
        if (empty) empty.hidden = entries.length > 0;
        list.replaceChildren();

        entries.forEach(entry => {
            const feedback = entry.feedback;
            const status = feedback === "green" ? "GREEN" : feedback === "red" ? "RED" : entry.status === "NÃO CONCLUÍDA" ? "NÃO CONCLUÍDA" : entry.status === "ANALISANDO" ? "ANALISANDO" : "AGUARDANDO";
            const statusClass = feedback === "green" ? "is-green" : feedback === "red" ? "is-red" : entry.status === "NÃO CONCLUÍDA" ? "is-incomplete" : "is-pending";
            const models = Array.isArray(entry.models) && entry.models.length ? entry.models.join(" · ") : "IA";
            const prediction = entry.prediction ? `<p class="goplay-entry-history__prediction">${escapeHTML(entry.prediction)}</p>` : "";
            const gale = entry.gale ? `<span class="goplay-entry-history__gale">${escapeHTML(entry.gale)}</span>` : "";
            const card = document.createElement("article");
            card.className = "goplay-entry-history__item";
            card.innerHTML = `
                <div class="goplay-entry-history__item-head">
                    <div><strong>${escapeHTML(entry.mode === "football" ? "FOOTBALL" : "MEGA SIC BAC")}</strong><span>${escapeHTML(models)}</span></div>
                    <b class="goplay-entry-history__status ${statusClass}">${escapeHTML(status)}</b>
                </div>
                ${prediction}
                <div class="goplay-entry-history__item-foot"><time datetime="${new Date(Number(entry.createdAt)).toISOString()}">${escapeHTML(formatDate(Number(entry.createdAt)))}</time>${gale}<small>${escapeHTML(formatExpiration(Number(entry.expiresAt)))}</small></div>`;
            list.append(card);
        });
        scheduleExpiry(entries);
    }

    function updateEntry(id, transform) {
        if (!id) return false;
        const entries = pruneExpired();
        const index = entries.findIndex(entry => entry.id === id);
        if (index < 0) return false;
        const updated = transform({ ...entries[index] });
        if (!updated) return false;
        entries[index] = updated;
        writeEntries(entries);
        return true;
    }

    const api = {
        create(details = {}) {
            const now = Date.now();
            const retentionHours = readRetention();
            const entry = {
                id: idForEntry(),
                createdAt: now,
                expiresAt: now + retentionHours * 60 * 60 * 1000,
                retentionHours,
                mode: details.mode === "football" ? "football" : "mega",
                modelIds: Array.isArray(details.modelIds) ? details.modelIds.map(String) : [],
                models: Array.isArray(details.models) ? details.models.map(String) : [],
                status: "ANALISANDO",
                prediction: "",
                gale: "",
                feedback: "pending"
            };
            writeEntries([...pruneExpired(), entry]);
            return entry.id;
        },
        complete(id, details = {}) {
            return updateEntry(id, entry => ({
                ...entry,
                status: "AGUARDANDO",
                prediction: String(details.prediction || ""),
                gale: String(details.gale || "")
            }));
        },
        rate(id, feedback) {
            if (feedback !== "green" && feedback !== "red") return false;
            return updateEntry(id, entry => {
                if (entry.feedback !== "pending") return null;
                return { ...entry, status: feedback.toUpperCase(), feedback, evaluatedAt: Date.now() };
            });
        },
        interrupt(id) {
            return updateEntry(id, entry => ({ ...entry, status: "NÃO CONCLUÍDA", feedback: "incomplete" }));
        }
    };
    window.GOPlayEntryHistory = api;

    function initializeUI() {
        list = document.getElementById("goplayEntryHistoryList");
        empty = document.getElementById("goplayEntryHistoryEmpty");
        totalCount = document.getElementById("goplayEntryHistoryTotal");
        greenCount = document.getElementById("goplayEntryHistoryGreen");
        redCount = document.getElementById("goplayEntryHistoryRed");
        efficiencyCard = document.getElementById("goplayEntryHistoryEfficiency");
        efficiencyValue = document.getElementById("goplayEntryHistoryRate");
        efficiencyLabel = document.getElementById("goplayEntryHistoryEfficiencyLabel");
        select = document.getElementById("goplayEntryHistoryRetention");
        if (select) {
            select.value = String(readRetention());
            select.addEventListener("change", () => {
                const hours = Number(select.value);
                if (!RETENTION_OPTIONS.includes(hours)) {
                    select.value = String(readRetention());
                    return;
                }
                try { localStorage.setItem(RETENTION_KEY, String(hours)); }
                catch (_) { /* A opção continua aplicada durante esta sessão. */ }
            });
        }
        render();
    }

    window.addEventListener("storage", event => {
        if (event.key === HISTORY_KEY) render();
        if (event.key === RETENTION_KEY && select) select.value = String(readRetention());
    });
    window.addEventListener("pageshow", render);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") render(); });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeUI, { once: true });
    else initializeUI();
})();
