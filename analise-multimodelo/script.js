"use strict";

(() => {
    const MODELO_LIBERADO = "gpt";
    const MAX_SENSORES = 30;
    const DURACAO_ANALISE = 6000;
    const DURACAO_SCANNER = 5200;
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
    let muted = false;
    let audioUnlocked = false;
    let cooldownInterval = null;
    let scanTimeouts = [];
    let timelineTimeouts = [];
    let analysisResults = null;
    let analysisDone = false;

    const scannerAudio = createAudio("../scanner-sound.mp3");

    let reverseAudioContext = null;
    let reverseAudioBuffer = null;
    let reverseAudioSource = null;
    let audioCycle = 0;

    function getHostContext() {
        try {
            const parentWindow = window.parent !== window ? window.parent : null;
            const parentDocument = parentWindow?.document || null;

            return {
                window: parentWindow,
                document: parentDocument,
                widget: parentDocument?.querySelector(".certeira-widget") || null
            };
        } catch (_) {
            return { window: null, document: null, widget: null };
        }
    }

    function getGameMode() {
        try {
            return hostContext.document?.documentElement.dataset.gameMode === "football"
                ? "football"
                : "mega";
        } catch (_) {
            return "mega";
        }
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
        try {
            return Number(localStorage.getItem(key)) || 0;
        } catch (_) {
            return 0;
        }
    }

    function writeTime(key, value, mode, modelId) {
        cooldownMemory[mode][modelId] = value;

        try {
            localStorage.setItem(key, String(value));
        } catch (_) {}
    }

    function getModelEnd(mode, modelId) {
        return Math.max(
            readTime(keyFor(mode, modelId)),
            cooldownMemory[mode][modelId] || 0
        );
    }

    function getLegacyEnd(mode) {
        return readTime(CHAVES_LEGADAS[mode]);
    }

    function isModelLocked(modelId, mode = getGameMode()) {
        if (modelId === MODELO_LIBERADO) return false;

        return Date.now() < Math.max(
            getLegacyEnd(mode),
            getModelEnd(mode, modelId)
        );
    }

    function allModelsAvailable(mode = getGameMode()) {
        return models.every(model => !isModelLocked(model.id, mode));
    }

    function formatTime(milliseconds) {
        const seconds = Math.max(0, Math.ceil(milliseconds / 1000));

        return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    }

    function createAudio(filename) {
        const item = new Audio(
            filename.startsWith("../") ? filename : `./audio/${filename}`
        );

        item.preload = "auto";
        item.loop = false;
        item.volume = 0.38;

        item.addEventListener("error", () => {
            item.dataset.available = "false";
        });

        item.load();
        return item;
    }

    function unlockAudio() {
        audioUnlocked = true;
    }

    async function prepareReverseAudio() {
        if (reverseAudioBuffer) return reverseAudioBuffer;

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return null;

        try {
            reverseAudioContext ||= new AudioContextClass();

            const response = await fetch("../scanner-sound.mp3", {
                cache: "force-cache"
            });

            const encoded = await response.arrayBuffer();
            const decoded = await reverseAudioContext.decodeAudioData(encoded);

            const reversed = reverseAudioContext.createBuffer(
                decoded.numberOfChannels,
                decoded.length,
                decoded.sampleRate
            );

            for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
                const source = decoded.getChannelData(channel);
                const target = reversed.getChannelData(channel);

                for (let index = 0; index < source.length; index++) {
                    target[index] = source[source.length - index - 1];
                }
            }

            reverseAudioBuffer = reversed;
            return reversed;
        } catch (_) {
            return null;
        }
    }

    async function playReverseScannerAudio(cycle) {
        const buffer = await prepareReverseAudio();

        if (!buffer || muted || !audioUnlocked || cycle !== audioCycle) return;

        try {
            await reverseAudioContext.resume();

            reverseAudioSource?.stop();
            reverseAudioSource = reverseAudioContext.createBufferSource();

            const gain = reverseAudioContext.createGain();
            gain.gain.value = 0.38;

            reverseAudioSource.buffer = buffer;
            reverseAudioSource.loop = true;

            reverseAudioSource.connect(gain).connect(
                reverseAudioContext.destination
            );

            reverseAudioSource.start();
        } catch (_) {}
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
        } catch (_) {}
    }

    function stopScanner() {
        audioCycle += 1;
        scannerAudio.onended = null;

        try {
            scannerAudio.pause();
            scannerAudio.currentTime = 0;
        } catch (_) {}

        try {
            reverseAudioSource?.stop();
        } catch (_) {}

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
            state.textContent = "Carregando";

            const track = document.createElement("span");
            track.className = "ai-progress-track";

            track.setAttribute("role", "progressbar");
            track.setAttribute("aria-label", `${model.name}: carregamento visual`);
            track.setAttribute("aria-valuemin", "0");
            track.setAttribute("aria-valuemax", "100");
            track.setAttribute("aria-valuenow", "0");

            const fill = document.createElement("span");
            fill.className = "ai-progress-fill";

            fill.style.setProperty(
                "--stage-duration",
                `${4.7 + index * 0.32}s`
            );

            track.append(fill);

            const detail = document.createElement("small");
            detail.className = "ai-progress-detail";
            detail.textContent = "Preparando etapa visual";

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
        elements.grid.classList.add("is-running");

        timelineTimeouts.push(
            window.setTimeout(() => {
                elements.status.textContent = "Conferindo as etapas selecionadas...";
            }, 1900)
        );

        timelineTimeouts.push(
            window.setTimeout(() => {
                elements.status.textContent = "Finalizando o carregamento visual...";
            }, DURACAO_SCANNER)
        );

        timelineTimeouts.push(
            window.setTimeout(finishAnalysis, DURACAO_EFETIVA)
        );
    }

    function normalizeOutcome(value, mode) {
        const text = String(value ?? "").trim().toLocaleLowerCase("pt-BR");

        if (mode === "football") {
            if (["mandante", "home", "casa", "local"].includes(text)) return "primary";
            if (["visitante", "away", "fora"].includes(text)) return "secondary";
            return null;
        }

        if (["banca", "banker", "bank", "banco"].includes(text)) return "primary";
        if (["player", "jogador", "jogadora"].includes(text)) return "secondary";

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
            }).filter(Boolean).slice(-MAX_SENSORES);

        } catch (_) {
            return [];
        }
    }

    function calculateDistribution(mode) {
        const outcomes = getOutcomeHistory(mode);

        if (!outcomes.length) return null;

        const primaryCount = outcomes.filter(
            outcome => outcome === "primary"
        ).length;

        const primaryPercent = Math.round(
            (primaryCount / outcomes.length) * 100
        );

        return {
            total: outcomes.length,
            primaryPercent,
            secondaryPercent: 100 - primaryPercent,
            primaryLabel: mode === "football" ? "MANDANTE" : "BANCA",
            secondaryLabel: mode === "football" ? "VISITANTE" : "PLAYER"
        };
    }

    window.GoPlayCerteira = {
        getOutcomeHistory,
        calculateDistribution
    };

    window.GoPlayMultimodelo = window.GoPlayCerteira;

    function renderResult(distribution, mode) {
        if (!elements.result) return;

        elements.result.hidden = false;

        elements.primaryLabel.textContent =
            mode === "football" ? "MANDANTE" : "BANCA";

        elements.secondaryLabel.textContent =
            mode === "football" ? "VISITANTE" : "PLAYER";

        if (!distribution) {
            elements.outcomeGrid.hidden = true;
            elements.empty.hidden = false;
            return;
        }

        elements.empty.hidden = true;
        elements.outcomeGrid.hidden = false;

        elements.primaryValue.textContent = `${distribution.primaryPercent}%`;
        elements.secondaryValue.textContent = `${distribution.secondaryPercent}%`;

        const primaryLeads =
            distribution.primaryPercent > distribution.secondaryPercent;

        const secondaryLeads =
            distribution.secondaryPercent > distribution.primaryPercent;

        elements.primary.classList.toggle("is-highlighted", primaryLeads);
        elements.primary.classList.toggle("is-deemphasized", secondaryLeads);

        elements.secondary.classList.toggle("is-highlighted", secondaryLeads);
        elements.secondary.classList.toggle("is-deemphasized", primaryLeads);
    }

    function renderScannerResult(distribution, mode) {
        const box = document.getElementById("gptScanResult");
        const winner = document.getElementById("gptScanResultWinner");
        const secondary = document.getElementById("gptScanResultSecondary");
        const kicker = box?.querySelector(".gpt-scan-result__kicker");

        if (!box || !winner || !secondary) return;

        box.classList.remove("is-banca", "is-player");

        if (!distribution) {
            winner.textContent = "DADOS INSUFICIENTES";
            secondary.textContent = "";
            if (kicker) kicker.textContent = "ANÁLISE CHATGPT";
            box.hidden = false;
            return;
        }

        const primaryWins =
            distribution.primaryPercent >= distribution.secondaryPercent;

        const winnerLabel = primaryWins
            ? distribution.primaryLabel
            : distribution.secondaryLabel;

        const winnerPercent = primaryWins
            ? distribution.primaryPercent
            : distribution.secondaryPercent;

        const secondaryLabel = primaryWins
            ? distribution.secondaryLabel
            : distribution.primaryLabel;

        const secondaryPercent = primaryWins
            ? distribution.secondaryPercent
            : distribution.primaryPercent;

        winner.textContent = `${winnerLabel} ${winnerPercent}%`;
        secondary.textContent = `${secondaryLabel} ${secondaryPercent}%`;

        box.classList.add(
            /PLAYER|JOGADOR|VISITANTE/i.test(winnerLabel)
                ? "is-player"
                : "is-banca"
        );

        if (kicker) kicker.textContent = "RESULTADO CHATGPT";

        box.hidden = false;
        elements.grid.classList.add("has-result");
    }

    function markSelectedCards(ids, active) {
        document.querySelectorAll(".model-option[data-model]").forEach(card => {
            const id = card.dataset.model;

            card.classList.toggle(
                "is-loading",
                Boolean(
                    active &&
                    (id === "all"
                        ? ids.length === models.length
                        : ids.includes(id))
                )
            );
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

            const locked = id !== MODELO_LIBERADO || isModelLocked(id, mode);

            const remaining = id === "all"
                ? Math.max(
                    0,
                    ...models.map(model => getModelEnd(mode, model.id) - Date.now()),
                    getLegacyEnd(mode) - Date.now()
                )
                : Math.max(
                    getLegacyEnd(mode),
                    getModelEnd(mode, id)
                ) - Date.now();

            if (input) input.disabled = running || locked;

            card.classList.toggle("is-locked", locked);

            if (copy) {
                copy.textContent = locked
                    ? (id === MODELO_LIBERADO
                        ? `Bloqueada · ${formatTime(remaining)}`
                        : "Disponível em breve")
                    : "Disponível";
            }
        });

        if (!running && checked && checked.value !== MODELO_LIBERADO) {
            checked.checked = false;
        }

        syncHostModelIcon(checked?.value);

        const canRun =
            checked?.value === MODELO_LIBERADO &&
            !isModelLocked(MODELO_LIBERADO, mode);

        elements.generate.disabled = running || !canRun;

        if (running) {
            elements.generate.textContent = "ANÁLISE EM ANDAMENTO...";
        } else if (!canRun) {
            const remaining = Math.max(
                0,
                Math.max(
                    getLegacyEnd(mode),
                    getModelEnd(mode, MODELO_LIBERADO)
                ) - Date.now()
            );

            elements.generate.textContent = "ANALISAR CHATGPT";

            elements.status.textContent =
                checked?.value === MODELO_LIBERADO
                    ? `O ChatGPT está em intervalo de ${formatTime(remaining)}.`
                    : "Selecione o ChatGPT para iniciar a análise.";
        } else if (selectedStages.length && analysisDone) {
            elements.generate.innerHTML =
                "<span aria-hidden='true'>✦</span> GERAR NOVA ANÁLISE";
        } else {
            elements.generate.innerHTML =
                "<span aria-hidden='true'>✦</span> GERAR ANÁLISE";
        }
    }

    function startModelCooldowns() {
        if (selectedStages.some(model => model.id === MODELO_LIBERADO)) {
            clearInterval(cooldownInterval);
            updateSelectionControls();
            return;
        }

        const mode = analysisMode;
        const unlockAt = Date.now() + BLOQUEIO_IA;

        selectedStages.forEach(model => {
            writeTime(keyFor(mode, model.id), unlockAt, mode, model.id);
        });

        updat