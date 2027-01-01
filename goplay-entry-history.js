(() => {
    "use strict";

    const HISTORY_KEY = "goplay_ai_entry_history_v1";
    const ARCHIVE_KEY = "goplay_ai_entry_history_archive_v2";
    const SESSIONS_KEY = "goplay_ai_entry_sessions_v1";
    const SESSION_STATE_KEY = "goplay_ai_entry_session_state_v1";
    const RETENTION_KEY = "goplay_ai_entry_history_retention_v1";
    const THRESHOLD_KEY = "goplay_ai_entry_history_threshold_v1";
    const MIN_SESSION_RESULTS = 5;
    const VIEW_OPTIONS = ["all", "24", "48", "72"];
    const COMPARISON_SCHEMA_VERSION = 1;
    const MODEL_CATALOG = [
        { id: "gpt", name: "GPT", icon: "img/gpt.webp" },
        { id: "claude", name: "Claude", icon: "img/claude.webp" },
        { id: "gemini", name: "Gemini", icon: "img/gemini.webp?v=2" },
        { id: "deepseek", name: "DeepSeek", icon: "img/deepseek.webp" }
    ];
    const GALE_GROUPS = [
        { id: "none", label: "Sem gale" },
        { id: "G1", label: "G1" },
        { id: "G2", label: "G2" }
    ];
    const MIN_COMPARISON_SAMPLE = 5;
    let list, empty, totalCount, greenCount, redCount, efficiencyCard, efficiencyValue, efficiencyLabel;
    let viewSelect, sessionSelect, sessionButton, sessionState, notice, confirmBox, confirmText, selectedCount;
    let thresholdInput, thresholdHelp, dailyChart, dailyChartEmpty, selectVisible;
    let comparisonGrid, comparisonSummary, comparisonLeader;
    let midnightTimer = null;
    const selectedIds = new Set();

    function safeParse(key, fallback) {
        try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; }
        catch (_) { return fallback; }
    }
    function validEntry(item) {
        return item && typeof item.id === "string" && Number.isFinite(Number(item.createdAt));
    }
    function readArchive() {
        const saved = safeParse(ARCHIVE_KEY, null);
        const archived = Array.isArray(saved) ? saved.filter(validEntry).map(item => ({ ...item, sessionId: item.sessionId || null })) : [];
        const legacy = safeParse(HISTORY_KEY, []);
        const merged = new Map(archived.map(item => [item.id, item]));
        if (Array.isArray(legacy)) legacy.filter(validEntry).forEach(item => { if (!merged.has(item.id)) merged.set(item.id, { ...item, sessionId: item.sessionId || null }); });
        return [...merged.values()].sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
    }
    function writeEntries(entries) {
        let saved = false;
        try {
            localStorage.setItem(ARCHIVE_KEY, JSON.stringify(entries));
            saved = true;
            // A cópia legada é apenas uma ponte temporária para builds anteriores.
            try {
                const cutoff = Date.now() - 72 * 60 * 60 * 1000;
                localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.filter(item => Number(item.createdAt) >= cutoff)));
            } catch (_) { /* O arquivo principal já foi salvo; falha na cópia não invalida a gravação. */ }
        } catch (_) { showNotice("Não foi possível salvar o histórico neste dispositivo. Libere espaço no armazenamento do navegador e tente novamente.", "error"); }
        render();
        return saved;
    }
    function readSessions() {
        const value = safeParse(SESSIONS_KEY, []);
        return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && Number.isFinite(Number(item.startedAt))) : [];
    }
    function writeSessions(sessions) {
        try { localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions)); return true; }
        catch (_) { showNotice("Não foi possível salvar as sessões neste dispositivo. Libere espaço no armazenamento do navegador.", "error"); return false; }
    }
    function activeSessionId() {
        const state = safeParse(SESSION_STATE_KEY, {});
        return state && typeof state.activeSessionId === "string" ? state.activeSessionId : null;
    }
    function setActiveSession(id) {
        try { localStorage.setItem(SESSION_STATE_KEY, JSON.stringify({ activeSessionId: id || null })); return true; }
        catch (_) { showNotice("Não foi possível atualizar o estado da sessão neste dispositivo.", "error"); return false; }
    }
    function readThreshold() {
        try { const value = Number(localStorage.getItem(THRESHOLD_KEY)); return Number.isInteger(value) && value >= 1 && value <= 100 ? value : 20; }
        catch (_) { return 20; }
    }
    function readView() {
        try { const value = localStorage.getItem(RETENTION_KEY); return VIEW_OPTIONS.includes(value) ? value : "all"; }
        catch (_) { return "all"; }
    }
    function idForEntry() {
        try { if (typeof crypto.randomUUID === "function") return crypto.randomUUID(); } catch (_) { /* fallback */ }
        return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    function idForSession() {
        try { if (typeof crypto.randomUUID === "function") return crypto.randomUUID(); } catch (_) { /* fallback */ }
        return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
    }
    function formatDate(timestamp, includeTime = true) {
        try { return new Intl.DateTimeFormat("pt-BR", includeTime ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" }).format(new Date(Number(timestamp))); }
        catch (_) { return new Date(Number(timestamp)).toLocaleString("pt-BR"); }
    }
    function localDay(timestamp) {
        const date = new Date(Number(timestamp));
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }
    function showNotice(message, type = "info") {
        if (!notice) return;
        const text = notice.querySelector("span");
        if (text) text.textContent = message;
        else notice.textContent = message;
        notice.className = `goplay-entry-history__notice is-${type}`;
        notice.hidden = false;
        notice.setAttribute("role", type === "warning" || type === "error" ? "alert" : "status");
    }
    function clearNotice() {
        if (!notice) return;
        notice.hidden = true;
        const text = notice.querySelector("span");
        if (text) text.textContent = ""; else notice.textContent = "";
    }
    function sessionTitle(session) { return `Sessão ${Number(session.number) || "—"}`; }
    function evaluatedCount(entries) { return entries.filter(item => item.feedback === "green" || item.feedback === "red").length; }
    function rate(entries) {
        const greens = entries.filter(item => item.feedback === "green").length;
        const evaluated = evaluatedCount(entries);
        return evaluated ? Math.round(greens / evaluated * 100) : null;
    }
    function bandFor(percentage) { return percentage === null ? "is-neutral" : percentage >= 70 ? "is-good" : percentage >= 50 ? "is-medium" : "is-low"; }
    function inSelectedPeriod(entries) {
        const period = readView();
        if (period === "all") return entries;
        const cutoff = Date.now() - Number(period) * 60 * 60 * 1000;
        return entries.filter(item => Number(item.createdAt) >= cutoff);
    }
    function buildDailyChart(entries) {
        if (!dailyChart || !dailyChartEmpty) return;
        const daily = new Map();
        entries.forEach(entry => {
            if (entry.feedback !== "green" && entry.feedback !== "red") return;
            const day = localDay(entry.evaluatedAt || entry.createdAt);
            const bucket = daily.get(day) || { green: 0, red: 0 };
            bucket[entry.feedback] += 1;
            daily.set(day, bucket);
        });
        const points = [...daily.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, bucket]) => ({ day, pct: Math.round(bucket.green / (bucket.green + bucket.red) * 100), count: bucket.green + bucket.red }));
        if (!points.length) { dailyChart.replaceChildren(); dailyChart.hidden = true; dailyChartEmpty.hidden = false; return; }
        dailyChart.hidden = false;
        dailyChartEmpty.hidden = true;
        const width = 900, height = 230, left = 48, right = 16, top = 18, bottom = 36;
        const innerW = width - left - right, innerH = height - top - bottom;
        const coords = points.map((point, index) => ({ ...point, x: points.length === 1 ? left + innerW / 2 : left + index * innerW / (points.length - 1), y: top + (100 - point.pct) * innerH / 100 }));
        const path = coords.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
        const circles = coords.map(point => `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="3.5"><title>${escapeHTML(formatDate(new Date(`${point.day}T12:00:00`).getTime(), false))}: ${point.pct}% (${point.count} avaliações)</title></circle>`).join("");
        const firstLabel = escapeHTML(formatDate(new Date(`${points[0].day}T12:00:00`).getTime(), false));
        const lastLabel = escapeHTML(formatDate(new Date(`${points[points.length - 1].day}T12:00:00`).getTime(), false));
        dailyChart.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Aproveitamento diário global, ${points.length} dias com avaliações, de ${firstLabel} a ${lastLabel}"><line x1="${left}" y1="${top}" x2="${width - right}" y2="${top}"/><line x1="${left}" y1="${top + innerH / 2}" x2="${width - right}" y2="${top + innerH / 2}"/><line x1="${left}" y1="${top + innerH}" x2="${width - right}" y2="${top + innerH}"/><text x="4" y="${top + 4}">100%</text><text x="13" y="${top + innerH / 2 + 4}">50%</text><text x="25" y="${top + innerH + 4}">0%</text><path class="goplay-entry-history__chart-line" d="${path}"/>${circles}<text x="${left}" y="${height - 8}">${firstLabel}</text><text x="${width - right}" y="${height - 8}" text-anchor="end">${lastLabel}</text></svg>`;
    }
    function scheduleMidnight() {
        clearTimeout(midnightTimer);
        const now = new Date();
        const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime();
        midnightTimer = window.setTimeout(() => { render(); scheduleMidnight(); }, Math.max(1000, next - Date.now()));
    }
    function sessionStatsMarkup(sessions, entries) {
        if (!sessions.length) return "<p class=\"goplay-entry-history__session-empty\">Nenhuma sessão iniciada ainda. Inicie uma sessão para acompanhar as próximas entradas.</p>";
        return `<div class="goplay-entry-history__session-list">${[...sessions].sort((a, b) => Number(b.number) - Number(a.number)).map(session => {
            const items = entries.filter(entry => entry.sessionId === session.id);
            const pct = rate(items);
            const current = activeSessionId() === session.id;
            return `<article class="goplay-entry-history__session-card${current ? " is-active" : ""}"><div><strong>${escapeHTML(sessionTitle(session))}${current ? " · ATIVA" : ""}</strong><small>${escapeHTML(formatDate(session.startedAt))}${session.endedAt ? ` — encerrada ${escapeHTML(formatDate(session.endedAt))}` : " — em andamento"}</small></div><span>${items.length} entradas · ${items.filter(e => e.feedback === "green").length} GREEN · ${items.filter(e => e.feedback === "red").length} RED · ${pct === null ? "—" : `${pct}%`}</span></article>`;
        }).join("")}</div>`;
    }
    function isRated(entry) { return entry.feedback === "green" || entry.feedback === "red"; }
    function galeGroup(entry) {
        const value = String(entry?.gale || "").trim().toUpperCase().replace(/^ATÉ\s+/, "");
        if (["SEM GALE", "SEMGALE", "NO GALE"].includes(value)) return "none";
        if (value === "G1") return "G1";
        if (value === "G2") return "G2";
        return null;
    }
    function summarize(entries) {
        const evaluated = entries.filter(isRated);
        const greens = evaluated.filter(entry => entry.feedback === "green").length;
        const reds = evaluated.length - greens;
        return { greens, reds, total: evaluated.length, percentage: evaluated.length ? Math.round(greens / evaluated.length * 100) : null };
    }
    function compareGales(entries) {
        return GALE_GROUPS.map(group => {
            const groupEntries = entries.filter(entry => isRated(entry) && galeGroup(entry) === group.id);
            return { ...group, ...summarize(groupEntries) };
        });
    }
    function formatPercent(value) { return value === null ? "—" : `${value}%`; }
    function comparisonCardMarkup({ title, icon = "", tag, entries, best = false, tone = "" }) {
        const stats = summarize(entries);
        const galeStats = compareGales(entries);
        const testedGales = galeStats.filter(item => item.total >= MIN_COMPARISON_SAMPLE);
        const bestGaleRate = testedGales.length ? Math.max(...testedGales.map(item => item.percentage)) : null;
        const logo = icon ? `<img src="${escapeHTML(icon)}" alt="" aria-hidden="true">` : "";
        const galeMarkup = galeStats.map(item => {
            const isTop = bestGaleRate !== null && item.total >= MIN_COMPARISON_SAMPLE && item.percentage === bestGaleRate;
            return `<div class="goplay-entry-history__gale-metric${isTop ? " is-best" : ""}"><span>${escapeHTML(item.label)}</span><strong>${formatPercent(item.percentage)}</strong><small>GREEN ${item.greens} · RED ${item.reds} · n=${item.total}</small></div>`;
        }).join("");
        return `<article class="goplay-entry-history__compare-card${best ? " is-best" : ""}${tone ? ` ${tone}` : ""}"><header><div class="goplay-entry-history__compare-title">${logo}<strong>${escapeHTML(title)}</strong></div><span class="goplay-entry-history__compare-tag">${escapeHTML(tag)}</span></header>${best ? `<span class="goplay-entry-history__leader-tag">MELHOR AMOSTRA ATUAL</span>` : ""}<div class="goplay-entry-history__compare-main"><strong>${formatPercent(stats.percentage)}</strong><span>APROVEITAMENTO</span></div><div class="goplay-entry-history__compare-counts"><span>GREEN <b>${stats.greens}</b></span><span>RED <b>${stats.reds}</b></span><span>AVALIADAS <b>${stats.total}</b></span></div><div class="goplay-entry-history__gale-heading">APROVEITAMENTO POR GALE</div><div class="goplay-entry-history__gale-grid">${galeMarkup}</div></article>`;
    }
    function renderComparison(entries, selectedSession, sessions) {
        if (!comparisonGrid) return;
        const individualGroups = MODEL_CATALOG.map(model => {
            const ownEntries = entries.filter(entry => {
                if (entry.comparisonSchemaVersion !== COMPARISON_SCHEMA_VERSION || entry.analysisScope !== "individual") return false;
                const result = entry.modelResults?.[model.id];
                return Array.isArray(entry.modelIds) && entry.modelIds.length === 1 && entry.modelIds[0] === model.id && result && isRated(result);
            }).map(entry => ({ ...entry, feedback: entry.modelResults[model.id].feedback, gale: entry.modelResults[model.id].gale ?? entry.gale }));
            return { ...model, entries: ownEntries, stats: summarize(ownEntries) };
        });
        const eligible = individualGroups.filter(model => model.stats.total >= MIN_COMPARISON_SAMPLE);
        const bestRate = eligible.length ? Math.max(...eligible.map(model => model.stats.percentage)) : null;
        const bestIds = bestRate === null ? [] : eligible.filter(model => model.stats.percentage === bestRate).map(model => model.id);
        const ensembleEntries = entries.filter(entry => entry.comparisonSchemaVersion === COMPARISON_SCHEMA_VERSION && entry.analysisScope === "ensemble" && Array.isArray(entry.modelIds) && entry.modelIds.length > 1 && isRated(entry));
        const legacyEntries = entries.filter(entry => !entry.comparisonSchemaVersion);
        const scopeText = selectedSession === "all" ? "Todas as sessões" : selectedSession === "none" ? "Entradas sem sessão" : sessionTitle(sessions.find(item => item.id === selectedSession) || { number: "—" });
        const periodText = readView() === "all" ? "todo o histórico" : `últimas ${readView()} horas`;
        if (comparisonSummary) comparisonSummary.textContent = `Visão atual: ${scopeText} · ${periodText}. Para comparar uma sessão, selecione-a no filtro “Resumo e entradas” acima.`;
        if (comparisonLeader) comparisonLeader.textContent = bestRate === null
            ? `Ainda não há pelo menos ${MIN_COMPARISON_SAMPLE} avaliações em uma IA individual para indicar uma líder com amostra mínima. Os percentuais e quantidades continuam visíveis abaixo.`
            : `Maior aproveitamento individual com pelo menos ${MIN_COMPARISON_SAMPLE} avaliações: ${bestIds.map(id => MODEL_CATALOG.find(model => model.id === id)?.name).filter(Boolean).join(" / ")} · ${bestRate}%.`;
        const cards = individualGroups.map(model => comparisonCardMarkup({
            title: model.name,
            icon: model.icon,
            tag: "IA INDIVIDUAL",
            entries: model.entries,
            best: bestIds.includes(model.id),
            tone: "is-model"
        }));
        cards.push(comparisonCardMarkup({ title: "Todas as IAs", tag: "CONJUNTO", entries: ensembleEntries, tone: "is-ensemble" }));
        cards.push(comparisonCardMarkup({ title: "Total GO PLAY", tag: "GERAL · INCLUI LEGADO", entries, tone: "is-total" }));
        cards.push(comparisonCardMarkup({ title: "Histórico anterior", tag: `LEGADO · ${legacyEntries.length} ENTRADAS`, entries: legacyEntries, tone: "is-legacy" }));
        comparisonGrid.innerHTML = cards.join("");
    }
    function render() {
        if (!list) return;
        const allEntries = readArchive();
        const sessions = readSessions();
        const selectedSession = sessionSelect?.value || "all";
        let entries = inSelectedPeriod(allEntries);
        if (selectedSession === "none") entries = entries.filter(item => !item.sessionId);
        else if (selectedSession !== "all") entries = entries.filter(item => item.sessionId === selectedSession);
        const greens = entries.filter(item => item.feedback === "green").length;
        const reds = entries.filter(item => item.feedback === "red").length;
        const percentage = rate(entries);
        const efficiencyBand = bandFor(percentage);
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
        const byId = new Map(sessions.map(item => [item.id, item]));
        const sessionId = activeSessionId();
        const active = sessions.find(item => item.id === sessionId && !item.endedAt);
        if (sessionButton) sessionButton.textContent = active ? "ENCERRAR SESSÃO" : "INICIAR SESSÃO";
        if (sessionState) sessionState.textContent = active ? `${sessionTitle(active)} iniciada em ${formatDate(active.startedAt)}.` : "Nenhuma sessão está ativa. Entradas novas ficarão em “Sem sessão”.";
        if (sessionSelect) {
            const desired = sessionSelect.value || "all";
            sessionSelect.replaceChildren(new Option("Todas as entradas", "all"), new Option("Sem sessão", "none"));
            [...sessions].sort((a, b) => Number(b.number) - Number(a.number)).forEach(item => sessionSelect.add(new Option(`${sessionTitle(item)}${item.endedAt ? " · encerrada" : " · ativa"}`, item.id)));
            sessionSelect.value = [...sessionSelect.options].some(option => option.value === desired) ? desired : "all";
        }
        const kept = new Set(entries.map(item => item.id));
        [...selectedIds].forEach(id => { if (!kept.has(id)) selectedIds.delete(id); });
        if (selectedCount) selectedCount.textContent = `${selectedIds.size} selecionada${selectedIds.size === 1 ? "" : "s"}`;
        if (selectVisible) {
            selectVisible.checked = entries.length > 0 && entries.every(item => selectedIds.has(item.id));
            selectVisible.indeterminate = selectedIds.size > 0 && !selectVisible.checked;
        }
        if (empty) { empty.hidden = entries.length > 0; empty.textContent = allEntries.length ? "Nenhuma entrada corresponde aos filtros escolhidos." : "Nenhuma entrada registrada ainda."; }
        list.replaceChildren();
        entries.sort((a, b) => Number(b.createdAt) - Number(a.createdAt)).forEach(entry => {
            const feedback = entry.feedback;
            const status = feedback === "green" ? "GREEN" : feedback === "red" ? "RED" : entry.status === "NÃO CONCLUÍDA" ? "NÃO CONCLUÍDA" : entry.status === "ANALISANDO" ? "ANALISANDO" : "AGUARDANDO";
            const statusClass = feedback === "green" ? "is-green" : feedback === "red" ? "is-red" : entry.status === "NÃO CONCLUÍDA" ? "is-incomplete" : "is-pending";
            const models = Array.isArray(entry.models) && entry.models.length ? entry.models.join(" · ") : "IA";
            const session = byId.get(entry.sessionId);
            const card = document.createElement("article");
            card.className = "goplay-entry-history__item";
            const prediction = entry.prediction ? `<p class="goplay-entry-history__prediction">${escapeHTML(entry.prediction)}</p>` : "";
            const gale = entry.gale ? `<span class="goplay-entry-history__gale">${escapeHTML(entry.gale)}</span>` : "";
            card.innerHTML = `<div class="goplay-entry-history__item-head"><div><strong>${escapeHTML(entry.mode === "football" ? "FOOTBALL" : "MEGA SIC BAC")}</strong><span>${escapeHTML(models)}</span></div><b class="goplay-entry-history__status ${statusClass}">${escapeHTML(status)}</b></div>${prediction}<div class="goplay-entry-history__item-foot"><time datetime="${new Date(Number(entry.createdAt)).toISOString()}">${escapeHTML(formatDate(entry.createdAt))}</time>${gale}<span class="goplay-entry-history__session-tag">${escapeHTML(session ? sessionTitle(session) : "Sem sessão")}</span></div><label class="goplay-entry-history__select"><input type="checkbox" data-entry-select="${escapeHTML(entry.id)}" ${selectedIds.has(entry.id) ? "checked" : ""}><span>Selecionar para excluir</span></label>`;
            list.append(card);
        });
        const sessionsContainer = document.getElementById("goplayEntryHistorySessions");
        if (sessionsContainer) sessionsContainer.innerHTML = sessionStatsMarkup(sessions, allEntries);
        renderComparison(entries, selectedSession, sessions);
        const threshold = readThreshold();
        if (thresholdInput && thresholdInput.value !== String(threshold)) thresholdInput.value = String(threshold);
        if (thresholdHelp) thresholdHelp.textContent = `Avisar quando a sessão atingir ${threshold}% ou menos, após pelo menos ${MIN_SESSION_RESULTS} resultados GREEN/RED. O aviso recomenda uma pausa, mas não bloqueia novas entradas.`;
        buildDailyChart(allEntries);
        scheduleMidnight();
    }
    function updateEntry(id, transform) {
        if (!id) return false;
        const entries = readArchive();
        const index = entries.findIndex(entry => entry.id === id);
        if (index < 0) return false;
        const updated = transform({ ...entries[index] });
        if (!updated) return false;
        entries[index] = updated;
        return writeEntries(entries);
    }
    function checkSessionLimit(sessionId) {
        const sessions = readSessions();
        const session = sessions.find(item => item.id === sessionId);
        if (!session || session.thresholdAlerted) return;
        const entries = readArchive().filter(item => item.sessionId === sessionId);
        const evaluated = evaluatedCount(entries), percentage = rate(entries), threshold = readThreshold();
        if (evaluated < MIN_SESSION_RESULTS || percentage === null || percentage > threshold) return;
        session.thresholdAlerted = true;
        if (writeSessions(sessions)) showNotice(`${sessionTitle(session)} chegou a ${percentage}% de aproveitamento após ${evaluated} resultados. Recomendamos voltar mais tarde. O aviso é informativo; novas entradas continuam disponíveis.`, "warning");
    }
    const api = {
        create(details = {}) {
            const now = Date.now();
            const active = activeSessionId();
            const session = readSessions().find(item => item.id === active && !item.endedAt);
            const modelIds = Array.isArray(details.modelIds) ? details.modelIds.map(String) : [];
            const analysisScope = modelIds.length === 1 ? "individual" : modelIds.length > 1 ? "ensemble" : "unattributed";
            const entry = { id: idForEntry(), createdAt: now, expiresAt: now + 72 * 60 * 60 * 1000, mode: details.mode === "football" ? "football" : "mega", modelIds, models: Array.isArray(details.models) ? details.models.map(String) : [], comparisonSchemaVersion: COMPARISON_SCHEMA_VERSION, analysisScope, modelResults: {}, status: "ANALISANDO", prediction: "", gale: "", feedback: "pending", sessionId: session ? session.id : null };
            writeEntries([...readArchive(), entry]);
            return entry.id;
        },
        complete(id, details = {}) {
            return updateEntry(id, entry => {
                const prediction = String(details.prediction || "");
                const gale = String(details.gale || "").trim().toUpperCase();
                const updated = { ...entry, status: "AGUARDANDO", prediction, gale };
                if (entry.comparisonSchemaVersion === COMPARISON_SCHEMA_VERSION && entry.analysisScope === "individual" && entry.modelIds?.length === 1) {
                    updated.modelPredictions = { [entry.modelIds[0]]: { prediction, gale } };
                }
                return updated;
            });
        },
        rate(id, feedback) {
            if (feedback !== "green" && feedback !== "red") return false;
            const ok = updateEntry(id, entry => {
                if (entry.feedback !== "pending") return null;
                const evaluatedAt = Date.now();
                const updated = { ...entry, status: feedback.toUpperCase(), feedback, evaluatedAt };
                if (entry.comparisonSchemaVersion === COMPARISON_SCHEMA_VERSION && entry.analysisScope === "individual" && entry.modelIds?.length === 1) {
                    const modelId = entry.modelIds[0];
                    updated.modelResults = { ...(entry.modelResults || {}), [modelId]: { feedback, gale: entry.gale || "", evaluatedAt } };
                }
                return updated;
            });
            if (ok) { const entry = readArchive().find(item => item.id === id); if (entry?.sessionId) checkSessionLimit(entry.sessionId); }
            return ok;
        },
        interrupt(id) { return updateEntry(id, entry => ({ ...entry, status: "NÃO CONCLUÍDA", feedback: "incomplete" })); },
        startSession() {
            if (activeSessionId()) return { ok: false, reason: "active" };
            const sessions = readSessions();
            const session = { id: idForSession(), number: sessions.reduce((max, item) => Math.max(max, Number(item.number) || 0), 0) + 1, startedAt: Date.now(), endedAt: null, thresholdAlerted: false };
            if (!writeSessions([...sessions, session]) || !setActiveSession(session.id)) return { ok: false, reason: "storage" };
            render(); return { ok: true, session };
        },
        endSession() {
            const id = activeSessionId(); if (!id) return { ok: false, reason: "inactive" };
            const sessions = readSessions(); const session = sessions.find(item => item.id === id && !item.endedAt);
            if (!session) { setActiveSession(null); render(); return { ok: false, reason: "inactive" }; }
            session.endedAt = Date.now();
            if (!writeSessions(sessions) || !setActiveSession(null)) return { ok: false, reason: "storage" };
            render(); return { ok: true, session };
        },
        setThreshold(value) {
            const threshold = Number(value); if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) return false;
            try { localStorage.setItem(THRESHOLD_KEY, String(threshold)); } catch (_) { showNotice("Não foi possível salvar esse limite no dispositivo.", "error"); return false; }
            render();
            const active = activeSessionId(); if (active) checkSessionLimit(active);
            return true;
        },
        deleteEntries(ids) {
            const remove = new Set(Array.isArray(ids) ? ids : []);
            if (!remove.size) return false;
            return writeEntries(readArchive().filter(entry => !remove.has(entry.id)));
        },
        clearAll() {
            if (!writeEntries([]) || !writeSessions([]) || !setActiveSession(null)) return false;
            try { localStorage.removeItem(HISTORY_KEY); } catch (_) { /* arquivo v2 já está vazio */ }
            selectedIds.clear(); render(); return true;
        }
    };
    window.GOPlayEntryHistory = api;

    function requestDelete(kind) {
        if (!confirmBox || !confirmText) return;
        confirmBox.dataset.kind = kind;
        confirmText.textContent = kind === "all" ? "Isso excluirá todas as entradas e sessões deste dispositivo, inclusive a sessão ativa. Esta ação não pode ser desfeita." : `Excluir ${selectedIds.size} entrada(s) selecionada(s)? As sessões permanecem registradas. Esta ação não pode ser desfeita.`;
        confirmBox.hidden = false;
        clearNotice();
        document.getElementById("goplayEntryHistoryConfirmDelete")?.focus();
    }
    function initializeUI() {
        list = document.getElementById("goplayEntryHistoryList");
        if (!list) return;
        empty = document.getElementById("goplayEntryHistoryEmpty");
        totalCount = document.getElementById("goplayEntryHistoryTotal");
        greenCount = document.getElementById("goplayEntryHistoryGreen");
        redCount = document.getElementById("goplayEntryHistoryRed");
        efficiencyCard = document.getElementById("goplayEntryHistoryEfficiency");
        efficiencyValue = document.getElementById("goplayEntryHistoryRate");
        efficiencyLabel = document.getElementById("goplayEntryHistoryEfficiencyLabel");
        viewSelect = document.getElementById("goplayEntryHistoryRetention");
        sessionSelect = document.getElementById("goplayEntryHistorySessionFilter");
        sessionButton = document.getElementById("goplayEntryHistorySessionToggle");
        sessionState = document.getElementById("goplayEntryHistorySessionState");
        notice = document.getElementById("goplayEntryHistoryNotice");
        confirmBox = document.getElementById("goplayEntryHistoryConfirm");
        confirmText = document.getElementById("goplayEntryHistoryConfirmText");
        selectedCount = document.getElementById("goplayEntryHistorySelectedCount");
        thresholdInput = document.getElementById("goplayEntryHistoryThreshold");
        thresholdHelp = document.getElementById("goplayEntryHistoryThresholdHelp");
        dailyChart = document.getElementById("goplayEntryHistoryChart");
        dailyChartEmpty = document.getElementById("goplayEntryHistoryChartEmpty");
        selectVisible = document.getElementById("goplayEntryHistorySelectVisible");
        comparisonGrid = document.getElementById("goplayEntryHistoryComparisonGrid");
        comparisonSummary = document.getElementById("goplayEntryHistoryComparisonSummary");
        comparisonLeader = document.getElementById("goplayEntryHistoryComparisonLeader");
        // Migra os registros ainda existentes no esquema v1 para o arquivo permanente local.
        const currentArchive = safeParse(ARCHIVE_KEY, null);
        if (!Array.isArray(currentArchive)) {
            const legacy = safeParse(HISTORY_KEY, []);
            try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(Array.isArray(legacy) ? legacy.filter(validEntry).map(entry => ({ ...entry, sessionId: entry.sessionId || null })) : [])); }
            catch (_) { showNotice("Não foi possível migrar o histórico para armazenamento de longo prazo. Libere espaço no navegador.", "error"); }
        }
        if (viewSelect) { viewSelect.value = readView(); viewSelect.addEventListener("change", () => { try { localStorage.setItem(RETENTION_KEY, VIEW_OPTIONS.includes(viewSelect.value) ? viewSelect.value : "all"); } catch (_) { /* filtro em memória */ } render(); }); }
        if (sessionSelect) sessionSelect.addEventListener("change", render);
        if (sessionButton) sessionButton.addEventListener("click", () => {
            const result = activeSessionId() ? api.endSession() : api.startSession();
            if (result.ok) showNotice(result.session ? `${sessionTitle(result.session)} ${result.session.endedAt ? "encerrada" : "iniciada"}.` : "Sessão atualizada.");
            else showNotice(result.reason === "active" ? "Já existe uma sessão ativa. Encerre-a antes de iniciar outra." : result.reason === "inactive" ? "Não há uma sessão ativa para encerrar." : "Não foi possível atualizar a sessão.", "warning");
        });
        if (thresholdInput) thresholdInput.addEventListener("change", () => { if (!api.setThreshold(thresholdInput.value)) thresholdInput.value = String(readThreshold()); });
        list.addEventListener("change", event => {
            const input = event.target.closest("[data-entry-select]"); if (!input) return;
            if (input.checked) selectedIds.add(input.dataset.entrySelect); else selectedIds.delete(input.dataset.entrySelect);
            render();
        });
        selectVisible?.addEventListener("change", () => {
            const sessionValue = sessionSelect?.value || "all";
            let visible = inSelectedPeriod(readArchive());
            if (sessionValue === "none") visible = visible.filter(item => !item.sessionId);
            else if (sessionValue !== "all") visible = visible.filter(item => item.sessionId === sessionValue);
            visible.forEach(item => selectVisible.checked ? selectedIds.add(item.id) : selectedIds.delete(item.id));
            render();
        });
        document.getElementById("goplayEntryHistoryDeleteSelected")?.addEventListener("click", () => selectedIds.size ? requestDelete("selected") : showNotice("Selecione uma ou mais entradas para excluir.", "info"));
        document.getElementById("goplayEntryHistoryClearAll")?.addEventListener("click", () => requestDelete("all"));
        document.getElementById("goplayEntryHistoryConfirmDelete")?.addEventListener("click", () => {
            const kind = confirmBox.dataset.kind;
            const ok = kind === "all" ? api.clearAll() : api.deleteEntries([...selectedIds]);
            confirmBox.hidden = true;
            if (ok) { selectedIds.clear(); showNotice(kind === "all" ? "Todo o histórico e as sessões foram excluídos deste dispositivo." : "As entradas selecionadas foram excluídas."); }
            else showNotice("Não foi possível concluir a exclusão.", "error");
            render();
        });
        document.getElementById("goplayEntryHistoryCancelDelete")?.addEventListener("click", () => { confirmBox.hidden = true; });
        document.getElementById("goplayEntryHistoryDismissNotice")?.addEventListener("click", clearNotice);
        render();
    }
    window.addEventListener("storage", event => {
        if ([HISTORY_KEY, ARCHIVE_KEY, SESSIONS_KEY, SESSION_STATE_KEY, RETENTION_KEY, THRESHOLD_KEY].includes(event.key)) render();
    });
    window.addEventListener("pageshow", render);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") render(); });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initializeUI, { once: true });
    else initializeUI();
})();
