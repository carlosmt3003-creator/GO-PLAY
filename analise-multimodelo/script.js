"use strict";

(() => {
    const MAX_REGISTROS = 30;
    const DURACAO_ANIMACAO = 6100;
    const DURACAO_SCANNER = 5200;
    const DURACAO_RESULTADO = 30000;
    const BLOQUEIO = 30 * 60 * 1000;
    const CHAVE_LEGADA = "goplay_certeira_cooldown";
    const CHAVES_BLOQUEIO = {
        mega: "goplay_certeira_cooldown_mega",
        football: "goplay_certeira_cooldown_football"
    };
    const PREFERS_REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const DURACAO_EFETIVA = PREFERS_REDUCED_MOTION ? 0 : DURACAO_ANIMACAO;
    const CIRCUNFERENCIA = 2 * Math.PI * 45;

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
        overview: $("#resultOverview"),
        stats: $("#statsGrid"),
        empty: $("#emptyHistory"),
        recordCount: $("#recordCount"),
        sampleSummary: $("#sampleSummary"),
        ring: $("#countRingValue"),
        even: $("#evenCount"),
        odd: $("#oddCount"),
        streak: $("#currentStreak"),
        frequent: $("#mostFrequent")
    };

    if (!elements.host || !elements.generate || !elements.status || !elements.grid) return;

    const models = [
        { id: "deepseek", name: "DeepSeek", icon: "../img/deepseek.png", step: "Frequência observada" },
        { id: "gpt", name: "GPT", icon: "../img/gpt.png", step: "Paridade observada" },
        { id: "claude", name: "Claude", icon: "../img/claude.png", step: "Sequência histórica" },
        { id: "gemini", name: "Gemini", icon: "../img/gemini.png", step: "Consolidação local" }
    ];

    const hostContext = getHostContext();

    let running = false;
    let resultVisible = false;
    let selectedStages = [];
    let activeCooldownKey = getCooldownKey();
    const memoryCooldownEnds = { mega: 0, football: 0 };
    let cooldownInterval = null;
    let resultTimeout = null;
    let timelineTimeouts = [];
    let scanTimeouts = [];
    let muted = false;
    let audioUnlocked = false;

    const audio = {
        start: createAudio("audio_extraido-1.mp3", false, false),
        scan: createAudio("audio_extraido_2.mp3", true, true),
        complete: createAudio("audio_extraido_3.mp3", false, false)
    };

    function getHostContext() {
        try {
            const parentWindow = window.parent !== window ? window.parent : null;
            const parentDocument = parentWindow?.document || null;
            const widget = parentDocument?.querySelector(".certeira-widget") || null;
            return { window: parentWindow, document: parentDocument, widget };
        } catch (_) {
            return { window: null, document: null, widget: null };
        }
    }

    function getGameMode() {
        try {
            return hostContext.document?.documentElement.dataset.gameMode === "football" ? "football" : "mega";
        } catch (_) {
            return "mega";
        }
    }

    function getCooldownKey() {
        return CHAVES_BLOQUEIO[getGameMode()];
    }

    function readStorage(key) {
        try { return Number(localStorage.getItem(key)) || 0; }
        catch (_) { return 0; }
    }

    function writeStorage(key, value) {
        const mode = key === CHAVES_BLOQUEIO.football ? "football" : "mega";
        memoryCooldownEnds[mode] = value;
        try { localStorage.setItem(key, String(value)); }
        catch (_) { /* O bloqueio em memória ainda protege esta sessão. */ }
    }

    function removeStorage(key) {
        try { localStorage.removeItem(key); }
        catch (_) { /* O site continua utilizável se o armazenamento estiver indisponível. */ }
    }

    function migrateLegacyCooldown() {
        const legacyEnd = readStorage(CHAVE_LEGADA);
        const megaEnd = readStorage(CHAVES_BLOQUEIO.mega);
        if (legacyEnd > Date.now() && legacyEnd > megaEnd) {
            writeStorage(CHAVES_BLOQUEIO.mega, legacyEnd);
        }
        removeStorage(CHAVE_LEGADA);
    }

    function getEndTime() {
        const mode = getGameMode();
        const key = CHAVES_BLOQUEIO[mode];
        const saved = Math.max(readStorage(key), memoryCooldownEnds[mode]);
        const max = Date.now() + DURACAO_ANIMACAO + DURACAO_RESULTADO + BLOQUEIO;
        return Math.min(saved, max);
    }

    function isLocked() {
        return Date.now() < getEndTime();
    }

    function formatTime(milliseconds) {
        const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
        const minutes = Math.floor(seconds / 60);
        const remainder = seconds % 60;
        return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
    }

    // Fonte real esperada: array numérico em window.GOPLAY_ANALISE_HISTORICO,
    // ordenado do resultado mais antigo para o mais recente. O código atual do
    // painel não expõe uma sequência numérica de resultados; sem essa fonte,
    // a interface mantém o estado vazio e não cria valores de demonstração.
    function getHistorico() {
        let source;
        try {
            const owner = hostContext.window || window;
            const provider = owner.GOPLAY_ANALISE_HISTORICO;
            source = typeof provider === "function" ? provider() : provider;
        } catch (_) {
            return [];
        }

        if (!Array.isArray(source)) return [];
        return source.map(item => {
            if (typeof item === "number") return item;
            if (!item || typeof item !== "object") return NaN;
            const value = item.numero ?? item.number ?? item.valor ?? item.value;
            return value === "" || value == null ? NaN : Number(value);
        }).filter(Number.isSafeInteger);
    }

    function calcularEstatisticas(history) {
        const recent = history.slice(-MAX_REGISTROS).reverse();
        const total = recent.length;
        if (!total) {
            return { total: 0, recent: [], even: 0, odd: 0, streak: null, frequent: [] };
        }

        const even = recent.filter(value => value % 2 === 0).length;
        const odd = total - even;
        const firstParity = recent[0] % 2 === 0 ? "Par" : "Ímpar";
        let streakCount = 0;
        for (const value of recent) {
            const parity = value % 2 === 0 ? "Par" : "Ímpar";
            if (parity !== firstParity) break;
            streakCount++;
        }

        const frequencies = new Map();
        for (const value of recent) frequencies.set(value, (frequencies.get(value) || 0) + 1);
        const highestFrequency = Math.max(...frequencies.values());
        const frequent = [...frequencies.entries()]
            .filter(([, count]) => count === highestFrequency)
            .map(([value, count]) => ({ value, count }))
            .sort((a, b) => a.value - b.value);

        return {
            total,
            recent,
            even,
            odd,
            streak: { parity: firstParity, count: streakCount },
            frequent
        };
    }

    // Disponibiliza o cálculo puro para testes e futura integração com dados reais.
    window.GoPlayMultimodelo = { getHistorico, calcularEstatisticas };

    function createAudio(filename, preload, loop) {
        const item = new Audio(`./audio/${filename}`);
        item.preload = preload ? "auto" : "none";
        item.loop = loop;
        item.volume = filename === "audio_extraido_2.mp3" ? 0.22 : 0.34;
        item.addEventListener("error", () => { item.dataset.available = "false"; });
        if (preload) item.load();
        return item;
    }

    function unlockAudio() {
        audioUnlocked = true;
    }

    function playAudio(item) {
        if (muted || !audioUnlocked || !item) return;
        try {
            item.currentTime = 0;
            const promise = item.play();
            if (promise?.catch) promise.catch(() => {});
        } catch (_) { /* Áudio local ausente ou bloqueado não interrompe a análise. */ }
    }

    function stopAudio(item) {
        if (!item) return;
        try {
            item.pause();
            item.currentTime = 0;
        } catch (_) { /* Nada a fazer quando o recurso ainda não foi carregado. */ }
    }

    function stopAllAudio() {
        Object.values(audio).forEach(stopAudio);
    }

    function toggleMute() {
        muted = !muted;
        elements.mute?.setAttribute("aria-pressed", String(muted));
        elements.mute?.setAttribute("aria-label", muted ? "Ativar sons" : "Silenciar sons");
        elements.mute?.setAttribute("title", muted ? "Ativar sons" : "Silenciar sons");
        elements.mute?.classList.toggle("is-muted", muted);
        if (muted) stopAllAudio();
    }

    function buildScanner(stats) {
        elements.grid.replaceChildren();
        const values = stats?.recent || [];
        for (let index = 0; index < MAX_REGISTROS; index++) {
            const cell = document.createElement("span");
            const value = values[index];
            cell.className = `history-cell${value === undefined ? " is-empty" : ""}`;
            cell.setAttribute("role", "gridcell");
            cell.dataset.index = String(index);
            cell.textContent = value === undefined ? "—" : String(value);
            cell.setAttribute("aria-label", value === undefined
                ? `Posição ${index + 1}: sem registro`
                : `Resultado histórico ${index + 1}: ${value}`);
            elements.grid.append(cell);
        }
    }

    function buildProgress(selected) {
        elements.progressList.replaceChildren();
        selected.forEach(model => {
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

            const label = document.createElement("small");
            label.textContent = "Etapa visual";

            const track = document.createElement("span");
            track.className = "ai-progress-track";
            track.setAttribute("role", "progressbar");
            track.setAttribute("aria-label", `${model.name}: etapa visual de leitura local`);
            track.setAttribute("aria-valuemin", "0");
            track.setAttribute("aria-valuemax", "100");
            track.setAttribute("aria-valuenow", "0");
            const fill = document.createElement("span");
            fill.className = "ai-progress-fill";
            track.append(fill);

            const detail = document.createElement("small");
            detail.className = "ai-progress-detail";
            detail.textContent = model.step;
            item.append(title, label, track, detail);
            elements.progressList.append(item);
        });
    }

    function clearTimers() {
        timelineTimeouts.forEach(clearTimeout);
        scanTimeouts.forEach(clearTimeout);
        timelineTimeouts = [];
        scanTimeouts = [];
        clearTimeout(resultTimeout);
    }

    function startScannerTimeline() {
        const cells = [...elements.grid.querySelectorAll(".history-cell")];
        elements.grid.classList.add("is-running");
        const interval = cells.length ? DURACAO_SCANNER / cells.length : 0;

        cells.forEach((cell, index) => {
            const timeout = window.setTimeout(() => {
                cells[index - 1]?.classList.remove("is-scanning");
                cell.classList.add("is-scanning");
            }, Math.round(index * interval));
            scanTimeouts.push(timeout);
        });

        timelineTimeouts.push(window.setTimeout(() => {
            elements.status.textContent = "Organizando os registros históricos...";
        }, 1800));
        timelineTimeouts.push(window.setTimeout(() => {
            elements.status.textContent = "Calculando estatísticas locais...";
            stopAudio(audio.scan);
        }, DURACAO_SCANNER + 80));
        timelineTimeouts.push(window.setTimeout(finishAnalysis, DURACAO_EFETIVA));
    }

    function animateRing(count) {
        if (!elements.ring || !elements.recordCount) return;
        elements.ring.style.strokeDasharray = String(CIRCUNFERENCIA);
        elements.ring.style.strokeDashoffset = String(CIRCUNFERENCIA);
        const targetOffset = CIRCUNFERENCIA * (1 - count / MAX_REGISTROS);
        const duration = PREFERS_REDUCED_MOTION ? 0 : 900;
        const start = performance.now();

        function frame(now) {
            const progress = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            elements.recordCount.textContent = String(Math.round(count * eased));
            elements.ring.style.strokeDashoffset = String(CIRCUNFERENCIA + (targetOffset - CIRCUNFERENCIA) * eased);
            if (progress < 1) window.requestAnimationFrame(frame);
        }
        window.requestAnimationFrame(frame);
    }

    function renderResult(stats) {
        elements.result.hidden = false;
        if (!stats.total) {
            elements.overview.hidden = true;
            elements.stats.hidden = true;
            elements.empty.hidden = false;
            elements.status.textContent = "Histórico real indisponível; nenhuma estatística foi calculada.";
            return;
        }

        elements.empty.hidden = true;
        elements.overview.hidden = false;
        elements.stats.hidden = false;
        elements.even.textContent = String(stats.even);
        elements.odd.textContent = String(stats.odd);
        elements.streak.textContent = `${stats.streak.parity} × ${stats.streak.count}`;
        elements.frequent.textContent = `${stats.frequent.map(item => item.value).join(", ")} (${stats.frequent[0].count}x)`;
        elements.sampleSummary.textContent = `${stats.total} de ${MAX_REGISTROS} registros recentes`;
        elements.status.textContent = `Estatísticas calculadas sobre ${stats.total} ${stats.total === 1 ? "registro" : "registros"} do histórico.`;
        animateRing(stats.total);
    }

    function finishAnalysis() {
        if (!running) return;
        running = false;
        resultVisible = true;
        elements.grid.classList.remove("is-running");
        elements.grid.querySelectorAll(".is-scanning").forEach(cell => cell.classList.remove("is-scanning"));
        elements.progressList.querySelectorAll(".ai-progress-item").forEach(item => {
            item.classList.remove("is-running");
            item.classList.add("is-complete");
            const label = item.querySelector(".ai-progress-item > small");
            if (label) label.textContent = "Concluída";
            const track = item.querySelector("[role='progressbar']");
            track?.setAttribute("aria-valuenow", "100");
        });
        elements.generate.disabled = true;
        elements.generate.innerHTML = "ANÁLISE CONCLUÍDA";
        playAudio(audio.complete);
        renderResult(currentStats);
        setHostRunning(true);

        resultTimeout = window.setTimeout(() => {
            resultVisible = false;
            elements.scanner.hidden = true;
            elements.progress.hidden = true;
            elements.result.hidden = true;
            elements.generate.innerHTML = "<span aria-hidden='true'>✦</span> GERAR ANÁLISE";
            elements.status.textContent = "Aguardando nova análise.";
            elements.grid.replaceChildren();
            elements.progressList.replaceChildren();
            setHostRunning(false);
            startCooldown(analysisCooldownKey);
        }, DURACAO_RESULTADO);
    }

    let currentStats = null;
    let analysisCooldownKey = null;

    function startAnalysis() {
        if (running || resultVisible) return;
        if (isLocked()) {
            updateCooldown();
            return;
        }

        const selectedValue = $("input[name='analysisModel']:checked")?.value || "all";
        selectedStages = selectedValue === "all" ? models : models.filter(model => model.id === selectedValue);
        if (!selectedStages.length) return;

        activeCooldownKey = getCooldownKey();
        analysisCooldownKey = activeCooldownKey;
        currentStats = calcularEstatisticas(getHistorico());
        running = true;
        resultVisible = false;
        clearTimers();
        elements.scanner.hidden = false;
        elements.progress.hidden = false;
        elements.result.hidden = true;
        elements.generate.disabled = true;
        elements.generate.textContent = "ANÁLISE EM ANDAMENTO...";
        elements.status.textContent = "Lendo histórico...";
        buildScanner(currentStats);
        buildProgress(selectedStages);
        setHostRunning(true);

        const unlockTime = Date.now() + DURACAO_EFETIVA + DURACAO_RESULTADO + BLOQUEIO;
        writeStorage(analysisCooldownKey, unlockTime);
        unlockAudio();
        playAudio(audio.start);
        playAudio(audio.scan);
        startScannerTimeline();
    }

    function setHostRunning(value) {
        try { hostContext.widget?.classList.toggle("is-running", Boolean(value)); }
        catch (_) { /* O modo incorporado continua funcionando sem o contêiner pai. */ }
    }

    function runCooldownTimer() {
        clearInterval(cooldownInterval);
        updateCooldown();
        cooldownInterval = window.setInterval(updateCooldown, 1000);
    }

    function startCooldown(key = activeCooldownKey) {
        if (!key) return;
        const end = Date.now() + BLOQUEIO;
        activeCooldownKey = key;
        writeStorage(key, end);
        runCooldownTimer();
    }

    function updateCooldown() {
        if (running || resultVisible) return;
        const remaining = getEndTime() - Date.now();
        if (remaining <= 0) {
            unlock();
            return;
        }
        elements.generate.disabled = true;
        elements.generate.textContent = `BLOQUEADO · ${formatTime(remaining)}`;
        elements.status.textContent = `Aguarde ${formatTime(remaining)} para uma nova análise.`;
    }

    function unlock() {
        clearInterval(cooldownInterval);
        const mode = getGameMode();
        removeStorage(CHAVES_BLOQUEIO[mode]);
        memoryCooldownEnds[mode] = 0;
        elements.generate.disabled = false;
        elements.generate.innerHTML = "<span aria-hidden='true'>✦</span> GERAR ANÁLISE";
        elements.status.textContent = "Aguardando solicitação de análise.";
        if (hostContext.widget?.open) hostContext.widget.open = false;
    }

    function closePanel() {
        try {
            stopAudio(audio.scan);
            if (hostContext.widget) hostContext.widget.open = false;
        } catch (_) { /* A tela segue funcionando mesmo sem pai incorporador. */ }
    }

    function installHostGuards() {
        const widget = hostContext.widget;
        if (!widget) return;
        const summary = widget.querySelector(".certeira-float-button");
        summary?.addEventListener("click", event => {
            if (running || resultVisible) return;
            if (isLocked()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                widget.open = false;
                updateCooldown();
            }
        }, true);
        widget.addEventListener("toggle", () => {
            if (!widget.open && running) stopAudio(audio.scan);
        });

        try {
            hostContext.window?.addEventListener("goplay:game-mode-changed", () => {
                if (running || resultVisible) return;
                activeCooldownKey = getCooldownKey();
                if (isLocked()) runCooldownTimer();
                else unlock();
            });
        } catch (_) { /* O evento existe apenas no painel principal. */ }
    }

    elements.generate.addEventListener("click", startAnalysis);
    elements.close?.addEventListener("click", closePanel);
    elements.mute?.addEventListener("click", toggleMute);
    document.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closePanel();
    });

    migrateLegacyCooldown();
    installHostGuards();
    activeCooldownKey = getCooldownKey();
    if (isLocked()) runCooldownTimer();
})();
