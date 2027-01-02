"use strict";

(() => {
    const MODELOS_LIBERADOS = new Set(["gpt", "deepseek", "claude", "gemini", "all"]);
    const MAX_SENSORES = 30;
    const DURACAO_RETORNO_GALE = Object.freeze({ "SEM GALE": 25_000, G1: 25_000, G2: 25_000 });
    const LIMITE_RESULTADO_MS = 35_000;
    const DURACAO_CARREGAMENTO_TESTE = 10_000;
    const BLOQUEIO_IA = 150_000;
    const SEM_COOLDOWN_IA = true;
    const PENDING_ANALYSIS_KEY = "goplay_mm_v3_pending_analysis";
    const PAUSED_COOLDOWNS_KEY = "goplay_mm_v3_paused_cooldowns";
    const PAUSED_RESULT_KEY = "goplay_mm_v3_paused_result";
    const MOTION_REDUZIDO = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const $ = (selector, root = document) => root.querySelector(selector);
    const MASTER_AUDIO_MUTE_KEY = "goplay_master_audio_muted";
    const AI_AUDIO_MUTE_KEY = "goplay_ai_audio_muted";
    const AI_VOICE_MUTE_KEY = "goplay_ai_voice_muted";
    function readAudioMutePreference(key) {
        try { return localStorage.getItem(key) === "true"; }
        catch (_) { return false; }
    }

    const elements = {
        host: $("#analysisFrame"),
        platformGateStatus: $("#platformGateStatus"),
        generate: $("#generateButton"),
        close: $("#closeModule"),
        mute: $("#muteButton"),
        voice: $("#voiceToggle"),
        scanner: $("#scannerPanel"),
        grid: $("#historyGrid"),
        scannerCount: $("#scannerCount"),
        result: $("#resultPanel"),
        outcomeGrid: $("#outcomeGrid"),
        empty: $("#emptyHistory"),
        primary: $("#outcomePrimary"),
        secondary: $("#outcomeSecondary"),
        primaryLabel: $("#outcomePrimaryLabel"),
        secondaryLabel: $("#outcomeSecondaryLabel"),
        primaryValue: $("#outcomePrimaryValue"),
        secondaryValue: $("#outcomeSecondaryValue")
    };
    if (!elements.host || !elements.generate || !elements.grid) return;

    const models = [
        { id: "deepseek", name: "V4-Pro", icon: "../img/deepseek.webp" },
        { id: "gpt", name: "GPT-6.1", icon: "../img/gpt.webp" },
        { id: "claude", name: "Opus 5.5", icon: "../img/claude.webp" },
        { id: "gemini", name: "4 Argon", icon: "../img/gemini.webp?v=2" }
    ];
    const hostContext = getHostContext();
    const cooldownMemory = {};
    const cooldownStartMemory = {};
    let selectedStages = [];
    let analysisMode = getGameMode();
    let running = false;
    let resultActive = false;
    let activeResultFeedback = null;
    let activeHistoryEntryId = null;
    let activeSnapshotKeys = null;
    let greenFeedbackAudio = null;
    let claudePreviewCompleted = false;
    let masterAudioMuted = readAudioMutePreference(MASTER_AUDIO_MUTE_KEY);
    let aiAudioMuted = readAudioMutePreference(AI_AUDIO_MUTE_KEY);
    let aiVoiceMuted = readAudioMutePreference(AI_VOICE_MUTE_KEY);
    let audioUnlocked = false;
    let cooldownInterval = null;
    let cooldownAnimationFrame = null;
    let resetTimeout = null;
    let resultTimerInterval = null;
    let resetDeadline = 0;
    let analysisDeadline = 0;
    let activeResultDuration = 0;
    let pausedResultRemainingMs = 0;
    let resultTimerPaused = false;
    let scanTimeouts = [];
    let timelineTimeouts = [];
    let analysisResults = null;
    function getHostContext() {
        try {
            const parentWindow = window.parent !== window ? window.parent : null;
            const parentDocument = parentWindow?.document || null;
            return { window: parentWindow, document: parentDocument, widget: parentDocument?.querySelector(".certeira-widget") || null };
        } catch (_) {
            return { window: null, document: null, widget: null };
        }
    }

    function isPlatformNavigationReady() {
        if (!hostContext.widget) return true;
        try {
            const navigation = hostContext.window?.GOPlayNavigation;
            return typeof navigation?.isReady === "function" && navigation.isReady();
        } catch (_) {
            return false;
        }
    }

    function getGameMode() {
        try { return hostContext.document?.documentElement.dataset.gameMode === "football" ? "football" : "mega"; }
        catch (_) { return "mega"; }
    }

    function syncHostModelIcon(modelId) {
        const icon = hostContext.widget?.querySelector(".certeira-icon-img");
        if (!icon) return;
        const model = models.find(item => item.id === modelId);
        const fallback = models.find(item => item.id === "gemini");
        const source = model?.icon || fallback.icon;
        try {
            icon.src = new URL(source, window.location.href).href;
        } catch (_) {
            icon.src = source;
        }
        icon.alt = model?.name || fallback.name;
    }

    function syncScannerResultIdentity(model) {
        if (!model) return;
        const icon = document.getElementById("gptScanModelIcon");
        const label = document.getElementById("gptScanResultBrand");
        if (icon) {
            icon.src = model.icon;
            icon.alt = `Ícone do ${model.name}`;
        }
        if (label) label.textContent = model.id === "gpt" ? "CHATGPT" : model.id.toUpperCase();
    }

    function keyFor(_mode, modelId) {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        return keys ? `goplay_mm_v3_${modelId}_cooldown__user__${keys.userId}` : null;
    }

    function startKeyFor(mode, modelId) {
        const key = keyFor(mode, modelId);
        return key ? `${key}_started_at` : null;
    }

    function readTime(key) {
        if (!key) return 0;
        try { return Number(localStorage.getItem(key)) || 0; }
        catch (_) { return 0; }
    }

    function writeCooldown(mode, modelId, startedAt, endsAt) {
        cooldownStartMemory[modelId] = startedAt;
        cooldownMemory[modelId] = endsAt;
        const endKey = keyFor(mode, modelId);
        const startKey = startKeyFor(mode, modelId);
        if (!endKey || !startKey) return;
        try {
            localStorage.setItem(endKey, String(endsAt));
            localStorage.setItem(startKey, String(startedAt));
        } catch (_) { /* A memória mantém o progresso durante esta sessão. */ }
    }

    function userScopedStorageKey(baseKey) {
        try { return hostContext.window?.GOPlayEntryHistory?.getUserStorageKey?.(baseKey) || null; }
        catch (_) { return null; }
    }

    function pendingAnalysisStorageKey() {
        return userScopedStorageKey(PENDING_ANALYSIS_KEY);
    }

    function snapshotKeysFromPendingKey(pendingKey) {
        const prefix = `${PENDING_ANALYSIS_KEY}__user__`;
        if (typeof pendingKey !== "string" || !pendingKey.startsWith(prefix)) return null;
        const userId = pendingKey.slice(prefix.length);
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) return null;
        const suffix = `__user__${userId}`;
        return {
            userId,
            pending: `${PENDING_ANALYSIS_KEY}${suffix}`,
            result: `${PAUSED_RESULT_KEY}${suffix}`,
            cooldowns: `${PAUSED_COOLDOWNS_KEY}${suffix}`
        };
    }

    function currentSnapshotKeys() {
        return snapshotKeysFromPendingKey(pendingAnalysisStorageKey());
    }

    activeSnapshotKeys = currentSnapshotKeys();

    function savePendingAnalysis(mode, stages, historyEntryId) {
        const key = activeSnapshotKeys?.pending || pendingAnalysisStorageKey();
        if (!key) return;
        try {
            localStorage.setItem(key, JSON.stringify({
                mode,
                modelIds: stages.map(model => model.id),
                historyEntryId,
                savedAt: Date.now()
            }));
        } catch (_) { /* A análise continua mesmo se o armazenamento estiver indisponível. */ }
    }

    function clearPendingAnalysis() {
        const key = activeSnapshotKeys?.pending || pendingAnalysisStorageKey();
        if (!key) return;
        try { localStorage.removeItem(key); }
        catch (_) { /* A análise e o cooldown continuam válidos em memória. */ }
    }

    function recoverPendingAnalysis() {
        const key = pendingAnalysisStorageKey();
        if (!key) return false;
        activeSnapshotKeys = snapshotKeysFromPendingKey(key);
        if (!activeSnapshotKeys) return false;
        let pending;
        try { pending = JSON.parse(localStorage.getItem(key) || "null"); }
        catch (_) { clearPendingAnalysis(); return false; }
        if (!pending || !Array.isArray(pending.modelIds)) return false;

        const stages = models.filter(model => pending.modelIds.includes(model.id));
        if (!stages.length) { clearPendingAnalysis(); return false; }
        const mode = pending.mode === "football" ? "football" : "mega";
        try { hostContext.window?.GOPlayEntryHistory?.interrupt(pending.historyEntryId); }
        catch (_) { /* Uma tentativa interrompida não bloqueia a recuperação do scanner. */ }
        const stagesWithoutCooldown = stages.filter(model => !isModelLocked(model.id, mode));
        if (stagesWithoutCooldown.length) startModelCooldowns(stagesWithoutCooldown, mode, Date.now());
        clearPendingAnalysis();
        return true;
    }

    function getModelEnd(mode, modelId) {
        let endsAt = cooldownMemory[modelId] || readTime(keyFor(mode, modelId));
        if (!endsAt) return 0;
        let startedAt = cooldownStartMemory[modelId] || readTime(startKeyFor(mode, modelId));
        if (startedAt) {
            cooldownMemory[modelId] = endsAt;
            cooldownStartMemory[modelId] = startedAt;
            return endsAt;
        }
        const now = Date.now();
        endsAt = Math.min(endsAt, now + BLOQUEIO_IA);
        writeCooldown(mode, modelId, endsAt - BLOQUEIO_IA, endsAt);
        return endsAt;
    }

    function getModelStart(mode, modelId) {
        getModelEnd(mode, modelId);
        return Math.max(readTime(startKeyFor(mode, modelId)), cooldownStartMemory[modelId] || 0);
    }

    function isModelLocked(modelId, mode = getGameMode()) {
        if (SEM_COOLDOWN_IA) return false;
        if (modelId === "all") return !allModelsAvailable(mode);
        return Date.now() < getModelEnd(mode, modelId);
    }

    function anyModelAvailable(mode = getGameMode()) {
        return models.some(model => !isModelLocked(model.id, mode));
    }

    function allModelsAvailable(mode = getGameMode()) {
        return models.every(model => !isModelLocked(model.id, mode));
    }

    // O som de cada scanner é controlado por scanner-v2.js.
    function unlockAudio() { audioUnlocked = true; }

    function stopScanner() {
        elements.grid.dispatchEvent(new CustomEvent("goplay:shared-scanner-stop-audio"));
    }

    function isAudioMuted() {
        return masterAudioMuted || aiAudioMuted;
    }

    function playGreenFeedbackSound() {
        if (isAudioMuted()) return;
        try {
            if (!greenFeedbackAudio) {
                greenFeedbackAudio = new Audio(new URL("audio/green-feedback-cristal.wav", document.baseURI).href);
                greenFeedbackAudio.preload = "auto";
            }
            greenFeedbackAudio.currentTime = 0;
            const playback = greenFeedbackAudio.play();
            if (playback && typeof playback.catch === "function") playback.catch(() => {});
        } catch (_) { /* Falha de áudio não interrompe o feedback nem o fechamento da caixa. */ }
    }

    function saveAudioMutePreference(key, value) {
        try { localStorage.setItem(key, String(value)); }
        catch (_) { /* A preferência continua valendo nesta sessão. */ }
    }

    function syncAudioMuteButtons() {
        elements.grid.dataset.audioMuted = String(isAudioMuted());
        elements.grid.dataset.voiceMuted = String(aiVoiceMuted);
        if (elements.mute) {
            const enabled = !isAudioMuted();
            elements.mute.classList.toggle("is-audio-on", enabled);
            elements.mute.classList.toggle("is-muted", !enabled);
            elements.mute.setAttribute("aria-pressed", String(enabled));
            elements.mute.setAttribute("aria-label", enabled ? "Silenciar som do scanner" : "Ativar som do scanner");
            elements.mute.title = masterAudioMuted && !aiAudioMuted
                ? "O som do scanner está liberado, mas o som geral está desligado."
                : enabled ? "Som do scanner ligado" : "Som do scanner desligado";
        }
        if (elements.voice) {
            const enabled = !aiVoiceMuted;
            elements.voice.classList.toggle("is-audio-on", enabled);
            elements.voice.classList.toggle("is-muted", !enabled);
            elements.voice.setAttribute("aria-pressed", String(enabled));
            elements.voice.setAttribute("aria-label", enabled ? "Desativar voz das IAs" : "Ativar voz das IAs");
            elements.voice.title = enabled ? "Voz das IAs ligada" : "Voz das IAs desligada; som do scanner continua ligado";
        }
    }

    function resumeCurrentAnalysisAudio() {
        if (!running || resultActive || isAudioMuted() || !audioUnlocked) return;
        elements.grid.dispatchEvent(new CustomEvent("goplay:shared-scanner-play-audio"));
    }

    function applyAIAudioMuted(value, persist = true) {
        aiAudioMuted = Boolean(value);
        if (persist) saveAudioMutePreference(AI_AUDIO_MUTE_KEY, aiAudioMuted);
        syncAudioMuteButtons();
        if (isAudioMuted()) stopScanner();
        else resumeCurrentAnalysisAudio();
    }

    function applyMasterAudioMuted(value, persist = true) {
        masterAudioMuted = Boolean(value);
        if (persist) saveAudioMutePreference(MASTER_AUDIO_MUTE_KEY, masterAudioMuted);
        syncAudioMuteButtons();
        if (isAudioMuted()) stopScanner();
        else resumeCurrentAnalysisAudio();
    }

    function toggleMute() {
        applyAIAudioMuted(!aiAudioMuted);
    }

    function applyAIVoiceMuted(value, persist = true) {
        aiVoiceMuted = Boolean(value);
        if (persist) saveAudioMutePreference(AI_VOICE_MUTE_KEY, aiVoiceMuted);
        syncAudioMuteButtons();
        elements.grid.dispatchEvent(new CustomEvent("goplay:voice-setting-changed"));
    }

    function toggleVoice() {
        applyAIVoiceMuted(!aiVoiceMuted);
    }

    function buildScanner() {
        const canvas = document.getElementById("gptParticleCanvas");
        const result = document.getElementById("gptScanResult");
        const controls = document.getElementById("gptScanFeedbackControls");
        const message = document.getElementById("gptScanFeedbackMessage");
        elements.grid.replaceChildren(canvas, result, controls, message);
    }

    function clearTimers() {
        timelineTimeouts.forEach(clearTimeout);
        scanTimeouts.forEach(clearTimeout);
        timelineTimeouts = [];
        scanTimeouts = [];
        clearTimeout(resetTimeout);
        clearInterval(resultTimerInterval);
        resetTimeout = null;
        resultTimerInterval = null;
        resetDeadline = 0;
        analysisDeadline = 0;
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
    }

    function clearPausedResultSnapshot() {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        if (!keys) return;
        try { localStorage.removeItem(keys.result); }
        catch (_) { /* A caixa permanece funcional nesta sessão. */ }
    }

    function readPausedResultSnapshot() {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        if (!keys) return null;
        try {
            const value = JSON.parse(localStorage.getItem(keys.result) || "null");
            return value && value.ownerId === keys.userId && Array.isArray(value.modelIds) ? value : null;
        } catch (_) {
            return null;
        }
    }

    function getPausedResultRemainingMs(snapshot, now = Date.now()) {
        const expiresAt = Number(snapshot?.expiresAt);
        if (!Number.isFinite(expiresAt)) return 0;
        return Math.max(0, Math.min(LIMITE_RESULTADO_MS, Math.ceil(expiresAt - now)));
    }

    function renderResultFeedback() {
        const controls = document.getElementById("gptScanFeedbackControls");
        const message = document.getElementById("gptScanFeedbackMessage");
        const box = document.getElementById("gptScanResult");
        if (!controls || !message) return;
        const hasFeedback = activeResultFeedback === "green" || activeResultFeedback === "red";
        try {
            if (window.parent !== window) {
                window.parent.postMessage(
                    { type: "goplay:volume-pending", pending: Boolean(resultActive && !hasFeedback) },
                    window.location.origin
                );
            }
        } catch (_) { /* A integração nativa é opcional fora do aplicativo Android. */ }
        const greenFeedback = resultActive && activeResultFeedback === "green";
        box?.classList.toggle("has-feedback", resultActive);
        box?.classList.toggle("is-green-feedback", greenFeedback);
        const winnerPercent = box?.querySelector(".gpt-scan-result__winner b");
        if (winnerPercent) {
            if (greenFeedback) winnerPercent.style.setProperty("color", "#71efa6", "important");
            else winnerPercent.style.removeProperty("color");
        }
        controls.hidden = !resultActive || hasFeedback;
        message.hidden = !resultActive || !hasFeedback;
        message.dataset.feedback = hasFeedback ? activeResultFeedback : "";
        message.textContent = !hasFeedback
            ? ""
            : activeResultFeedback === "green"
            ? "✔ GREEN — bateu com a análise."
            : "× LOSS — não bateu com a análise.";
    }

    function persistActiveResultSnapshot(remainingMs) {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const gale = document.getElementById("gptScanResultGale");
        if (!keys || !box || !winner || !secondary) return;
        const hasFeedback = activeResultFeedback === "green" || activeResultFeedback === "red";
        const boundedRemainingMs = hasFeedback
            ? Math.max(0, Math.min(LIMITE_RESULTADO_MS, Math.ceil(Number(remainingMs) || 0)))
            : null;
        const snapshot = {
            ownerId: keys.userId,
            mode: analysisMode,
            modelIds: selectedStages.map(model => model.id),
            historyEntryId: activeHistoryEntryId,
            remainingMs: boundedRemainingMs,
            expiresAt: hasFeedback ? Date.now() + boundedRemainingMs : null,
            durationMs: hasFeedback ? Math.max(0, Math.min(LIMITE_RESULTADO_MS, Number(activeResultDuration) || Number(remainingMs) || 0)) : 0,
            analysisResults,
            claudeVisualTest: selectedStages.length === 1 && selectedStages[0].id === "claude",
            scannerCount: elements.scannerCount?.textContent || "",
            resultClasses: ["is-banca", "is-player", "is-unavailable"].filter(name => box.classList.contains(name)),
            winnerHtml: winner.innerHTML,
            secondaryText: secondary.textContent,
            galeText: gale?.textContent || "",
            galeHidden: gale?.hidden ?? true,
            galeLevel: gale?.dataset.level || "",
            feedback: activeResultFeedback
        };
        try { localStorage.setItem(keys.result, JSON.stringify(snapshot)); }
        catch (_) { /* A caixa segue contando normalmente se o armazenamento estiver indisponível. */ }
    }

    function scheduleActiveResultReset(remainingMs) {
        const delay = Math.max(0, Math.min(LIMITE_RESULTADO_MS, Math.ceil(Number(remainingMs) || 0)));
        if (!delay) {
            resetAnalysisBox();
            return;
        }
        clearTimeout(resetTimeout);
        clearInterval(resultTimerInterval);
        resetDeadline = Date.now() + delay;
        resetTimeout = window.setTimeout(() => {
            resetTimeout = null;
            resetDeadline = 0;
            clearInterval(resultTimerInterval);
            resultTimerInterval = null;
            resultTimerPaused = false;
            pausedResultRemainingMs = 0;
            clearPausedResultSnapshot();
            resetAnalysisBox();
        }, delay);
    }

    function updateResultTimer(remainingMs = Math.max(0, resetDeadline - Date.now())) {
        const timer = document.getElementById("gptScanResultTimer");
        if (!timer) return;
        timer.textContent = "";
        timer.hidden = true;
    }

    function pauseActiveResultTimer() {
        if (!resultActive || resultTimerPaused || resetTimeout === null) return;
        const remainingMs = Math.max(0, Math.ceil(resetDeadline - Date.now()));
        if (!remainingMs) {
            clearTimeout(resetTimeout);
            resetTimeout = null;
            resetDeadline = 0;
            clearPausedResultSnapshot();
            resetAnalysisBox();
            return;
        }
        persistActiveResultSnapshot(remainingMs);
        clearTimeout(resetTimeout);
        resetTimeout = null;
        resetDeadline = 0;
        pausedResultRemainingMs = remainingMs;
        resultTimerPaused = true;
    }

    function resumeActiveResultTimer() {
        if (!resultActive || !resultTimerPaused || document.visibilityState === "hidden") return;
        const snapshot = readPausedResultSnapshot();
        const remainingMs = Math.max(0, Math.min(LIMITE_RESULTADO_MS, Number(snapshot?.remainingMs) || pausedResultRemainingMs));
        clearPausedResultSnapshot();
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
        if (!remainingMs) {
            resetAnalysisBox();
            return;
        }
        scheduleActiveResultReset(remainingMs);
    }

    function restorePausedResult() {
        if (document.visibilityState === "hidden" || resultActive) return false;
        activeSnapshotKeys = currentSnapshotKeys();
        if (!activeSnapshotKeys) return false;
        const snapshot = readPausedResultSnapshot();
        if (!snapshot) return false;
        const stages = models.filter(model => snapshot.modelIds.includes(model.id));
        const hasFeedback = snapshot.feedback === "green" || snapshot.feedback === "red";
        const remainingMs = hasFeedback ? getPausedResultRemainingMs(snapshot) : 0;
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        if (!stages.length || (hasFeedback && !remainingMs) || !box || !winner || !secondary) {
            clearPausedResultSnapshot();
            return false;
        }

        analysisMode = snapshot.mode === "football" ? "football" : "mega";
        selectedStages = stages;
        activeHistoryEntryId = typeof snapshot.historyEntryId === "string" ? snapshot.historyEntryId : null;
        syncScannerResultIdentity(stages[0]);
        analysisResults = snapshot.analysisResults || null;
        activeResultFeedback = hasFeedback ? snapshot.feedback : null;
        running = false;
        resultActive = true;
        claudePreviewCompleted = Boolean(snapshot.claudeVisualTest);
        activeResultDuration = hasFeedback
            ? Math.max(remainingMs, Math.min(LIMITE_RESULTADO_MS, Number(snapshot.durationMs) || remainingMs))
            : 0;
        box.classList.remove("is-banca", "is-player", "is-unavailable");
        (Array.isArray(snapshot.resultClasses) ? snapshot.resultClasses : [])
            .filter(name => ["is-banca", "is-player", "is-unavailable"].includes(name))
            .forEach(name => box.classList.add(name));
        winner.innerHTML = String(snapshot.winnerHtml || "");
        secondary.textContent = String(snapshot.secondaryText || "");
        renderResultFeedback();
        const gale = document.getElementById("gptScanResultGale");
        if (gale) {
            gale.textContent = String(snapshot.galeText || "");
            gale.hidden = Boolean(snapshot.galeHidden);
            gale.dataset.level = String(snapshot.galeLevel || "");
        }
        box.hidden = false;
        elements.scanner.hidden = false;
        elements.grid.classList.remove("is-running", "is-final-scanning", "is-clearing");
        elements.grid.classList.add("has-result");
        elements.grid.querySelectorAll(".is-scanning").forEach(dot => dot.classList.remove("is-scanning"));
        elements.grid.dataset.model = stages.length > 1 ? "all" : stages[0].id;
        if (elements.scannerCount) elements.scannerCount.textContent = String(snapshot.scannerCount || stages.map(model => model.name).join(" + ").toUpperCase());
        document.querySelectorAll("input[name='analysisModel']").forEach(input => {
            input.checked = input.value === (stages.length > 1 ? "all" : stages[0].id);
        });
        if (snapshot.claudeVisualTest) {
            if (elements.result) elements.result.hidden = true;
            if (elements.outcomeGrid) elements.outcomeGrid.hidden = true;
            if (elements.empty) elements.empty.hidden = true;
        } else {
            renderResult(analysisResults, analysisMode);
        }
        setHostRunning(false);
        setHostResultActive(true);
        updateSelectionControls();
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
        if (hasFeedback) {
            clearPausedResultSnapshot();
            scheduleActiveResultReset(remainingMs);
        } else {
            persistActiveResultSnapshot(null);
        }
        return true;
    }

    function startScannerTimeline() {
        const activeModel = selectedStages.length > 1
            ? { id: "all", name: "TODAS AS IAs" }
            : selectedStages[0];
        if (elements.scannerCount) elements.scannerCount.textContent = activeModel.name.toUpperCase();
        elements.grid.dataset.model = activeModel.id;
        elements.grid.classList.add("is-running");
        // O resultado chega pelo evento de fim do scanner; o timer é só uma segurança.
        const limit = activeModel.id === "all" ? 11_000 : DURACAO_CARREGAMENTO_TESTE;
        timelineTimeouts.push(window.setTimeout(finishAnalysis, limit));
        analysisDeadline = Date.now() + limit;
    }

    function normalizeOutcome(value, mode) {
        const text = String(value ?? "").trim().toLocaleLowerCase("pt-BR");
        if (mode === "football") {
            if (["mandante", "home", "casa", "local"].includes(text)) return "primary";
            if (["visitante", "away", "fora"].includes(text)) return "secondary";
            return null;
        }
        if (["banca", "banker", "bank", "banco"] .includes(text)) return "primary";
        if (["player", "jogador", "jogadora"] .includes(text)) return "secondary";
        return null;
    }

    function getOutcomeHistory(mode) {
        try {
            const owner = hostContext.window || window;
            const provider = owner.GOPLAY_ANALISE_HISTORICO;
            const source = typeof provider === "function" ? provider(mode) : provider;
            if (!Array.isArray(source)) return [];
            return source.map(item => {
                const raw = item && typeof item === "object"
                    ? item.resultado ?? item.outcome ?? item.winner ?? item.lado ?? item.side ?? item.equipe
                    : item;
                return normalizeOutcome(raw, mode);
            }).filter(Boolean).slice(-30);
        } catch (_) { return []; }
    }

    function calculateDistribution(mode) {
        const outcomes = getOutcomeHistory(mode);
        const primaryCount = outcomes.filter(outcome => outcome === "primary").length;
        const secondaryCount = outcomes.length - primaryCount;
        if (!outcomes.length) return null;
        // O arredondamento complementar garante soma exata de 100%, sem ajustar dados.
        const primaryPercent = Math.round((primaryCount / outcomes.length) * 100);
        return {
            total: outcomes.length,
            primaryPercent,
            secondaryPercent: 100 - primaryPercent,
            primaryLabel: mode === "football" ? "MANDANTE" : "BANCA",
            secondaryLabel: mode === "football" ? "VISITANTE" : "PLAYER"
        };
    }

    window.GoPlayCerteira = { getOutcomeHistory, calculateDistribution };
    window.GoPlayMultimodelo = window.GoPlayCerteira;

    function renderResult(distribution, mode) {
        if (!elements.result) return;
        elements.result.hidden = false;
        elements.primaryLabel.textContent = mode === "football" ? "MANDANTE" : "BANCA";
        elements.secondaryLabel.textContent = mode === "football" ? "VISITANTE" : "PLAYER";
        if (!distribution) {
            elements.outcomeGrid.hidden = true;
            elements.empty.hidden = false;
            return;
        }
        elements.empty.hidden = true;
        elements.outcomeGrid.hidden = false;
        elements.primaryValue.textContent = `${distribution.primaryPercent}%`;
        elements.secondaryValue.textContent = `${distribution.secondaryPercent}%`;
        const primaryLeads = distribution.primaryPercent > distribution.secondaryPercent;
        const secondaryLeads = distribution.secondaryPercent > distribution.primaryPercent;
        elements.primary.classList.toggle("is-highlighted", primaryLeads);
        elements.primary.classList.toggle("is-deemphasized", secondaryLeads);
        elements.secondary.classList.toggle("is-highlighted", secondaryLeads);
        elements.secondary.classList.toggle("is-deemphasized", primaryLeads);
    }

    function renderScannerResult(distribution, mode, allowDemo = true) {
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const galeBadge = document.getElementById("gptScanResultGale");
        const brand = document.getElementById("gptScanResultBrand");
        const history = document.getElementById("gptScanResultHistory");
        if (!box || !winner || !secondary) return;
        box.classList.remove("is-banca", "is-player", "is-unavailable");
        const activeModel = elements.grid.dataset.model || "gpt";
        const modelNames = { gpt: "CHATGPT", claude: "CLAUDE", gemini: "GEMINI", deepseek: "DEEPSEEK", all: "TODAS AS IAs" };
        box.dataset.ai = activeModel;
        syncScannerResultIdentity(models.find(model => model.id === activeModel));
        if (brand) brand.textContent = modelNames[activeModel] || "CHATGPT";
        if (history) history.textContent = "";
        if (galeBadge) galeBadge.hidden = true;
        const levels = ["G1", "G2", "SEM GALE"];
        const selectedLevel = levels[Math.floor(Math.random() * levels.length)];

        if (!distribution) {
            if (!allowDemo) {
                box.classList.add("is-unavailable");
                winner.textContent = "SEM HISTÓRICO REAL";
                secondary.textContent = "Percentuais indisponíveis";
                box.hidden = false;
                elements.grid.classList.add("has-result");
                return;
            }
            const randomBytes = new Uint32Array(2);
            crypto.getRandomValues(randomBytes);
            const winnerIsPrimary = randomBytes[0] % 2 === 0;
            const [minPercent, maxPercent] = selectedLevel === "G2"
                ? [88, 94]
                : selectedLevel === "G1"
                ? [86, 92]
                : [55, 62];
            const winnerPercent = minPercent + (randomBytes[1] % (maxPercent - minPercent + 1));
            const primaryLabel = mode === "football" ? "MANDANTE" : "BANCA";
            const secondaryLabel = mode === "football" ? "VISITANTE" : "PLAYER";
            const winnerLabel = winnerIsPrimary ? primaryLabel : secondaryLabel;
            const loserLabel = winnerIsPrimary ? secondaryLabel : primaryLabel;
            winner.innerHTML = `<span class="gpt-scan-result__winner-label">${winnerLabel}</span><b>${winnerPercent}%</b>`;
            if (history) history.textContent = winnerLabel;
            secondary.textContent = `${loserLabel} ${100 - winnerPercent}%`;
            box.classList.add(/PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel) ? "is-player" : "is-banca");
        } else {
            const primaryWins = distribution.primaryPercent >= distribution.secondaryPercent;
            const winnerLabel = primaryWins ? distribution.primaryLabel : distribution.secondaryLabel;
            const winnerPercent = primaryWins ? distribution.primaryPercent : distribution.secondaryPercent;
            const secondaryLabel = primaryWins ? distribution.secondaryLabel : distribution.primaryLabel;
            const secondaryPercent = primaryWins ? distribution.secondaryPercent : distribution.primaryPercent;
            winner.innerHTML = `<span class="gpt-scan-result__winner-label">${winnerLabel}</span><b>${winnerPercent}%</b>`;
            if (history) history.textContent = winnerLabel;
            secondary.textContent = `${secondaryLabel} ${secondaryPercent}%`;
            box.classList.add(/PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel) ? "is-player" : "is-banca");
        }
        if (galeBadge) {
            galeBadge.textContent = selectedLevel === "SEM GALE" ? selectedLevel : `ATÉ ${selectedLevel}`;
            galeBadge.dataset.level = selectedLevel.toLowerCase().replaceAll(" ", "-");
            galeBadge.hidden = false;
        }
        box.hidden = false;
        elements.grid.classList.add("has-result");
    }

    function updateSelectionControls() {
        const mode = getGameMode();
        const platformReady = isPlatformNavigationReady();
        elements.host.dataset.gameMode = mode;
        if (elements.platformGateStatus) elements.platformGateStatus.hidden = platformReady;
        const checked = $("input[name='analysisModel']:checked");
        document.querySelectorAll(".model-option[data-model]").forEach(card => {
            const id = card.dataset.model;
            const input = $("input", card);
            const copy = $(".model-copy small", card);
            const cooldownLocked = !MODELOS_LIBERADOS.has(id) || isModelLocked(id, mode);
            const analyzingThisModel = running && selectedStages.some(model => model.id === id);
            const blocked = !platformReady || running || resultActive || cooldownLocked;
            if (input) input.disabled = blocked;
            card.classList.toggle("is-locked", !platformReady || resultActive || cooldownLocked);
            card.setAttribute("aria-disabled", String(blocked));
            if (!platformReady) card.title = "Aguarde a abertura da plataforma para analisar.";
            else card.removeAttribute("title");
            card.classList.toggle("is-analyzing", analyzingThisModel);
            if (copy) {
                copy.textContent = resultActive
                    ? "Entrada ativa · aguarde"
                    : !platformReady
                    ? "Aguardando a plataforma abrir"
                    : analyzingThisModel
                    ? "Análise em andamento"
                    : cooldownLocked
                    ? (MODELOS_LIBERADOS.has(id) ? "Em recarga" : "Disponível em breve")
                    : running
                    ? "Aguarde a análise"
                    : "Disponível";
            }
        });

        if (!running && checked && !MODELOS_LIBERADOS.has(checked.value)) {
            checked.checked = false;
        }
        syncHostModelIcon(checked?.value);
        elements.generate.hidden = true;
        elements.generate.disabled = true;
        elements.generate.innerHTML = "<span class='generate-button__models' aria-hidden='true'><img src='../img/gpt.webp' alt=''><img src='../img/claude.webp' alt=''><img src='../img/gemini.webp?v=2' alt=''><img src='../img/deepseek.webp' alt=''></span><span class='generate-button__label'>ANALISAR COM TODAS AS IAs</span>";
        refreshCooldownBorders();
    }

    function startModelCooldowns(stages = selectedStages, mode = analysisMode, startedAt = Date.now()) {
        if (SEM_COOLDOWN_IA) {
            updateSelectionControls();
            return;
        }
        const unlockAt = startedAt + BLOQUEIO_IA;
        stages.forEach(model => writeCooldown(mode, model.id, startedAt, unlockAt));
        updateSelectionControls();
        ensureCooldownRefresh();
        if (document.visibilityState === "hidden") pauseCooldownsForBackground();
    }

    function clearModelCooldown(mode, modelId) {
        delete cooldownMemory[modelId];
        delete cooldownStartMemory[modelId];
        const endKey = keyFor(mode, modelId);
        const startKey = startKeyFor(mode, modelId);
        if (!endKey || !startKey) return;
        try {
            localStorage.removeItem(endKey);
            localStorage.removeItem(startKey);
        } catch (_) { /* A limpeza visual não depende do armazenamento. */ }
    }

    function clearCooldownOutline(card) {
        card.querySelector(".model-option__cooldown")?.remove();
        card.classList.remove("is-cooldown-active", "is-cooldown-complete");
    }

    function ensureCooldownOutline(card) {
        const svgNS = "http://www.w3.org/2000/svg";
        let svg = card.querySelector(".model-option__cooldown");
        if (!svg) {
            svg = document.createElementNS(svgNS, "svg");
            svg.setAttribute("class", "model-option__cooldown");
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("focusable", "false");
            svg.setAttribute("preserveAspectRatio", "none");
            const track = document.createElementNS(svgNS, "rect");
            track.setAttribute("class", "model-option__cooldown-track");
            const progress = document.createElementNS(svgNS, "rect");
            progress.setAttribute("class", "model-option__cooldown-progress");
            progress.setAttribute("pathLength", "100");
            progress.setAttribute("stroke-dasharray", "100");
            progress.setAttribute("stroke-dashoffset", "100");
            svg.append(track, progress);
            card.appendChild(svg);
        }

        const width = Math.max(1, card.clientWidth);
        const height = Math.max(1, card.clientHeight);
        const geometry = `${width}x${height}`;
        if (svg.getAttribute("data-geometry") !== geometry) {
            const radius = Number.parseFloat(getComputedStyle(card).borderTopLeftRadius) || 17;
            svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
            svg.querySelectorAll("rect").forEach(rect => {
                rect.setAttribute("x", "1.2");
                rect.setAttribute("y", "1.2");
                rect.setAttribute("width", String(Math.max(1, width - 2.4)));
                rect.setAttribute("height", String(Math.max(1, height - 2.4)));
                rect.setAttribute("rx", String(Math.max(3, radius - 1.2)));
                rect.setAttribute("ry", String(Math.max(3, radius - 1.2)));
            });
            svg.setAttribute("data-geometry", geometry);
        }
        return svg.querySelector(".model-option__cooldown-progress");
    }

    function animateCooldownBorders() {
        cooldownAnimationFrame = null;
        if (document.visibilityState === "hidden") return;
        if (SEM_COOLDOWN_IA) {
            document.querySelectorAll(".model-grid--brands .model-option[data-model]")
                .forEach(clearCooldownOutline);
            return;
        }
        const now = Date.now();
        const mode = getGameMode();
        let hasActiveCooldown = false;

        document.querySelectorAll(".model-grid--brands .model-option[data-model]").forEach(card => {
            const id = card.dataset.model;
            const endsAt = getModelEnd(mode, id);
            if (!endsAt) {
                clearCooldownOutline(card);
                return;
            }
            if (endsAt <= now) {
                clearModelCooldown(mode, id);
                clearCooldownOutline(card);
                return;
            }
            const startedAt = getModelStart(mode, id);
            const duration = Math.max(1, endsAt - startedAt);
            const progress = Math.max(0, Math.min(100, ((now - startedAt) / duration) * 100));
            const path = ensureCooldownOutline(card);
            path.setAttribute("stroke-dashoffset", (100 - progress).toFixed(2));
            card.classList.add("is-cooldown-active");
            card.classList.remove("is-cooldown-complete");
            hasActiveCooldown = true;
        });

        if (hasActiveCooldown) {
            cooldownAnimationFrame = window.requestAnimationFrame(animateCooldownBorders);
        }
    }

    function refreshCooldownBorders() {
        if (document.visibilityState === "hidden") return;
        if (cooldownAnimationFrame === null) {
            cooldownAnimationFrame = window.requestAnimationFrame(animateCooldownBorders);
        }
    }

    function ensureCooldownRefresh() {
        if (cooldownInterval !== null || document.visibilityState === "hidden") return;
        cooldownInterval = window.setInterval(() => {
            updateSelectionControls();
            if (models.every(model => !isModelLocked(model.id))) {
                clearInterval(cooldownInterval);
                cooldownInterval = null;
            }
        }, 1000);
    }

    function readPausedCooldowns() {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        if (!keys) return [];
        try {
            const value = JSON.parse(localStorage.getItem(keys.cooldowns) || "[]");
            return Array.isArray(value) ? value.filter(item => item && typeof item.modelId === "string") : [];
        } catch (_) { return []; }
    }

    function pauseCooldownsForBackground() {
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        const pausedByModel = new Map(readPausedCooldowns().map(item => [item.modelId, item]));
        const mode = getGameMode();
        const now = Date.now();
        models.forEach(model => {
            if (pausedByModel.has(model.id)) return;
            const endsAt = getModelEnd(mode, model.id);
            if (!endsAt || endsAt <= now) return;
            const startedAt = getModelStart(mode, model.id) || endsAt - BLOQUEIO_IA;
            pausedByModel.set(model.id, {
                modelId: model.id,
                mode,
                totalMs: Math.max(1, Math.min(BLOQUEIO_IA, endsAt - startedAt)),
                remainingMs: Math.max(0, Math.min(BLOQUEIO_IA, endsAt - now))
            });
        });

        try {
            const snapshot = [...pausedByModel.values()].filter(item => Number(item.remainingMs) > 0);
            if (keys && snapshot.length) localStorage.setItem(keys.cooldowns, JSON.stringify(snapshot));
            else if (keys) localStorage.removeItem(keys.cooldowns);
        } catch (_) { /* A sessão segue sem persistência se o armazenamento estiver indisponível. */ }

        if (cooldownInterval !== null) {
            clearInterval(cooldownInterval);
            cooldownInterval = null;
        }
        if (cooldownAnimationFrame !== null) {
            window.cancelAnimationFrame?.(cooldownAnimationFrame);
            cooldownAnimationFrame = null;
        }
    }

    function resumePausedCooldowns() {
        if (document.visibilityState === "hidden") return;
        const keys = activeSnapshotKeys || currentSnapshotKeys();
        if (!keys) return;
        if (SEM_COOLDOWN_IA) {
            try { localStorage.removeItem(keys.cooldowns); }
            catch (_) { /* A liberação permanece ativa mesmo sem acesso ao armazenamento. */ }
            return;
        }
        const snapshot = readPausedCooldowns();
        if (!snapshot.length) return;

        const now = Date.now();
        snapshot.forEach(item => {
            if (!models.some(model => model.id === item.modelId)) return;
            const remainingMs = Math.max(0, Math.min(BLOQUEIO_IA, Number(item.remainingMs) || 0));
            if (!remainingMs) return;
            const totalMs = Math.max(remainingMs, Math.min(BLOQUEIO_IA, Number(item.totalMs) || BLOQUEIO_IA));
            const mode = item.mode === "football" ? "football" : "mega";
            writeCooldown(mode, item.modelId, now - (totalMs - remainingMs), now + remainingMs);
        });

        try { localStorage.removeItem(keys.cooldowns); }
        catch (_) { /* A memória mantém os temporizadores durante esta sessão. */ }
        updateSelectionControls();
        if (models.some(model => isModelLocked(model.id))) ensureCooldownRefresh();
    }

    function resetAnalysisBox() {
        const completedStages = selectedStages.slice();
        const completedMode = analysisMode;
        resultActive = false;
        activeResultFeedback = null;
        activeHistoryEntryId = null;
        renderResultFeedback();
        setHostResultActive(false);
        elements.scanner.hidden = true;
        if (elements.result) elements.result.hidden = true;
        if (elements.outcomeGrid) elements.outcomeGrid.hidden = true;
        if (elements.empty) elements.empty.hidden = true;
        const scanResult = document.getElementById("gptScanResult");
        scanResult?.classList.remove("is-banca", "is-player", "is-unavailable");
        if (scanResult) scanResult.hidden = true;
        elements.grid.classList.remove("is-running", "is-final-scanning", "is-clearing", "has-result");
        elements.grid.querySelectorAll(".is-scanning").forEach(dot => dot.classList.remove("is-scanning"));
        elements.grid.dataset.model = "gpt";
        if (elements.scannerCount) elements.scannerCount.textContent = "GPT-6.3 ASTRA";
        document.querySelectorAll("input[name='analysisModel']").forEach(input => {
            input.checked = input.value === "all";
        });
        selectedStages = [];
        analysisResults = null;
        claudePreviewCompleted = false;
        resetTimeout = null;
        resetDeadline = 0;
        activeResultDuration = 0;
        pausedResultRemainingMs = 0;
        resultTimerPaused = false;
        clearPausedResultSnapshot();
        if (completedStages.length) {
            startModelCooldowns(completedStages, completedMode, Date.now());
            clearPendingAnalysis();
        } else {
            clearPendingAnalysis();
            updateSelectionControls();
        }
    }

    function setHostRunning(value) {
        elements.host.classList.toggle("is-running", Boolean(value));
        try { hostContext.widget?.classList.toggle("is-running", Boolean(value)); }
        catch (_) { /* O painel pode ser aberto fora do contêiner principal. */ }
    }

    function setHostResultActive(value) {
        elements.host.classList.toggle("is-result-active", Boolean(value));
    }

    function finishAnalysis() {
        if (!running) return;
        const claudeVisualTest = selectedStages.length === 1 && selectedStages[0].id === "claude";
        running = false;
        analysisDeadline = 0;
        claudePreviewCompleted = claudeVisualTest;
        stopScanner();
        clearTimers();
        elements.grid.classList.remove("is-running", "is-final-scanning", "is-clearing");
        elements.grid.querySelectorAll(".is-scanning").forEach(dot => dot.classList.remove("is-scanning"));
        activeResultFeedback = null;
        renderResultFeedback();
        renderScannerResult(analysisResults, analysisMode);
        const galeBadge = document.getElementById("gptScanResultGale");
        const galeLevel = galeBadge && !galeBadge.hidden ? galeBadge.textContent.trim().toUpperCase().replace(/^ATÉ\s+/, "") : "";
        if (!claudeVisualTest) {
            renderResult(analysisResults, analysisMode);
        }
        const winner = document.getElementById("gptScanResultWinner");
        const predictionLabel = winner?.querySelector(".gpt-scan-result__winner-label")?.textContent?.trim() || winner?.textContent?.trim() || "";
        const predictionPercent = winner?.querySelector("b")?.textContent?.trim() || "";
        const prediction = [predictionLabel, predictionPercent].filter(Boolean).join(" · ");
        try {
            hostContext.window?.GOPlayEntryHistory?.complete(activeHistoryEntryId, {
                prediction,
                gale: galeLevel
            });
        } catch (_) { /* O registro do histórico é complementar e não bloqueia a análise. */ }
        setHostRunning(false);
        setHostResultActive(true);
        resultActive = true;
        renderResultFeedback();
        activeResultDuration = 0;
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
        persistActiveResultSnapshot(null);
    }

    async function startAnalysis(forcedModel = null) {
        if (!isPlatformNavigationReady()) {
            updateSelectionControls();
            return;
        }
        if (running || resultActive) return;
        const snapshotKeys = currentSnapshotKeys();
        if (!snapshotKeys) {
            if (elements.platformGateStatus) {
                elements.platformGateStatus.textContent = "Validando sua conta do GO PLAY. Aguarde e tente novamente.";
                elements.platformGateStatus.hidden = false;
            }
            updateSelectionControls();
            return;
        }
        activeSnapshotKeys = snapshotKeys;
        const mode = getGameMode();
        const selectedValue = forcedModel || $("input[name='analysisModel']:checked")?.value || "all";
        const chosen = selectedValue === "all" ? models : models.filter(model => model.id === selectedValue);
        if (!chosen.length || chosen.some(model => isModelLocked(model.id, mode))) {
            updateSelectionControls();
            return;
        }

        const limitApi = hostContext.window?.GOPlayLimits || window.GOPlayLimits;
        if (!limitApi || typeof limitApi.consumir !== "function") {
            window.alert("Não foi possível verificar seu saldo. Abra a análise pelo painel GO PLAY e tente novamente.");
            return;
        }
        const cost = selectedValue === "all" ? 5 : 2;
        const purpose = selectedValue === "all" ? "Análise com todas as IAs" : `Análise individual (${chosen[0].name})`;
        // Trava a análise imediatamente para impedir cobranças duplicadas enquanto
        // o servidor processa a operação idempotente da carteira.
        running = true;
        updateSelectionControls();
        try {
            if (!(await limitApi.consumir(cost, purpose))) {
                running = false;
                updateSelectionControls();
                return;
            }
        } catch (error) {
            running = false;
            updateSelectionControls();
            console.error("Não foi possível confirmar os créditos da análise.", error);
            window.alert("Não foi possível confirmar sua carteira. Reconecte-se e tente novamente.");
            return;
        }

        analysisMode = mode;
        selectedStages = chosen;
        try {
            activeHistoryEntryId = hostContext.window?.GOPlayEntryHistory?.create({
                mode,
                modelIds: chosen.map(model => model.id),
                models: chosen.map(model => model.name)
            }) || null;
        } catch (_) { activeHistoryEntryId = null; }
        syncScannerResultIdentity(chosen[0]);
        savePendingAnalysis(mode, chosen, activeHistoryEntryId);
        claudePreviewCompleted = false;
        analysisResults = calculateDistribution(mode);
        clearTimers();
        elements.scanner.hidden = false;
        if (elements.result) elements.result.hidden = true;
        if (elements.outcomeGrid) elements.outcomeGrid.hidden = true;
        if (elements.empty) elements.empty.hidden = true;
        const scanResult = document.getElementById("gptScanResult");
        if (scanResult) scanResult.hidden = true;
        elements.grid.classList.remove("has-result");
        elements.grid.classList.remove("is-final-scanning", "is-clearing");
        buildScanner();
        updateSelectionControls();
        setHostRunning(true);
        unlockAudio();
        startScannerTimeline();
    }

    function finishAfterTestLoading() {
        if (!running) return;
        // O scanner avisa quando o áudio termina: a caixa da IA aparece na hora,
        // junto com a fala do resultado. O temporizador de startScannerTimeline
        // continua apenas como segurança caso o aviso nunca chegue.
        finishAnalysis();
    }

    function updateForGameMode() {
        if (running) return;
        updateSelectionControls();
    }

    function closePanel() {
        // Fechar o painel apenas o oculta; a análise e o áudio seguem no iframe.
        if (!running) elements.grid.classList.remove("is-running");
        try {
            if (hostContext.widget) {
                hostContext.widget.open = false;
                hostContext.widget.removeAttribute("open");
            }
        }
        catch (_) { /* O botão de fechar permanece funcional no módulo isolado. */ }
    }

    function installHostGuards() {
        const widget = hostContext.widget;
        if (!widget) return;
        try {
            hostContext.window?.addEventListener("goplay:game-mode-changed", updateForGameMode);
            hostContext.window?.addEventListener("goplay:navigation-readiness-changed", updateForGameMode);
            hostContext.window?.addEventListener("storage", updateForGameMode);
        } catch (_) { /* Eventos externos são opcionais. */ }
    }

    document.querySelectorAll(".model-grid--brands input[name='analysisModel']").forEach(input => {
        input.addEventListener("change", () => startAnalysis(input.value));
    });
    elements.grid.addEventListener("goplay:scanner-ended", () => finishAfterTestLoading());
    function applyResultFeedback(feedback) {
        if (!resultActive || activeResultFeedback) return;
        if (feedback !== "green" && feedback !== "red") return;
        activeResultFeedback = feedback;
        renderResultFeedback();
        try { hostContext.window?.GOPlayEntryHistory?.rate(activeHistoryEntryId, feedback); }
        catch (_) { /* O feedback visual continua mesmo se o histórico local estiver indisponível. */ }
        if (feedback === "green") playGreenFeedbackSound();
        elements.grid.dispatchEvent(new CustomEvent("goplay:result-feedback", { detail: { feedback } }));
        const feedbackDisplayMs = 2_000;
        persistActiveResultSnapshot(feedbackDisplayMs);
        scheduleActiveResultReset(feedbackDisplayMs);
    }
    elements.grid.addEventListener("click", event => {
        const button = event.target.closest("[data-result-feedback]");
        if (!button) return;
        applyResultFeedback(button.dataset.resultFeedback);
    });
    window.addEventListener("message", event => {
        if (event.origin !== window.location.origin) return;
        if (event.data?.type === "goplay:history-identity") {
            if (event.source !== window.parent) return;
            const nextUserId = typeof event.data.userId === "string" ? event.data.userId : null;
            if (nextUserId !== (activeSnapshotKeys?.userId || null)) window.location.reload();
            return;
        }
        if (event.data?.type !== "goplay:volume-feedback") return;
        applyResultFeedback(event.data.feedback);
    });
    if (hostContext.window) {
        try { window.parent.postMessage({ type: "goplay:request-history-identity" }, window.location.origin); }
        catch (_) { /* Sem host, a análise segue bloqueada até existir identidade scoped. */ }
    }
    elements.generate.addEventListener("click", () => startAnalysis("all"));
    elements.close?.addEventListener("click", closePanel);
    elements.mute?.addEventListener("click", toggleMute);
    elements.voice?.addEventListener("click", toggleVoice);
    window.addEventListener("storage", event => {
        if (event.key === MASTER_AUDIO_MUTE_KEY) applyMasterAudioMuted(event.newValue === "true", false);
        else if (event.key === AI_AUDIO_MUTE_KEY) applyAIAudioMuted(event.newValue === "true", false);
        else if (event.key === AI_VOICE_MUTE_KEY) applyAIVoiceMuted(event.newValue === "true", false);
    });
    syncAudioMuteButtons();
    window.addEventListener("resize", refreshCooldownBorders, { passive: true });
    const pauseAppWork = () => {
        updateResultTimer();
    };
    const resumeAppWork = () => {
        if (document.visibilityState === "hidden") return;
        if (running && analysisDeadline && Date.now() >= analysisDeadline) finishAnalysis();
        if (resultActive) {
            if (resetDeadline && Date.now() >= resetDeadline) resetAnalysisBox();
            else updateResultTimer();
        } else {
            restorePausedResult();
        }
    };
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") pauseAppWork();
        else resumeAppWork();
    });
    window.addEventListener("pageshow", resumeAppWork);
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closePanel(); });
    installHostGuards();
    if (SEM_COOLDOWN_IA) {
        models.forEach(model => clearModelCooldown(analysisMode, model.id));
    }
    const hasPausedResult = Boolean(readPausedResultSnapshot());
    let restoredResult = false;
    if (document.visibilityState === "hidden") pauseCooldownsForBackground();
    else {
        restoredResult = restorePausedResult();
        resumePausedCooldowns();
    }
    if (!restoredResult && !(document.visibilityState === "hidden" && hasPausedResult) && !recoverPendingAnalysis()) {
        updateSelectionControls();
    }
    if (models.some(model => isModelLocked(model.id))) ensureCooldownRefresh();
})();
