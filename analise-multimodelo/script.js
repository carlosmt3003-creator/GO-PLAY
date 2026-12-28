"use strict";

(() => {
    const MODELOS_LIBERADOS = new Set(["gpt", "deepseek", "claude", "gemini", "all"]);
    const MAX_SENSORES = 30;
    const DURACAO_ANALISE = 6000;
    const DURACAO_AUDIO_FALLBACK = 10500;
    const DURACAO_CLAUDE_AUDIO = 6426;
    const DURACAO_GPT_AUDIO = 7236;
    const DURACAO_GEMINI_AUDIO = 7445;
    const DURACAO_DEEPSEEK_AUDIO = 7236;
    const DEEPSEEK_FALLBACK_DELAY = DURACAO_DEEPSEEK_AUDIO + 1000;
    const DURACAO_RETORNO_GALE = Object.freeze({ "SEM GALE": 23_000, G1: 30_000, G2: 30_000 });
    try { localStorage.removeItem("goplay_entry_profile_v1"); } catch (_) { /* Limpa qualquer perfil local da funcionalidade removida. */ }
    const DURACAO_CLAUDE_LIMPEZA_INICIO = 7950;
    const BLOQUEIO_IA = 150_000;
    const TESTE_SEM_COOLDOWN_IA = false;
    const PENDING_ANALYSIS_KEY = "goplay_mm_v4_pending_analysis";
    const PAUSED_COOLDOWNS_KEY = "goplay_mm_v3_paused_cooldowns";
    const PAUSED_RESULT_KEY = "goplay_mm_v3_paused_result";
    const MOTION_REDUZIDO = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const DURACAO_EFETIVA = MOTION_REDUZIDO ? 0 : DURACAO_ANALISE;
    const $ = (selector, root = document) => root.querySelector(selector);
    const MASTER_AUDIO_MUTE_KEY = "goplay_master_audio_muted";
    const AI_AUDIO_MUTE_KEY = "goplay_ai_audio_muted";
    function readAudioMutePreference(key) {
        try { return localStorage.getItem(key) === "true"; }
        catch (_) { return false; }
    }

    const elements = {
        host: $("#analysisFrame"),
        generate: $("#generateButton"),
        close: $("#closeModule"),
        mute: $("#muteButton"),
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
        { id: "gpt", name: "GPT-6.3 Astra", icon: "../img/gpt.webp" },
        { id: "claude", name: "Fable 5.2", icon: "../img/claude.webp" },
        { id: "gemini", name: "4 Carbon", icon: "../img/gemini.webp" }
    ];
    const hostContext = getHostContext();
    const cooldownMemory = {};
    const cooldownStartMemory = {};
    let selectedStages = [];
    let analysisMode = getGameMode();
    let running = false;
    let resultActive = false;
    let claudePreviewCompleted = false;
    let masterAudioMuted = readAudioMutePreference(MASTER_AUDIO_MUTE_KEY);
    let aiAudioMuted = readAudioMutePreference(AI_AUDIO_MUTE_KEY);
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
    let analysisStartedAt = 0;
    let scanTimeouts = [];
    let timelineTimeouts = [];
    let analysisResults = null;
    const scannerAudio = createAudio("../scanner-sound.mp3");
    const aiScannerAudio = createAudio("audios_juntos.mp3?v=2026122024");
    const claudeScannerAudio = createAudio("claude/audio/claude-scanner-6s.mp3?v=202612231219");
    const gptScannerAudio = createAudio("gpt-scanner.mp3?v=202612231240");
    const geminiScannerAudio = createAudio("gemini-scanner.mp3?v=202612231244");
    let reverseAudioContext = null;
    let reverseAudioBuffer = null;
    let reverseAudioSource = null;
    let audioCycle = 0;

    function getHostContext() {
        try {
            const parentWindow = window.parent !== window ? window.parent : null;
            const parentDocument = parentWindow?.document || null;
            return { window: parentWindow, document: parentDocument, widget: parentDocument?.querySelector(".certeira-widget") || null };
        } catch (_) {
            return { window: null, document: null, widget: null };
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

    function keyFor(_mode, modelId) {
        return `goplay_mm_v3_${modelId}_cooldown`;
    }

    function startKeyFor(mode, modelId) {
        return `${keyFor(mode, modelId)}_started_at`;
    }

    function readTime(key) {
        try { return Number(localStorage.getItem(key)) || 0; }
        catch (_) { return 0; }
    }

    function writeCooldown(mode, modelId, startedAt, endsAt) {
        cooldownStartMemory[modelId] = startedAt;
        cooldownMemory[modelId] = endsAt;
        try {
            localStorage.setItem(keyFor(mode, modelId), String(endsAt));
            localStorage.setItem(startKeyFor(mode, modelId), String(startedAt));
        } catch (_) { /* A memória mantém o progresso durante esta sessão. */ }
    }

    function savePendingAnalysis(mode, stages, startedAt = analysisStartedAt, deadline = analysisDeadline) {
        try {
            localStorage.setItem(PENDING_ANALYSIS_KEY, JSON.stringify({
                mode,
                modelIds: stages.map(model => model.id),
                startedAt: Number(startedAt) || Date.now(),
                deadline: Number(deadline) || 0,
                analysisResults,
                savedAt: Date.now()
            }));
        } catch (_) { /* A análise continua mesmo se o armazenamento estiver indisponível. */ }
    }

    function clearPendingAnalysis() {
        try { localStorage.removeItem(PENDING_ANALYSIS_KEY); }
        catch (_) { /* A análise e o cooldown continuam válidos em memória. */ }
    }

    function recoverPendingAnalysis() {
        let pending;
        try { pending = JSON.parse(localStorage.getItem(PENDING_ANALYSIS_KEY) || "null"); }
        catch (_) { clearPendingAnalysis(); return false; }
        if (!pending || !Array.isArray(pending.modelIds)) return false;

        const stages = models.filter(model => pending.modelIds.includes(model.id));
        if (!stages.length) { clearPendingAnalysis(); return false; }
        const mode = pending.mode === "football" ? "football" : "mega";
        const startedAt = Number(pending.startedAt) || Number(pending.savedAt) || Date.now();
        const deadline = Number(pending.deadline) || 0;
        if (!deadline) {
            const stagesWithoutCooldown = stages.filter(model => !isModelLocked(model.id, mode));
            if (stagesWithoutCooldown.length) startModelCooldowns(stagesWithoutCooldown, mode, Date.now());
            clearPendingAnalysis();
            return false;
        }

        analysisMode = mode;
        selectedStages = stages;
        analysisResults = pending.analysisResults || null;
        analysisStartedAt = startedAt;
        analysisDeadline = deadline;
        if (Date.now() >= deadline) {
            running = true;
            prepareAnalysisView();
            finishAnalysis();
            return true;
        }

        running = true;
        prepareAnalysisView();
        scheduleAnalysisCompletion(deadline - Date.now());
        setHostRunning(true);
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
        if (TESTE_SEM_COOLDOWN_IA) return false;
        if (modelId === "all") return !allModelsAvailable(mode);
        return Date.now() < getModelEnd(mode, modelId);
    }

    function anyModelAvailable(mode = getGameMode()) {
        return models.some(model => !isModelLocked(model.id, mode));
    }

    function allModelsAvailable(mode = getGameMode()) {
        return models.every(model => !isModelLocked(model.id, mode));
    }

    function createAudio(filename) {
        const item = new Audio(filename.startsWith("../") ? filename : filename.includes("/") ? `./${filename}` : `./audio/${filename}`);
        item.preload = "auto";
        item.loop = false;
        item.volume = 0.38;
        item.addEventListener("error", () => { item.dataset.available = "false"; });
        item.load();
        return item;
    }

    function unlockAudio() { audioUnlocked = true; }

    async function prepareReverseAudio() {
        if (reverseAudioBuffer) return reverseAudioBuffer;
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;
        try {
            reverseAudioContext ||= new AudioContextClass();
            const response = await fetch("../scanner-sound.mp3", { cache: "force-cache" });
            const encoded = await response.arrayBuffer();
            const decoded = await reverseAudioContext.decodeAudioData(encoded);
            const reversed = reverseAudioContext.createBuffer(decoded.numberOfChannels, decoded.length, decoded.sampleRate);
            for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
                const source = decoded.getChannelData(channel);
                const target = reversed.getChannelData(channel);
                for (let index = 0; index < source.length; index++) target[index] = source[source.length - index - 1];
            }
            reverseAudioBuffer = reversed;
            return reversed;
        } catch (_) { return null; }
    }

    async function playReverseScannerAudio(cycle) {
        const buffer = await prepareReverseAudio();
        if (!buffer || isAudioMuted() || !audioUnlocked || cycle !== audioCycle) return;
        try {
            await reverseAudioContext.resume();
            reverseAudioSource?.stop();
            reverseAudioSource = reverseAudioContext.createBufferSource();
            const gain = reverseAudioContext.createGain();
            gain.gain.value = .38;
            reverseAudioSource.buffer = buffer;
            reverseAudioSource.loop = true;
            reverseAudioSource.connect(gain).connect(reverseAudioContext.destination);
            reverseAudioSource.start();
        } catch (_) { /* O áudio invertido não interrompe a análise. */ }
    }

    function playScanner() {
        if (isAudioMuted() || !audioUnlocked) return;
        const cycle = ++audioCycle;
        prepareReverseAudio();
        scannerAudio.onended = () => playReverseScannerAudio(cycle);
        try {
            scannerAudio.currentTime = 0;
            const promise = scannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* Falhas de áudio não interrompem a análise visual. */ }
    }

    function playClaudeScannerAudio() {
        if (isAudioMuted() || !audioUnlocked) return;
        claudeScannerAudio.onended = finishAnalysis;
        try {
            claudeScannerAudio.currentTime = 0;
            const promise = claudeScannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* O áudio não interrompe a prévia visual. */ }
    }

    function playOtherAIScannerAudio() {
        if (isAudioMuted() || !audioUnlocked) return;
        try {
            aiScannerAudio.currentTime = 0;
            const promise = aiScannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* Falhas de áudio não interrompem a análise visual. */ }
    }

    function playGPTScannerAudio() {
        if (isAudioMuted() || !audioUnlocked) return;
        try {
            gptScannerAudio.currentTime = 0;
            const promise = gptScannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* Falhas de áudio não interrompem a animação do GPT. */ }
    }

    function playGeminiScannerAudio() {
        if (isAudioMuted() || !audioUnlocked) return;
        try {
            geminiScannerAudio.currentTime = 0;
            const promise = geminiScannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* Falhas de áudio não interrompem a animação do Gemini. */ }
    }

    function stopScanner() {
        audioCycle += 1;
        scannerAudio.onended = null;
        try { scannerAudio.pause(); scannerAudio.currentTime = 0; }
        catch (_) { /* O efeito local pode ainda não ter carregado. */ }
        claudeScannerAudio.onended = null;
        try { claudeScannerAudio.pause(); claudeScannerAudio.currentTime = 0; }
        catch (_) { /* O áudio local pode ainda não ter carregado. */ }
        aiScannerAudio.onended = null;
        try { aiScannerAudio.pause(); aiScannerAudio.currentTime = 0; }
        catch (_) { /* O áudio compartilhado pode ainda não ter carregado. */ }
        gptScannerAudio.onended = null;
        try { gptScannerAudio.pause(); gptScannerAudio.currentTime = 0; }
        catch (_) { /* O áudio do GPT pode ainda não ter carregado. */ }
        geminiScannerAudio.onended = null;
        try { geminiScannerAudio.pause(); geminiScannerAudio.currentTime = 0; }
        catch (_) { /* O áudio do Gemini pode ainda não ter carregado. */ }
        try { reverseAudioSource?.stop(); }
        catch (_) { /* A fonte invertida pode já ter terminado. */ }
        reverseAudioSource = null;
        elements.grid.dispatchEvent(new CustomEvent("goplay:shared-scanner-stop-audio"));
    }

    function isAudioMuted() {
        return masterAudioMuted || aiAudioMuted;
    }

    function saveAudioMutePreference(key, value) {
        try { localStorage.setItem(key, String(value)); }
        catch (_) { /* A preferência continua valendo nesta sessão. */ }
    }

    function syncAudioMuteButtons() {
        elements.grid.dataset.audioMuted = String(isAudioMuted());
        if (elements.mute) {
            const enabled = !isAudioMuted();
            elements.mute.classList.toggle("is-audio-on", enabled);
            elements.mute.classList.toggle("is-muted", !enabled);
            elements.mute.setAttribute("aria-pressed", String(!aiAudioMuted));
            elements.mute.setAttribute("aria-label", aiAudioMuted ? "Ativar som das quatro IAs" : "Silenciar som das quatro IAs");
            elements.mute.title = masterAudioMuted && !aiAudioMuted
                ? "O som das IAs está liberado, mas o som geral está desligado."
                : aiAudioMuted ? "Som das quatro IAs desligado" : "Som das quatro IAs ligado";
        }
    }

    function resumeCurrentAnalysisAudio() {
        if (!running || resultActive || isAudioMuted() || !audioUnlocked) return;
        if (selectedStages.length > 1) {
            elements.grid.dispatchEvent(new CustomEvent("goplay:shared-scanner-play-audio"));
        } else if (selectedStages.length === 1 && selectedStages[0].id === "deepseek") {
            elements.grid.dispatchEvent(new CustomEvent("goplay:deepseek-scanner-resume-audio"));
        } else if (selectedStages.length === 1 && ["gpt", "claude", "gemini"].includes(selectedStages[0].id)) {
            playClaudeScannerAudio();
        } else if (selectedStages.length === 1) {
            playScanner();
        }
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

    function buildScanner() {
        const canvas = document.getElementById("gptParticleCanvas");
        const result = document.getElementById("gptScanResult");
        elements.grid.replaceChildren(canvas, result);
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

    function prepareAnalysisView() {
        const activeModel = selectedStages.length > 1
            ? { id: "all", name: "TODAS AS IAs" }
            : selectedStages[0];
        if (!activeModel) return;
        elements.scanner.hidden = false;
        if (elements.result) elements.result.hidden = true;
        if (elements.outcomeGrid) elements.outcomeGrid.hidden = true;
        if (elements.empty) elements.empty.hidden = true;
        const scanResult = document.getElementById("gptScanResult");
        if (scanResult) scanResult.hidden = true;
        elements.grid.classList.remove("has-result", "is-final-scanning", "is-clearing");
        buildScanner();
        elements.grid.dataset.model = activeModel.id;
        elements.grid.classList.add("is-running");
        if (elements.scannerCount) elements.scannerCount.textContent = activeModel.name.toUpperCase();
        updateSelectionControls();
    }

    function scheduleAnalysisCompletion(remainingMs) {
        timelineTimeouts.forEach(clearTimeout);
        timelineTimeouts = [];
        const delay = Math.max(0, Math.ceil(Number(remainingMs) || 0));
        if (!delay) {
            finishAnalysis();
            return;
        }
        timelineTimeouts.push(window.setTimeout(finishAnalysis, delay));
    }

    function clearPausedResultSnapshot() {
        try { localStorage.removeItem(PAUSED_RESULT_KEY); }
        catch (_) { /* A caixa permanece funcional nesta sessão. */ }
    }

    function readPausedResultSnapshot() {
        try {
            const value = JSON.parse(localStorage.getItem(PAUSED_RESULT_KEY) || "null");
            return value && Array.isArray(value.modelIds) ? value : null;
        } catch (_) {
            clearPausedResultSnapshot();
            return null;
        }
    }

    function persistActiveResultSnapshot(remainingMs) {
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const gale = document.getElementById("gptScanResultGale");
        if (!box || !winner || !secondary) return;
        const snapshot = {
            mode: analysisMode,
            modelIds: selectedStages.map(model => model.id),
            remainingMs: Math.max(0, Math.min(30_000, Math.ceil(Number(remainingMs) || 0))),
            expiresAt: resetDeadline || (Date.now() + Math.max(0, Number(remainingMs) || 0)),
            savedAt: Date.now(),
            durationMs: Math.max(0, Math.min(30_000, Number(activeResultDuration) || Number(remainingMs) || 0)),
            analysisResults,
            claudeVisualTest: selectedStages.length === 1 && selectedStages[0].id === "claude",
            scannerCount: elements.scannerCount?.textContent || "",
            resultClasses: ["is-banca", "is-player", "is-unavailable"].filter(name => box.classList.contains(name)),
            winnerHtml: winner.innerHTML,
            secondaryText: secondary.textContent,
            galeText: gale?.textContent || "",
            galeHidden: gale?.hidden ?? true,
            galeLevel: gale?.dataset.level || ""
        };
        try { localStorage.setItem(PAUSED_RESULT_KEY, JSON.stringify(snapshot)); }
        catch (_) { /* A caixa segue contando normalmente se o armazenamento estiver indisponível. */ }
    }

    function scheduleActiveResultReset(remainingMs) {
        const delay = Math.max(0, Math.min(30_000, Math.ceil(Number(remainingMs) || 0)));
        if (!delay) {
            resetAnalysisBox();
            return;
        }
        clearTimeout(resetTimeout);
        clearInterval(resultTimerInterval);
        resetDeadline = Date.now() + delay;
        updateResultTimer(delay);
        resultTimerInterval = window.setInterval(() => {
            const remaining = Math.max(0, resetDeadline - Date.now());
            updateResultTimer(remaining);
            if (!remaining) {
                clearInterval(resultTimerInterval);
                resultTimerInterval = null;
            }
        }, 250);
        resetTimeout = window.setTimeout(() => {
            resetTimeout = null;
            resetDeadline = 0;
            clearInterval(resultTimerInterval);
            resultTimerInterval = null;
            updateResultTimer(0);
            resultTimerPaused = false;
            pausedResultRemainingMs = 0;
            clearPausedResultSnapshot();
            resetAnalysisBox();
        }, delay);
    }

    function updateResultTimer(remainingMs = Math.max(0, resetDeadline - Date.now())) {
        const timer = document.getElementById("gptScanResultTimer");
        if (!timer) return;
        const seconds = Math.max(0, Math.ceil(Number(remainingMs) / 1000));
        timer.textContent = seconds ? `ENTRADA ATIVA · ${String(seconds).padStart(2, "0")}s` : "ENTRADA ENCERRADA";
        timer.hidden = !resultActive || document.getElementById("gptScanResult")?.classList.contains("is-unavailable");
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
        const remainingMs = Math.max(0, Math.min(30_000, Number(snapshot?.remainingMs) || pausedResultRemainingMs));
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
        const snapshot = readPausedResultSnapshot();
        if (!snapshot) return false;
        const stages = models.filter(model => snapshot.modelIds.includes(model.id));
        const expiresAt = Number(snapshot.expiresAt) || 0;
        const remainingMs = expiresAt
            ? Math.max(0, Math.min(30_000, expiresAt - Date.now()))
            : Math.max(0, Math.min(30_000, Number(snapshot.remainingMs) || 0));
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        if (!stages.length || !remainingMs || !box || !winner || !secondary) {
            clearPausedResultSnapshot();
            return false;
        }

        analysisMode = snapshot.mode === "football" ? "football" : "mega";
        selectedStages = stages;
        analysisResults = snapshot.analysisResults || null;
        running = false;
        resultActive = true;
        claudePreviewCompleted = Boolean(snapshot.claudeVisualTest);
        activeResultDuration = Math.max(remainingMs, Math.min(30_000, Number(snapshot.durationMs) || remainingMs));
        box.classList.remove("is-banca", "is-player", "is-unavailable");
        (Array.isArray(snapshot.resultClasses) ? snapshot.resultClasses : [])
            .filter(name => ["is-banca", "is-player", "is-unavailable"].includes(name))
            .forEach(name => box.classList.add(name));
        winner.innerHTML = String(snapshot.winnerHtml || "");
        secondary.textContent = String(snapshot.secondaryText || "");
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
        clearPausedResultSnapshot();
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
        scheduleActiveResultReset(remainingMs);
        return true;
    }

    function startScannerTimeline() {
        const activeModel = selectedStages.length > 1
            ? { id: "all", name: "TODAS AS IAs" }
            : selectedStages[0];
        const claudeVisualTest = activeModel.id === "claude";
        const gptVisualTest = activeModel.id === "gpt";
        const geminiVisualTest = activeModel.id === "gemini";
        const deepseekVisualTest = activeModel.id === "deepseek";
        const usesClaudeAudio = ["gpt", "claude", "gemini", "deepseek", "all"].includes(activeModel.id);
        if (elements.scannerCount) elements.scannerCount.textContent = activeModel.name.toUpperCase();
        elements.grid.dataset.model = activeModel.id;
        elements.grid.classList.add("is-running");
        if (claudeVisualTest) {
            timelineTimeouts.push(window.setTimeout(
                () => elements.grid.classList.add("is-clearing"),
                DURACAO_CLAUDE_LIMPEZA_INICIO
            ));
        }
        timelineTimeouts.push(window.setTimeout(
            finishAnalysis,
            gptVisualTest ? DURACAO_GPT_AUDIO : (claudeVisualTest ? DURACAO_CLAUDE_AUDIO : (geminiVisualTest ? DURACAO_GEMINI_AUDIO : (deepseekVisualTest ? DEEPSEEK_FALLBACK_DELAY : (usesClaudeAudio ? DURACAO_AUDIO_FALLBACK : DURACAO_EFETIVA))))
        ));
        const duration = gptVisualTest ? DURACAO_GPT_AUDIO : (claudeVisualTest ? DURACAO_CLAUDE_AUDIO : (geminiVisualTest ? DURACAO_GEMINI_AUDIO : (deepseekVisualTest ? DEEPSEEK_FALLBACK_DELAY : (usesClaudeAudio ? DURACAO_AUDIO_FALLBACK : DURACAO_EFETIVA))));
        analysisDeadline = Date.now() + duration;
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

    function renderScannerResult(distribution, mode) {
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const galeBadge = document.getElementById("gptScanResultGale");
        if (!box || !winner || !secondary) return;
        box.classList.remove("is-banca", "is-player", "is-unavailable");
        if (galeBadge) galeBadge.hidden = true;

        if (!distribution) {
            box.classList.add("is-unavailable");
            winner.textContent = "SEM HISTÓRICO REAL";
            secondary.textContent = "Percentuais indisponíveis";
            box.hidden = false;
            elements.grid.classList.add("has-result");
            return;
        } else {
            const primaryWins = distribution.primaryPercent >= distribution.secondaryPercent;
            const winnerLabel = primaryWins ? distribution.primaryLabel : distribution.secondaryLabel;
            const winnerPercent = primaryWins ? distribution.primaryPercent : distribution.secondaryPercent;
            const secondaryLabel = primaryWins ? distribution.secondaryLabel : distribution.primaryLabel;
            const secondaryPercent = primaryWins ? distribution.secondaryPercent : distribution.primaryPercent;
            winner.innerHTML = `${winnerLabel} <b>${winnerPercent}%</b>`;
            secondary.textContent = `${secondaryLabel} ${secondaryPercent}%`;
            box.classList.add(/PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel) ? "is-player" : "is-banca");
        }
        if (galeBadge) {
            const levels = ["G1", "G2", "SEM GALE"];
            const selectedLevel = levels[Math.floor(Math.random() * levels.length)];
            galeBadge.textContent = selectedLevel;
            galeBadge.dataset.level = selectedLevel.toLowerCase().replaceAll(" ", "-");
            galeBadge.hidden = false;
        }
        box.hidden = false;
        elements.grid.classList.add("has-result");
    }

    function updateSelectionControls() {
        const mode = getGameMode();
        elements.host.dataset.gameMode = mode;
        const checked = $("input[name='analysisModel']:checked");
        document.querySelectorAll(".model-option[data-model]").forEach(card => {
            const id = card.dataset.model;
            const input = $("input", card);
            const copy = $(".model-copy small", card);
            const cooldownLocked = !MODELOS_LIBERADOS.has(id) || isModelLocked(id, mode);
            const analyzingThisModel = running && selectedStages.some(model => model.id === id);
            const blocked = running || resultActive || cooldownLocked;
            if (input) input.disabled = blocked;
            card.classList.toggle("is-locked", resultActive || cooldownLocked);
            card.classList.toggle("is-analyzing", analyzingThisModel);
            if (copy) {
                copy.textContent = resultActive
                    ? "Entrada ativa · aguarde"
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
        const canRun = Boolean(!resultActive && allModelsAvailable(mode));
        elements.generate.disabled = running || resultActive || !canRun;
        elements.generate.innerHTML = "<span class='generate-button__models' aria-hidden='true'><img src='../img/gpt.webp' alt=''><img src='../img/claude.webp' alt=''><img src='../img/gemini.webp' alt=''><img src='../img/deepseek.webp' alt=''></span><span class='generate-button__label'>ANALISAR COM TODAS AS IAs</span>";
        refreshCooldownBorders();
    }

    function startModelCooldowns(stages = selectedStages, mode = analysisMode, startedAt = Date.now()) {
        if (TESTE_SEM_COOLDOWN_IA) {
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
        try {
            localStorage.removeItem(keyFor(mode, modelId));
            localStorage.removeItem(startKeyFor(mode, modelId));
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
        if (TESTE_SEM_COOLDOWN_IA) {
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
        try {
            const value = JSON.parse(localStorage.getItem(PAUSED_COOLDOWNS_KEY) || "[]");
            return Array.isArray(value) ? value.filter(item => item && typeof item.modelId === "string") : [];
        } catch (_) { return []; }
    }

    function pauseCooldownsForBackground() {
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
            if (snapshot.length) localStorage.setItem(PAUSED_COOLDOWNS_KEY, JSON.stringify(snapshot));
            else localStorage.removeItem(PAUSED_COOLDOWNS_KEY);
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

        try { localStorage.removeItem(PAUSED_COOLDOWNS_KEY); }
        catch (_) { /* A memória mantém os temporizadores durante esta sessão. */ }
        updateSelectionControls();
        if (models.some(model => isModelLocked(model.id))) ensureCooldownRefresh();
    }

    function resetAnalysisBox() {
        const completedStages = selectedStages.slice();
        const completedMode = analysisMode;
        resultActive = false;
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
        analysisStartedAt = 0;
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
        clearPendingAnalysis();
        claudePreviewCompleted = claudeVisualTest;
        stopScanner();
        clearTimers();
        elements.grid.classList.remove("is-running", "is-final-scanning", "is-clearing");
        elements.grid.querySelectorAll(".is-scanning").forEach(dot => dot.classList.remove("is-scanning"));
        renderScannerResult(analysisResults, analysisMode);
        const galeBadge = document.getElementById("gptScanResultGale");
        const galeLevel = galeBadge && !galeBadge.hidden ? galeBadge.textContent.trim().toUpperCase() : "";
        const resultDuration = DURACAO_RETORNO_GALE[galeLevel] ?? DURACAO_RETORNO_GALE["SEM GALE"];
        if (!claudeVisualTest) {
            renderResult(analysisResults, analysisMode);
        }
        setHostRunning(false);
        setHostResultActive(true);
        resultActive = true;
        activeResultDuration = resultDuration;
        resultTimerPaused = false;
        pausedResultRemainingMs = 0;
        persistActiveResultSnapshot(resultDuration);
        scheduleActiveResultReset(resultDuration);
    }

    function startAnalysis(forcedModel = null) {
        if (running || resultActive) return;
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
        if (!limitApi.consumir(cost, purpose)) return;

        analysisMode = mode;
        selectedStages = chosen;
        claudePreviewCompleted = false;
        analysisResults = calculateDistribution(mode);
        analysisStartedAt = Date.now();
        running = true;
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
        if (selectedValue === "all") {
            // O scanner compartilhado toca e encerra o áudio sincronizado.
        } else if (selectedValue === "gpt") playGPTScannerAudio();
        else if (selectedValue === "claude") playClaudeScannerAudio();
        else if (selectedValue === "gemini") playGeminiScannerAudio();
        else if (selectedValue === "deepseek") {
            // A trilha exclusiva é controlada pelo scanner DeepSeek e sincronizada com a animação.
        }
        else playScanner();
        startScannerTimeline();
        savePendingAnalysis(mode, chosen, analysisStartedAt, analysisDeadline);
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
            hostContext.window?.addEventListener("storage", updateForGameMode);
        } catch (_) { /* Eventos externos são opcionais. */ }
    }

    document.querySelectorAll(".model-grid--brands input[name='analysisModel']").forEach(input => {
        input.addEventListener("change", () => startAnalysis(input.value));
    });
    elements.grid.addEventListener("goplay:gpt-animation-ended", () => {
        if (!running || !selectedStages.some(model => model.id === "gpt")) return;
        finishAnalysis();
    });
    elements.grid.addEventListener("goplay:gemini-animation-ended", () => {
        if (!running || !selectedStages.some(model => model.id === "gemini")) return;
        finishAnalysis();
    });
    elements.grid.addEventListener("goplay:deepseek-animation-ended", () => {
        if (!running || !selectedStages.some(model => model.id === "deepseek")) return;
        finishAnalysis();
    });
    elements.grid.addEventListener("goplay:all-ias-animation-ended", () => {
        if (!running || selectedStages.length < 2) return;
        finishAnalysis();
    });
    elements.generate.addEventListener("click", () => startAnalysis("all"));
    elements.close?.addEventListener("click", closePanel);
    elements.mute?.addEventListener("click", toggleMute);
    window.addEventListener("storage", event => {
        if (event.key === MASTER_AUDIO_MUTE_KEY) applyMasterAudioMuted(event.newValue === "true", false);
        else if (event.key === AI_AUDIO_MUTE_KEY) applyAIAudioMuted(event.newValue === "true", false);
    });
    syncAudioMuteButtons();
    window.addEventListener("resize", refreshCooldownBorders, { passive: true });
    const pauseAppWork = () => {
        if (running) savePendingAnalysis(analysisMode, selectedStages, analysisStartedAt, analysisDeadline);
        if (resultActive) {
            const remaining = Math.max(0, resetDeadline - Date.now());
            if (remaining) persistActiveResultSnapshot(remaining);
            else resetAnalysisBox();
        }
        updateResultTimer();
    };
    const resumeAppWork = () => {
        if (document.visibilityState === "hidden") return;
        if (running && analysisDeadline) {
            const remaining = Math.max(0, analysisDeadline - Date.now());
            if (!remaining) finishAnalysis();
            else {
                savePendingAnalysis(analysisMode, selectedStages, analysisStartedAt, analysisDeadline);
                scheduleAnalysisCompletion(remaining);
                setHostRunning(true);
            }
        }
        if (resultActive) {
            const snapshot = readPausedResultSnapshot();
            const expiresAt = Number(snapshot?.expiresAt) || resetDeadline;
            const remaining = Math.max(0, expiresAt - Date.now());
            if (!remaining) resetAnalysisBox();
            else {
                scheduleActiveResultReset(remaining);
                persistActiveResultSnapshot(remaining);
                updateResultTimer(remaining);
            }
        } else {
            restorePausedResult();
        }
        updateSelectionControls();
    };
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") pauseAppWork();
        else resumeAppWork();
    });
    window.addEventListener("pageshow", resumeAppWork);
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closePanel(); });
    installHostGuards();
    if (TESTE_SEM_COOLDOWN_IA) {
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
