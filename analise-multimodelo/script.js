"use strict";

(() => {
    // Claude fica liberado somente para teste visual; não há conexão com a IA.
    const MODELOS_LIBERADOS = new Set(["gpt", "deepseek", "claude"]);
    const MODELO_LIBERADO = "gpt";
    const MAX_SENSORES = 30;
    const DURACAO_ANALISE = 6000;
    const DURACAO_SCANNER = 5200;
    const DURACAO_CLAUDE_FALLBACK = 10500;
    const DURACAO_CLAUDE_PARTICULAS = 6500;
    const DURACAO_CLAUDE_VARREDURA = 1450;
    const BLOQUEIO_IA = 30 * 60 * 1000;
    const CHAVES_LEGADAS = {
        mega: "goplay_certeira_cooldown_mega",
        football: "goplay_certeira_cooldown_football"
    };
    const MOTION_REDUZIDO = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const DURACAO_EFETIVA = MOTION_REDUZIDO ? 0 : DURACAO_ANALISE;
    const $ = (selector, root = document) => root.querySelector(selector);

    const elements = {
        host: $("#analysisFrame"),
        generate: $("#generateButton"),
        close: $("#closeModule"),
        mute: $("#muteButton"),
        status: $("#analysisStatus"),
        scanner: $("#scannerPanel"),
        grid: $("#historyGrid"),
        scannerCount: $("#scannerCount"),
        progress: $("#progressPanel"),
        progressList: $("#aiProgressList"),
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
    if (!elements.host || !elements.generate || !elements.status || !elements.grid) return;

    const models = [
        { id: "deepseek", name: "DeepSeek", icon: "../img/deepseek.png" },
        { id: "gpt", name: "ChatGPT", icon: "../img/gpt.png" },
        { id: "claude", name: "Claude", icon: "../img/claude.png" },
        { id: "gemini", name: "Gemini", icon: "../img/gemini.png" }
    ];
    const hostContext = getHostContext();
    const cooldownMemory = { mega: {}, football: {} };
    let selectedStages = [];
    let analysisMode = getGameMode();
    let running = false;
    let claudePreviewCompleted = false;
    let muted = false;
    let audioUnlocked = false;
    let cooldownInterval = null;
    let scanTimeouts = [];
    let timelineTimeouts = [];
    let analysisResults = null;
    const scannerAudio = createAudio("../scanner-sound.mp3");
    const claudeScannerAudio = createAudio("audios_juntos.mp3?v=2026122024");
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

    function keyFor(mode, modelId) {
        return `goplay_mm_${mode}_${modelId}_cooldown`;
    }

    function readTime(key) {
        try { return Number(localStorage.getItem(key)) || 0; }
        catch (_) { return 0; }
    }

    function writeTime(key, value, mode, modelId) {
        cooldownMemory[mode][modelId] = value;
        try { localStorage.setItem(key, String(value)); }
        catch (_) { /* A memória mantém o bloqueio durante esta sessão. */ }
    }

    function getModelEnd(mode, modelId) {
        return Math.max(readTime(keyFor(mode, modelId)), cooldownMemory[mode][modelId] || 0);
    }

    function getLegacyEnd(mode) {
        return readTime(CHAVES_LEGADAS[mode]);
    }

    function isModelLocked(modelId, mode = getGameMode()) {
        // Os modelos visuais liberados ficam livres durante os testes.
        if (MODELOS_LIBERADOS.has(modelId)) return false;
        // Honra o bloqueio global da versão anterior até ele expirar.
        return Date.now() < Math.max(getLegacyEnd(mode), getModelEnd(mode, modelId));
    }

    function anyModelAvailable(mode = getGameMode()) {
        return models.some(model => !isModelLocked(model.id, mode));
    }

    function allModelsAvailable(mode = getGameMode()) {
        return models.every(model => !isModelLocked(model.id, mode));
    }

    function formatTime(milliseconds) {
        const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
        return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    }

    function createAudio(filename) {
        const item = new Audio(filename.startsWith("../") ? filename : `./audio/${filename}`);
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
        if (!buffer || muted || !audioUnlocked || cycle !== audioCycle) return;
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
        if (muted || !audioUnlocked) return;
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
        if (muted || !audioUnlocked) return;
        claudeScannerAudio.onended = finishAnalysis;
        try {
            claudeScannerAudio.currentTime = 0;
            const promise = claudeScannerAudio.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* O áudio não interrompe a prévia visual. */ }
    }

    function stopScanner() {
        audioCycle += 1;
        scannerAudio.onended = null;
        try { scannerAudio.pause(); scannerAudio.currentTime = 0; }
        catch (_) { /* O efeito local pode ainda não ter carregado. */ }
        claudeScannerAudio.onended = null;
        try { claudeScannerAudio.pause(); claudeScannerAudio.currentTime = 0; }
        catch (_) { /* O áudio local pode ainda não ter carregado. */ }
        try { reverseAudioSource?.stop(); }
        catch (_) { /* A fonte invertida pode já ter terminado. */ }
        reverseAudioSource = null;
    }

    function toggleMute() {
        muted = !muted;
        elements.mute?.setAttribute("aria-pressed", String(muted));
        elements.mute?.setAttribute("aria-label", muted ? "Ativar som" : "Silenciar som");
        elements.mute?.setAttribute("title", muted ? "Ativar som" : "Silenciar som");
        elements.mute?.classList.toggle("is-muted", muted);
        if (muted) stopScanner();
    }

    function buildScanner() {
        const canvas = document.getElementById("gptParticleCanvas");
        const result = document.getElementById("gptScanResult");
        elements.grid.replaceChildren(canvas, result);
    }

    function buildProgress(selected) {
        elements.progressList.replaceChildren();
        selected.forEach((model, index) => {
            const item = document.createElement("li");
            item.className = "ai-progress-item is-running";
            item.dataset.model = model.id;
            const title = document.createElement("span");
            title.className = "ai-progress-title";
            const icon = document.createElement("img");
            icon.src = model.icon;
            icon.alt = "";
            const name = document.createElement("span");
            name.textContent = model.name;
            title.append(icon, name);
            const state = document.createElement("small");
            state.className = "ai-progress-state";
            state.textContent = model.id === "claude" ? "Teste visual" : "Carregando";
            const track = document.createElement("span");
            track.className = "ai-progress-track";
            track.setAttribute("role", "progressbar");
            track.setAttribute("aria-label", `${model.name}: ${model.id === "claude" ? "teste visual" : "carregamento visual"}`);
            track.setAttribute("aria-valuemin", "0");
            track.setAttribute("aria-valuemax", "100");
            track.setAttribute("aria-valuenow", "0");
            const fill = document.createElement("span");
            fill.className = "ai-progress-fill";
            fill.style.setProperty("--stage-duration", `${4.7 + index * 0.32}s`);
            track.append(fill);
            const detail = document.createElement("small");
            detail.className = "ai-progress-detail";
            detail.textContent = model.id === "claude"
                ? "Claude desconectado; sem histórico, exibe resultado local marcado como TESTE."
                : "Preparando etapa visual";
            item.append(title, state, track, detail);
            elements.progressList.append(item);
        });
    }

    function clearTimers() {
        timelineTimeouts.forEach(clearTimeout);
        scanTimeouts.forEach(clearTimeout);
        timelineTimeouts = [];
        scanTimeouts = [];
    }

    function startScannerTimeline() {
        const claudeVisualTest = selectedStages.some(model => model.id === "claude");
        if (elements.scannerCount && claudeVisualTest) {
            elements.scannerCount.textContent = "PARTÍCULAS CLAUDE · TESTE VISUAL";
        }
        elements.grid.dataset.model = selectedStages.length === 1 ? selectedStages[0].id : "gpt";
        elements.grid.classList.add("is-running");
        if (claudeVisualTest) {
            timelineTimeouts.push(window.setTimeout(
                () => elements.grid.classList.add("is-final-scanning"),
                DURACAO_CLAUDE_PARTICULAS
            ));
            timelineTimeouts.push(window.setTimeout(
                () => elements.grid.classList.add("is-clearing"),
                DURACAO_CLAUDE_PARTICULAS + DURACAO_CLAUDE_VARREDURA
            ));
        }
        timelineTimeouts.push(window.setTimeout(() => {
            elements.status.textContent = claudeVisualTest
                ? "Teste visual em andamento; nenhuma chamada foi feita ao Claude."
                : "Conferindo as etapas selecionadas...";
        }, 1900));
        timelineTimeouts.push(window.setTimeout(() => {
            elements.status.textContent = claudeVisualTest
                ? "Finalizando a prévia visual do Claude..."
                : "Finalizando o carregamento visual...";
        }, DURACAO_SCANNER));
        timelineTimeouts.push(window.setTimeout(
            finishAnalysis,
            claudeVisualTest ? DURACAO_CLAUDE_FALLBACK : DURACAO_EFETIVA
        ));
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
            elements.status.textContent = "Modo teste: entrada e percentual aleatórios, sem histórico real conectado.";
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
        const base = mode === "football" ? "resultados categóricos sem empate" : "resultados categóricos";
        elements.status.textContent = `Frequências observadas em ${distribution.total} ${base}; não são previsão.`;
    }

    function renderScannerResult(distribution, mode, allowDemo = true) {
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const kicker = box?.querySelector(".gpt-scan-result__kicker");
        if (!box || !winner || !secondary) return;
        box.classList.remove("is-banca", "is-player", "is-unavailable");

        if (!distribution) {
            if (!allowDemo) {
                box.classList.add("is-unavailable");
                winner.textContent = "SEM HISTÓRICO REAL";
                secondary.textContent = "Percentuais indisponíveis";
                if (kicker) kicker.textContent = "PRÉVIA CLAUDE · DADOS NÃO CONECTADOS";
                box.hidden = false;
                elements.grid.classList.add("has-result");
                return;
            }
            const randomBytes = new Uint32Array(2);
            crypto.getRandomValues(randomBytes);
            const winnerIsPrimary = randomBytes[0] % 2 === 0;
            const winnerPercent = 88 + (randomBytes[1] % 10);
            const primaryLabel = mode === "football" ? "MANDANTE" : "BANCA";
            const secondaryLabel = mode === "football" ? "VISITANTE" : "PLAYER";
            const winnerLabel = winnerIsPrimary ? primaryLabel : secondaryLabel;
            const loserLabel = winnerIsPrimary ? secondaryLabel : primaryLabel;
            winner.innerHTML = `${winnerLabel} <b>${winnerPercent}%</b>`;
            secondary.textContent = `${loserLabel} ${100 - winnerPercent}%`;
            box.classList.add(/PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel) ? "is-player" : "is-banca");
            if (kicker) {
                const modelId = elements.grid.dataset.model;
                const modelName = modelId === "deepseek" ? "DEEPSEEK" : modelId === "claude" ? "CLAUDE" : "GPT";
                kicker.textContent = `RESULTADO ${modelName} · TESTE`;
            }
        } else {
            const primaryWins = distribution.primaryPercent >= distribution.secondaryPercent;
            const winnerLabel = primaryWins ? distribution.primaryLabel : distribution.secondaryLabel;
            const winnerPercent = primaryWins ? distribution.primaryPercent : distribution.secondaryPercent;
            const secondaryLabel = primaryWins ? distribution.secondaryLabel : distribution.primaryLabel;
            const secondaryPercent = primaryWins ? distribution.secondaryPercent : distribution.primaryPercent;
            winner.innerHTML = `${winnerLabel} <b>${winnerPercent}%</b>`;
            secondary.textContent = `${secondaryLabel} ${secondaryPercent}%`;
            box.classList.add(/PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel) ? "is-player" : "is-banca");
            if (kicker) {
                const modelId = elements.grid.dataset.model;
                kicker.textContent = modelId === "claude"
                    ? "FREQUÊNCIAS LOCAIS · PRÉVIA CLAUDE"
                    : modelId === "deepseek" ? "RESULTADO DEEPSEEK" : "RESULTADO CHATGPT";
            }
        }
        box.hidden = false;
        elements.grid.classList.add("has-result");
    }

    function markSelectedCards(ids, active) {
        document.querySelectorAll(".model-option[data-model]").forEach(card => {
            const id = card.dataset.model;
            card.classList.toggle("is-loading", Boolean(active && (id === "all" ? ids.length === models.length : ids.includes(id))));
        });
    }

    function updateSelectionControls() {
        const mode = getGameMode();
        elements.host.dataset.gameMode = mode;
        const checked = $("input[name='analysisModel']:checked");
        document.querySelectorAll(".model-option[data-model]").forEach(card => {
            const id = card.dataset.model;
            const input = $("input", card);
            const copy = $(".model-copy small", card);
            const locked = !MODELOS_LIBERADOS.has(id) || isModelLocked(id, mode);
            const remaining = id === "all"
                ? Math.max(0, ...models.map(model => getModelEnd(mode, model.id) - Date.now()), getLegacyEnd(mode) - Date.now())
                : Math.max(getLegacyEnd(mode), getModelEnd(mode, id)) - Date.now();
            if (input) input.disabled = running || locked;
            card.classList.toggle("is-locked", locked);
            if (copy) {
                if (id === "claude") copy.textContent = "Teste visual · IA desconectada";
                else copy.textContent = locked
                    ? (MODELOS_LIBERADOS.has(id) ? `Bloqueada · ${formatTime(remaining)}` : "Disponível em breve")
                    : "Disponível";
            }
        });

        if (!running && checked && !MODELOS_LIBERADOS.has(checked.value)) {
            checked.checked = false;
        }
        syncHostModelIcon(checked?.value);
        const canRun = Boolean(checked && MODELOS_LIBERADOS.has(checked.value) && !isModelLocked(checked.value, mode));
        elements.generate.disabled = running || !canRun;
        if (running) {
            elements.generate.textContent = selectedStages.some(model => model.id === "claude")
                ? "TESTE VISUAL EM ANDAMENTO..."
                : "ANÁLISE EM ANDAMENTO...";
        } else if (!canRun) {
            const modelId = checked?.value;
            const remaining = Math.max(0, Math.max(getLegacyEnd(mode), getModelEnd(mode, modelId || MODELO_LIBERADO)) - Date.now());
            elements.generate.textContent = modelId === "deepseek" ? "ANALISAR DEEPSEEK" : "ANALISAR CHATGPT";
            elements.status.textContent = MODELOS_LIBERADOS.has(modelId)
                ? `O ${modelId === "deepseek" ? "DeepSeek" : "ChatGPT"} está em intervalo de ${formatTime(remaining)}.`
                : "Selecione o ChatGPT ou DeepSeek para iniciar a Análise Certeira.";
        } else if (checked?.value === "claude") {
            elements.generate.innerHTML = "<span aria-hidden='true'>✦</span> TESTAR CLAUDE";
            elements.status.textContent = claudePreviewCompleted
                ? analysisResults
                    ? `Frequências observadas em ${analysisResults.total} resultados categóricos; não são previsão. Claude não foi consultado.`
                    : "Prévia concluída. Resultado demonstrativo identificado como TESTE; não é resposta do Claude."
                : "Teste visual. O resultado final usa a lógica local do módulo; Claude não está conectado.";
        } else if (selectedStages.length && analysisResults !== null) {
            elements.generate.innerHTML = "<span aria-hidden='true'>✦</span> GERAR NOVA ANÁLISE";
        } else {
            elements.generate.innerHTML = "<span aria-hidden='true'>✦</span> GERAR ANÁLISE";
        }
    }

    function startModelCooldowns() {
        if (selectedStages.some(model => MODELOS_LIBERADOS.has(model.id))) {
            clearInterval(cooldownInterval);
            updateSelectionControls();
            return;
        }
        const mode = analysisMode;
        const unlockAt = Date.now() + BLOQUEIO_IA;
        selectedStages.forEach(model => writeTime(keyFor(mode, model.id), unlockAt, mode, model.id));
        updateSelectionControls();
        clearInterval(cooldownInterval);
        cooldownInterval = window.setInterval(() => {
            updateSelectionControls();
            if (["mega", "football"].every(mode => allModelsAvailable(mode))) clearInterval(cooldownInterval);
        }, 1000);
    }

    function setHostRunning(value) {
        try { hostContext.widget?.classList.toggle("is-running", Boolean(value)); }
        catch (_) { /* O painel pode ser aberto fora do contêiner principal. */ }
    }

    function finishAnalysis() {
        if (!running) return;
        const claudeVisualTest = selectedStages.some(model => model.id === "claude");
        running = false;
        claudePreviewCompleted = claudeVisualTest;
        stopScanner();
        clearTimers();
        elements.grid.classList.remove("is-running", "is-final-scanning", "is-clearing");
        elements.grid.querySelectorAll(".is-scanning").forEach(dot => dot.classList.remove("is-scanning"));
        elements.progressList.querySelectorAll(".ai-progress-item").forEach(item => {
            item.classList.remove("is-running");
            item.classList.add("is-complete");
            const state = $(".ai-progress-state", item);
            if (state) state.textContent = item.dataset.model === "claude" ? "Prévia concluída" : "100% · Concluída";
            const detail = $(".ai-progress-detail", item);
            if (detail && item.dataset.model === "claude") {
                detail.textContent = analysisResults
                    ? "Frequências observadas no histórico local; Claude não foi consultado."
                    : "Resultado demonstrativo de teste sem histórico real; Claude não foi consultado.";
            }
            const track = $("[role='progressbar']", item);
            track?.setAttribute("aria-valuenow", "100");
        });
        document.querySelectorAll(".model-option.is-loading").forEach(card => {
            card.classList.remove("is-loading");
            card.classList.add("is-loaded");
        });
        markSelectedCards([], false);
        elements.status.textContent = claudeVisualTest
            ? analysisResults
                ? `Frequências observadas em ${analysisResults.total} resultados categóricos; não são previsão. Claude não foi consultado.`
                : "Prévia concluída. Resultado demonstrativo identificado como TESTE; não é resposta do Claude."
            : "Etapas concluídas.";
        renderScannerResult(analysisResults, analysisMode);
        if (!claudeVisualTest) {
            renderResult(analysisResults, analysisMode);
        }
        setHostRunning(false);
        startModelCooldowns();
    }

    function startAnalysis() {
        if (running) return;
        const mode = getGameMode();
        const selectedValue = $("input[name='analysisModel']:checked")?.value || "all";
        const chosen = selectedValue === "all" ? models : models.filter(model => model.id === selectedValue);
        if (!chosen.length || chosen.some(model => isModelLocked(model.id, mode))) {
            updateSelectionControls();
            return;
        }

        analysisMode = mode;
        selectedStages = chosen;
        claudePreviewCompleted = false;
        analysisResults = calculateDistribution(mode);
        running = true;
        clearTimers();
        elements.scanner.hidden = false;
        elements.progress.hidden = false;
        if (elements.result) elements.result.hidden = true;
        if (elements.outcomeGrid) elements.outcomeGrid.hidden = true;
        if (elements.empty) elements.empty.hidden = true;
        const scanResult = document.getElementById("gptScanResult");
        if (scanResult) scanResult.hidden = true;
        elements.grid.classList.remove("has-result");
        elements.grid.classList.remove("is-final-scanning", "is-clearing");
        elements.status.textContent = selectedValue === "claude"
            ? "Teste visual do scanner. Áudio local em execução; Claude não será consultado."
            : "Preparando o scanner...";
        buildScanner();
        buildProgress(selectedStages);
        markSelectedCards(selectedStages.map(model => model.id), true);
        updateSelectionControls();
        setHostRunning(true);
        if (selectedValue === "claude") {
            unlockAudio();
            playClaudeScannerAudio();
        } else {
            unlockAudio();
            playScanner();
        }
        startScannerTimeline();
    }

    function updateForGameMode() {
        if (running) return;
        updateSelectionControls();
    }

    function closePanel() {
        if (running) stopScanner();
        elements.grid.classList.remove("is-running");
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
        const summary = widget.querySelector(".certeira-float-button");
        summary?.addEventListener("click", event => {
            if (running) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }, true);
        try {
            hostContext.window?.addEventListener("goplay:game-mode-changed", updateForGameMode);
            hostContext.window?.addEventListener("storage", updateForGameMode);
        } catch (_) { /* Eventos externos são opcionais. */ }
    }

    document.querySelectorAll("input[name='analysisModel']").forEach(input => {
        input.addEventListener("change", updateSelectionControls);
    });
    elements.generate.addEventListener("click", startAnalysis);
    elements.close?.addEventListener("click", closePanel);
    elements.mute?.addEventListener("click", toggleMute);
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closePanel(); });
    installHostGuards();
    updateSelectionControls();
})();
