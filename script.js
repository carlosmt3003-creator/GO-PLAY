"use strict";

/* ==========================================
   CONFIGURAÇÕES
========================================== */

const CONFIG = {
    scannerDuration: 7000,
    colorCooldown: 50000,
    doublesCooldown: 50000,
    whiteDiceMin: 66,
    whiteDiceMax: 88,
    blackDiceMin: 15,
    blackDiceMax: 27,
    tieMax: 3
};

/* ==========================================
   ELEMENTOS
========================================== */

const $ = selector => document.querySelector(selector);
const currentGameMode = () => document.documentElement.dataset.gameMode === "football" ? "football" : "mega";
const isFootballBlitzMode = () => currentGameMode() === "football";

const accessMessage = $("#accessMessage");
const accessTitle = $("#accessTitle");
const accessText = $("#accessText");
const doublesSummary = $("#doublesSummary");
const colorButton = $("#colorButton");
const doublesButton = $("#doublesButton");
const playerPercent = $("#playerPercent");
const tiePercent = $("#tiePercent");
const bankerPercent = $("#bankerPercent");
const colorSummary = $("#colorSummary");

const diceArea = $("#diceArea");
const dice = [...document.querySelectorAll(".dice")];

const urlForm = $("#urlForm");
const urlInput = $("#urlInput");
const siteFrame = $("#siteFrame");
const iframePlaceholder = $("#iframePlaceholder");
const iframeRegistrationFallback = $("#iframeRegistrationFallback");

let colorRunning = false;
let colorButtonStatus = "ANALISANDO";
let doublesButtonStatus = "ANALISANDO";
let doublesRunning = false;
let audioContext = null;
let navigationReady = false;

const MASTER_AUDIO_STORAGE_KEY = "goplay_master_audio_muted";
const masterAudioButton = $("#masterAudioButton");
function readGlobalAudioMuted() {
    try { return localStorage.getItem(MASTER_AUDIO_STORAGE_KEY) === "true"; }
    catch (_) { return false; }
}
let masterAudioMuted = readGlobalAudioMuted();

function syncMasterAudioButton() {
    if (!masterAudioButton) return;
    const enabled = !masterAudioMuted;
    masterAudioButton.classList.toggle("is-audio-on", enabled);
    masterAudioButton.setAttribute("aria-pressed", String(enabled));
    masterAudioButton.setAttribute("aria-label", "Som geral do GO PLAY");
    masterAudioButton.title = enabled ? "Som geral ligado — toque para silenciar" : "Som geral desligado — toque para ativar";
}

function setGlobalAudioMuted(value, persist = true) {
    masterAudioMuted = Boolean(value);
    if (persist) {
        try { localStorage.setItem(MASTER_AUDIO_STORAGE_KEY, String(masterAudioMuted)); }
        catch (_) { /* O controle local continua funcionando sem persistência. */ }
    }
    syncMasterAudioButton();
    if (typeof scannerSound !== "undefined" && typeof scannerSound.setMuted === "function") {
        scannerSound.setMuted(masterAudioMuted);
        if (!masterAudioMuted && (colorRunning || doublesRunning)) scannerSound.start(() => {});
    }
    if (masterAudioMuted && audioContext?.suspend) {
        const suspended = audioContext.suspend();
        suspended?.catch?.(() => {});
    }
    window.dispatchEvent(new CustomEvent("goplay:master-audio-muted", { detail: { muted: masterAudioMuted } }));
}

masterAudioButton?.addEventListener("click", () => setGlobalAudioMuted(!masterAudioMuted));
window.addEventListener("storage", event => {
    if (event.key === MASTER_AUDIO_STORAGE_KEY) setGlobalAudioMuted(event.newValue === "true", false);
});
setGlobalAudioMuted(masterAudioMuted, false);

/* ID do timeout do reset automático conforme o nível de gale.
   Guardado para poder cancelar agendamentos antigos e evitar
   que um reset dispare em cima de uma análise recém-gerada. */
let resetTimerId = null;
let liquidResetTimerId = null;

const STORAGE_KEY = "goplay_state";

const cooldowns = {
    colors: {
        deadline: 0,
        timer: null,
        button: colorButton,
        duration: CONFIG.colorCooldown,
        originalText: "GERAR ANÁLISE"
    },
    doubles: {
        deadline: 0,
        timer: null,
        button: doublesButton,
        duration: CONFIG.doublesCooldown,
        originalText: "GERAR ANÁLISE DE DUPLOS"
    }
};

/* ==========================================
   ESTADO SALVO
========================================== */

function loadSavedState() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}

function saveState(data) {
    try {
        const current = loadSavedState();
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ ...current, ...data })
        );
    } catch (error) {
        console.error("Erro ao salvar estado:", error);
    }
}

/* ==========================================
   ϟ GIRATÓRIO NOS BOTÕES DE ANÁLISE
   - analisando (VERIFICANDO / ANALISANDO): gira rápido
   - aguardando (AGUARDE Xs): gira devagar e suave
   - parado (GERAR ANÁLISE): sem giro
   A mudança de velocidade é contínua (sem pulo).
========================================== */

const BOLT_SPEED = { idle: 0, scan: 2.4, wait: 0.3 }; // voltas por segundo
function setBoltSpin(button, state) {
    const bolt = button._bolt;
    if (!bolt) return;

    button._boltState = state;

    // Informa ao CSS o estado atual do símbolo.
    button.dataset.bolt = state;

    const speed = BOLT_SPEED[state] || 0;
    const reduceMotion =
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!speed || reduceMotion || typeof bolt.animate !== "function") {
        if (button._boltAnim) {
            button._boltAnim.cancel();
            button._boltAnim = null;
        }
        return;
    }

    if (!button._boltAnim) {
        button._boltAnim = bolt.animate(
            [
                { transform: "rotate(0deg)" },
                { transform: "rotate(360deg)" }
            ],
            {
                duration: 1000,
                iterations: Infinity,
                easing: "linear"
            }
        );
    }

    button._boltAnim.updatePlaybackRate(speed);
}
function setButtonLabel(button, state, text) {
    if (!button) return;

    // Monta o conteúdo uma única vez. As atualizações seguintes
    // alteram somente o texto e a visibilidade dos pontos.
    if (
        !button._bolt ||
        !button._bolt.isConnected ||
        !button._label ||
        !button._label.isConnected ||
        !button._dots ||
        !button._dots.isConnected
    ) {
        const bolt = document.createElement("span");
        bolt.className = "btn-bolt";
        bolt.setAttribute("aria-hidden", "true");
        bolt.textContent = "ϟ";

        const label = document.createElement("span");
        label.className = "btn-label";

        const dots = document.createElement("span");
        dots.className = "analyzing-dots btn-analyzing-dots";
        dots.setAttribute("aria-hidden", "true");

        for (let i = 0; i < 3; i++) {
            dots.appendChild(document.createElement("i"));
        }

        button.textContent = "";
        button.append(bolt, label, dots);

        button._bolt = bolt;
        button._label = label;
        button._dots = dots;
        button._boltAnim = null;
        button._boltState = null;
    }

    button._label.textContent = text;

    // Exibe os pontos durante os estados de análise/verificação.
    button._dots.hidden = state !== "scan";

    setBoltSpin(button, state);
}
/* ==========================================
   COOLDOWNS (salvos no navegador)
========================================== */

const COOLDOWN_STORAGE_KEY = "goplay_cooldowns";

function loadCooldowns() {
    try {
        return JSON.parse(localStorage.getItem(COOLDOWN_STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}

function saveCooldownDeadline(type, deadline) {
    try {
        const saved = loadCooldowns();

        if (deadline > 0) saved[type] = deadline;
        else delete saved[type];

        localStorage.setItem(COOLDOWN_STORAGE_KEY, JSON.stringify(saved));
    } catch (error) {
        console.error("Erro ao salvar cooldown:", error);
    }
}

function getCooldownRemaining(type) {
    const cooldown = cooldowns[type];
    if (!cooldown) return 0;
    return Math.max(0, cooldown.deadline - Date.now());
}

function isCooldownActive(type) {
    return getCooldownRemaining(type) > 0;
}

function startCooldown(type, savedDeadline = 0) {
    const cooldown = cooldowns[type];
    if (!cooldown || !cooldown.button) return;

    if (cooldown.timer) clearInterval(cooldown.timer);

    cooldown.deadline = savedDeadline || (Date.now() + cooldown.duration);
    saveCooldownDeadline(type, cooldown.deadline);
    cooldown.button.disabled = true;

    function update() {
        const remaining = getCooldownRemaining(type);

        if (remaining <= 0) {
            clearInterval(cooldown.timer);
            cooldown.timer = null;
            cooldown.deadline = 0;
            saveCooldownDeadline(type, 0);
            setButtonLabel(cooldown.button, "idle", cooldown.originalText);
            updateAnalysisAccess();
            return;
        }

        const seconds = Math.ceil(remaining / 1000);

        if (
            (type === "colors" && colorRunning) ||
            (type === "doubles" && doublesRunning)
        ) {
            setButtonLabel(
                cooldown.button,
                "scan",
                type === "colors" ? colorButtonStatus : doublesButtonStatus
            );
        } else {
            setButtonLabel(cooldown.button, "wait", `AGUARDE ${seconds}s`);
        }

        cooldown.button.disabled = true;
    }

    update();
    cooldown.timer = setInterval(update, 200);
}

/* Retoma os bloqueios salvos quando a página é carregada */
function restoreCooldowns() {
    const saved = loadCooldowns();

    Object.keys(cooldowns).forEach(type => {
        const cooldown = cooldowns[type];
        let deadline = Number(saved[type]) || 0;

        // Evita prazo absurdo (dado corrompido ou relógio alterado)
        deadline = Math.min(deadline, Date.now() + cooldown.duration);

        if (deadline > Date.now()) {
            startCooldown(type, deadline);
        } else {
            saveCooldownDeadline(type, 0);
        }
    });
}

/* ==========================================
   MENSAGENS
========================================== */

function showAccessMessage(title, message, type = "") {
    if (!accessMessage) return;
    if (accessTitle) accessTitle.textContent = title;
    if (accessText) accessText.textContent = message;
    accessMessage.className = "access-message";
    if (type) accessMessage.classList.add(type);
}

/* ==========================================
   CONTROLE DE ACESSO
========================================== */

function updateAnalysisAccess() {
    window.aplicarBloqueioHorarios?.();

    const hasUrl = Boolean(
        siteFrame &&
        siteFrame.src &&
        siteFrame.src !== "about:blank"
    );

    // Controle de rodadas (rodadas.js): só libera a análise com a rodada aberta.
    // Os limites de cooldown/plano abaixo continuam valendo de forma independente.
    const roundOpen = window.GOPlayRounds ? window.GOPlayRounds.podeOperar() : true;

    const canUseAnalysis = navigationReady && hasUrl && roundOpen;

    if (colorButton) {
        colorButton.disabled =
            !canUseAnalysis ||
            colorRunning ||
            isCooldownActive("colors");
    }

    if (doublesButton) {
        doublesButton.disabled =
            !canUseAnalysis ||
            doublesRunning ||
            isCooldownActive("doubles");
    }
}

/* ==========================================
   AUXILIARES
========================================== */

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/* ==========================================
   RESET AUTOMÁTICO CONFORME O NÍVEL DE GALE
   Guarda o ID do timeout para cancelar
   agendamentos antigos e evitar que um reset
   dispare em cima de uma análise recém-gerada.
========================================== */

const ANALYSIS_RESET_DELAYS = Object.freeze({
    "SEM GALE": 25_000,
    "G1": 30_000,
    "G2": 30_000
});
const DEFAULT_ANALYSIS_RESET_DELAY = 40_000;

function resetAnalysisAfterDelay(level = null) {
    const delay = ANALYSIS_RESET_DELAYS[level] ?? DEFAULT_ANALYSIS_RESET_DELAY;

    // Cancela qualquer reset pendente antes de agendar um novo
    if (resetTimerId !== null) {
        clearTimeout(resetTimerId);
        resetTimerId = null;
    }

    resetTimerId = setTimeout(() => {
        resetTimerId = null;

        const finishColorReset = () => {
            if (liquidResetTimerId !== null) {
                clearTimeout(liquidResetTimerId);
                liquidResetTimerId = null;
            }
            colorSummary?.classList.add("hidden");
            window.dispatchEvent(new CustomEvent("goplay:analysis-reset"));
        };

        const colorPanel = document.querySelector(".color-panel");
        colorPanel?.classList.add("resetting-results");
        if (colorPanel) void colorPanel.offsetWidth;

        // No reset, volta direto ao estado vazio; apenas a subida do resultado anima.
        document.querySelectorAll(".color-card").forEach(card => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });

        document.querySelectorAll(".color-panel .ca-card-fill").forEach(fill => {
            fill.style.setProperty("--percent", "0%");
        });
        setPercentPlaceholder(playerPercent);
        setPercentPlaceholder(tiePercent);
        setPercentPlaceholder(bankerPercent);
        if (isFootballBlitzMode()) {
            liquidResetTimerId = window.setTimeout(finishColorReset, 750);
        } else {
            finishColorReset();
        }

        applyMultiplier(null);
        if (colorPanel) {
            void colorPanel.offsetWidth;
            requestAnimationFrame(() => colorPanel.classList.remove("resetting-results"));
        }

        // Reseta o Painel de Duplos.
        resetDice();
        doublesSummary?.classList.add("hidden");
        const doublesAiResults =
            document.getElementById("doublesAiResults");

        if (doublesAiResults) {
            doublesAiResults.innerHTML = "";
        }

    }, delay);
}

/* ==========================================
   ÁUDIO
========================================== */

async function getAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContext) audioContext = new AudioCtx();
    if (audioContext.state !== "running") await audioContext.resume();
    return audioContext;
}

async function playInterfaceSound() {
    if (masterAudioMuted) return;
    try {
        const ctx = await getAudioContext();
        if (!ctx || masterAudioMuted) return;

        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(1800, ctx.currentTime);
        gain.gain.setValueAtTime(0.035, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);

        oscillator.connect(gain);
        gain.connect(ctx.destination);

        oscillator.start();
        oscillator.stop(ctx.currentTime + 0.22);
    } catch (error) {
        console.error("Erro no áudio:", error);
    }
}

/* Função legada — não é mais chamada no fluxo. */
async function playScannerSound() {
    if (masterAudioMuted) return;
    try {
        const ctx = await getAudioContext();
        if (!ctx || masterAudioMuted) return;

        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(1450, ctx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(2100, ctx.currentTime + 0.09);

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.025, ctx.currentTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);

        oscillator.connect(gain);
        gain.connect(ctx.destination);

        oscillator.start();
        oscillator.stop(ctx.currentTime + 0.17);
    } catch (error) {
        console.error("Erro no som do scanner:", error);
    }
}

/* ==========================================
   API PÚBLICA — METADADOS DA ANÁLISE
========================================== */

const ANALYSIS_META = {
    level: "G1",
    protection: "EMPATE",
    multiplierLabel: null
};

const MULTIPLIER_STATES = {
    "BAIXA": "low",
    "MÉDIA": "medium",
    "ALTA":  "high"
};

function classifyMultiplier(percent) {
    if (percent == null || Number.isNaN(percent)) return null;
    if (percent < 60) return "BAIXA";
    if (percent < 80) return "MÉDIA";
    return "ALTA";
}
function stateFromLabel(label) {
    return MULTIPLIER_STATES[label] || "empty";
}

function applyMultiplier(labelOrPercent) {
    const box = document.getElementById("caMultiplierBox");
    const bar = document.getElementById("multiplierProgress");
    const levelEl = document.getElementById("multiplierLevel");
    const progressbar = document.getElementById("multiplierProgressbar");

    let label;
    if (typeof labelOrPercent === "string") label = labelOrPercent;
    else if (typeof labelOrPercent === "number") label = classifyMultiplier(labelOrPercent);
    else label = null;

    ANALYSIS_META.multiplierLabel = label;
    const state = stateFromLabel(label);

    if (box) {
        const hasResult = Boolean(label);
        box.hidden = !hasResult;
        box.classList.toggle("is-visible", hasResult);
    }

    if (bar) {
        bar.style.width = "";
        bar.dataset.state = state;
    }

    if (levelEl) {
        levelEl.textContent = label || "--";
        levelEl.dataset.state = state;
    }

    if (progressbar) {
        const ariaValue =
            state === "low"    ? 33  :
            state === "medium" ? 66  :
            state === "high"   ? 100 : 0;
        progressbar.setAttribute("aria-valuenow", String(ariaValue));
    }
}

window.GOPlay = window.GOPlay || {};
window.GOPlay.setAnalysisMeta = function (meta = {}) {
    if (typeof meta.level === "string") ANALYSIS_META.level = meta.level;
    if (typeof meta.protection === "string") ANALYSIS_META.protection = meta.protection;

    if (typeof meta.multiplierLabel === "string") {
        ANALYSIS_META.multiplierLabel = meta.multiplierLabel;
    } else if (meta.multiplierPercent != null) {
        ANALYSIS_META.multiplierLabel = classifyMultiplier(Number(meta.multiplierPercent));
    }

    const levelEl = document.getElementById("caAnalysisLevel");
    const modeLabelEl = document.getElementById("caAnalysisHeading");
    const protEl  = document.getElementById("caProtectionText");
    if (modeLabelEl) {
        modeLabelEl.textContent = ANALYSIS_META.level === "SEM GALE" ? "ANÁLISE" : "ANÁLISE COM";
    }
    if (levelEl) {
        levelEl.textContent = ANALYSIS_META.level;
        levelEl.classList.remove("ca-g1", "ca-g2", "ca-no-gale");
        if (ANALYSIS_META.level === "G1") levelEl.classList.add("ca-g1");
        else if (ANALYSIS_META.level === "G2") levelEl.classList.add("ca-g2");
        else if (ANALYSIS_META.level === "SEM GALE") levelEl.classList.add("ca-no-gale");
    }
    if (protEl) protEl.textContent = ANALYSIS_META.protection;

    if (ANALYSIS_META.multiplierLabel) {
        applyMultiplier(ANALYSIS_META.multiplierLabel);
    }
};

/* ==========================================
   SIMULAÇÃO VISUAL DE CORES
   - Modo sorteado a cada análise: SEM GALE, G1 ou G2
   - Percentual da vencedora (JOGADOR ou BANCA) depende do modo:
       SEM GALE: 55–60% | G1: 80–90% | G2: 88–97%
   - EMPATE sempre entre 0 e tieMax (3)
   - A outra opção (perdedora) fica com o restante
========================================== */

const GALE_MODES = [
    { label: "SEM GALE", min: 55, max: 60 },
    { label: "G1",        min: 80, max: 90 },
    { label: "G2",        min: 88, max: 97 }
];
const FOOTBALL_GALE_MODES = [
    { label: "SEM GALE", min: 55, max: 63 },
    { label: "G1",        min: 80, max: 90 },
    { label: "G2",        min: 88, max: 95 }
];

// Modo da análise atual (usado também para atualizar o painel "ANÁLISE COM ...").
let currentGaleMode = GALE_MODES[1];

function generateDemoPercentages() {
    // Sorteia o modo de gale desta análise
    const availableModes = isFootballBlitzMode() ? FOOTBALL_GALE_MODES : GALE_MODES;
    currentGaleMode = availableModes[randomInt(0, availableModes.length - 1)];

    // Sorteia qual entre JOGADOR e BANCA será a vencedora
    const vencedora = randomInt(0, 1) === 0 ? "player" : "banker";
    const perdedora = vencedora === "player" ? "banker" : "player";

    // Empate: sempre entre 0 e o máximo permitido (3)
    const tieMax = isFootballBlitzMode() ? 2 : CONFIG.tieMax;
    const tie = randomInt(0, tieMax);

    // Vencedora: dentro da faixa do modo, deixando pelo menos 1 para a perdedora
    const maxVencedora = Math.min(currentGaleMode.max, 100 - tie - 1);
    const vencedoraValor = randomInt(currentGaleMode.min, maxVencedora);

    const perdedoraValor = 100 - tie - vencedoraValor;

    const valores = {
        player: 0,
        tie: tie,
        banker: 0
    };

    valores[vencedora] = vencedoraValor;
    valores[perdedora] = perdedoraValor;

    return valores;
}

function setPercentPlaceholder(element) {
    if (!element) return;
    if (element._animFrame) {
        cancelAnimationFrame(element._animFrame);
        element._animFrame = null;
    }
    element.innerHTML = "--<small>%</small>";
}

function animateNumber(element, target) {
    if (!element) return;
    if (element._animFrame) cancelAnimationFrame(element._animFrame);
    element._animFrame = null;
    element.innerHTML = `${Number(target)}<small>%</small>`;
}

function showColorSummary(values) {
    const options = isFootballBlitzMode()
        ? [
            { name: "MANDANTE", value: Number(values.player), className: "player", fill: "#playerFill" },
            { name: "EMPATE", value: Number(values.tie), className: "tie", fill: "#tieFill" },
            { name: "VISITANTE", value: Number(values.banker), className: "banker", fill: "#bankerFill" }
        ]
        : [
            { name: "JOGADOR", value: Number(values.player), className: "player", fill: "#playerFill" },
            { name: "EMPATE", value: Number(values.tie), className: "tie", fill: "#tieFill" },
            { name: "BANCA", value: Number(values.banker), className: "banker", fill: "#bankerFill" }
        ];

    const highest = Math.max(...options.map(o => o.value));
    const winners = options.filter(o => o.value === highest);

    document.querySelectorAll(".color-card").forEach(card => {
        card.classList.remove("highest-percent");
    });

    options.forEach(option => {
        const card = document.querySelector(`.color-card.${option.className}`);
        const fill = document.querySelector(option.fill);

        let pct = Math.max(0, Math.min(100, option.value));

        if (option.className === "tie") {
            const maxTie = (isFootballBlitzMode() ? 2 : CONFIG.tieMax) || 3;
            pct = maxTie > 0
                ? Math.max(0, Math.min(100, (option.value / maxTie) * 100))
                : 0;
        }

        if (card) card.style.setProperty("--percent", `${pct}%`);
        if (fill) fill.style.setProperty("--percent", `${pct}%`);
    });

    winners.forEach(option => {
        const card = document.querySelector(`.color-card.${option.className}`);
        card?.classList.add("highest-percent");
    });

    const winner = $("#colorWinner");
    const description = $("#colorDescription");

    if (winner) {
        winner.innerHTML = "";
        winner.classList.remove("player", "banker", "tie", "neutral");

        if (winners.length > 1) {
            winner.classList.add("neutral");
            winner.textContent = `EMPATE TÉCNICO · ${highest}%`;
        } else {
            const w = winners[0];
            winner.classList.add(w.className);

            const nameSpan = document.createElement("span");
            nameSpan.textContent = w.name;

            const withSpan = document.createElement("span");
            withSpan.className = "ca2-with";
            withSpan.textContent = "COM";

            const pctSpan = document.createElement("span");
            pctSpan.textContent = `${highest}%`;

            winner.append(nameSpan, withSpan, pctSpan);
        }
    }

    if (description) description.textContent = "";

    // A chance é preparada junto com o resultado, mas só aparece depois
    // que o líquido termina de subir nas três caixas percentuais.
    ANALYSIS_META.multiplierLabel = ["BAIXA", "MÉDIA", "ALTA"][randomInt(0, 2)];
    window.setTimeout(() => applyMultiplier(ANALYSIS_META.multiplierLabel), 1200);

    colorSummary?.classList.remove("hidden");
    window.dispatchEvent(new CustomEvent("goplay:analysis-complete", {
        detail: { ...values, level: currentGaleMode.label, mode: currentGameMode() }
    }));
}

/* ==========================================
   ANÁLISE DE CORES COM SCANNER PROFISSIONAL
========================================== */

async function generateColorDemo() {
    if (!navigationReady) return;
    if (colorRunning) return;
    if (isCooldownActive("colors")) return;
    if (window.GOPlayRounds && !window.GOPlayRounds.podeOperar()) return;

    if (
        !colorButton ||
        !playerPercent ||
        !tiePercent ||
        !bankerPercent ||
        !colorSummary
    ) {
        console.error("Elementos das cores não encontrados.");
        return;
    }

    const colorResults = document.querySelector(".color-results");

    // Limite diário: cores e duplos dividem o mesmo saldo (limites.js).
    // Sem saldo, consumir() abre o aviso e devolve false.
    if (window.GOPlayLimits && !window.GOPlayLimits.consumir()) return;

    colorRunning = true;
    startCooldown("colors");
    updateAnalysisAccess();
    window.dispatchEvent(new CustomEvent("goplay:analysis-start", {
        detail: { mode: currentGameMode(), kind: "colors" }
    }));

    // Cancela qualquer reset pendente de uma análise anterior.
    // Sem isso, um timeout antigo podia disparar em cima do resultado
    // recém-gerado (o "bug de 1 ms").
    if (resetTimerId !== null) {
        clearTimeout(resetTimerId);
        resetTimerId = null;
    }
    if (liquidResetTimerId !== null) {
        clearTimeout(liquidResetTimerId);
        liquidResetTimerId = null;
    }

    try {
        colorSummary.classList.add("hidden");

        setPercentPlaceholder(playerPercent);
        setPercentPlaceholder(tiePercent);
        setPercentPlaceholder(bankerPercent);

        document.querySelectorAll(".color-card").forEach((card) => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });

        document.querySelectorAll(".ca-card-fill").forEach((fill) => {
            fill.style.setProperty("--percent", "0%");
        });

        applyMultiplier(null);

        const colorPanel = document.querySelector(".color-panel");
        const colorScanner = document.getElementById("colorScanner");
        const scannerStatus = document.getElementById("colorScannerStatus");
        const resultsBox = document.querySelector(".color-results");

        /* Textos e tempos copiados do vídeo (somam ~2,05s = duração do áudio) */
        const scannerStages = [
    { text: "ANALISANDO DADOS RECENTES", ms: 350 },
    { text: "CALCULANDO PROBABILIDADES", ms: 600 },
    { text: "PROCESSANDO DADOS DA MESA", ms: 400 },
    { text: "IA AVALIANDO TENDÊNCIA", ms: 700 }
];
        const setColorButton = (text) => {
            colorButtonStatus = text;
            setButtonLabel(colorButton, "scan", text);
        };

        resultsBox?.classList.remove("cs-reveal");
        colorPanel?.classList.add("is-scanning");

        /* Fase 1: botão cinza "VERIFICANDO..." com os cartões ainda visíveis */
        setColorButton("VERIFICANDO");

        /* Mantém a fonte/cálculo existente; apenas substitui a apresentação do processamento. */
        const values = generateDemoPercentages();
        window.GOPlay?.setAnalysisMeta?.({ level: currentGaleMode.label });

        /* Som começa já no clique: a parte forte do áudio cai quando o scanner aparece */
        if (
            typeof scannerSound !== "undefined" &&
            typeof scannerSound.start === "function"
        ) {
            try { scannerSound.start(() => {}); }
            catch (erro) { console.warn("Erro ao iniciar o som:", erro); }
        }

        await sleep(550);

        /* Fase 2: grade + feixe + caixa central */
        setColorButton("ANALISANDO");
        colorPanel?.classList.add("scan-active");

        if (colorScanner) {
            colorScanner.hidden = false;
            colorScanner.setAttribute("aria-busy", "true");
        }

        for (const stage of scannerStages) {
            if (scannerStatus) scannerStatus.textContent = stage.text;
            await sleep(stage.ms);
        }

        if (colorScanner) {
            colorScanner.hidden = true;
            colorScanner.setAttribute("aria-busy", "false");
        }
        colorPanel?.classList.remove("scan-active");

        /* Fase 3: resultado aparece saindo do blur */
        if (resultsBox) {
            void resultsBox.offsetWidth;
            resultsBox.classList.add("cs-reveal");
            setTimeout(() => resultsBox.classList.remove("cs-reveal"), 700);
        }

        animateNumber(playerPercent, values.player);
        animateNumber(tiePercent, values.tie);
        animateNumber(bankerPercent, values.banker);

        document.querySelectorAll(".color-card").forEach((card) => {
            card.classList.remove("updated");

            void card.offsetWidth;

            card.classList.add("updated");
        });

        await sleep(250);

        showColorSummary(values);

        // Mantém o resultado visível pelo tempo definido para o gale sorteado.
        resetAnalysisAfterDelay(currentGaleMode.label);

    } catch (error) {
        console.error("Erro nas cores:", error);
        setPercentPlaceholder(playerPercent);
        setPercentPlaceholder(tiePercent);
        setPercentPlaceholder(bankerPercent);
        colorSummary?.classList.add("hidden");
        document.querySelectorAll(".color-card").forEach(card => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });
        document.querySelectorAll(".color-panel .ca-card-fill").forEach(fill => {
            fill.style.setProperty("--percent", "0%");
        });
        const notifyAnalysisReset = () => window.dispatchEvent(new CustomEvent("goplay:analysis-reset"));
        if (isFootballBlitzMode()) window.setTimeout(notifyAnalysisReset, 750);
        else notifyAnalysisReset();

    } finally {
        if (
            typeof scannerSound !== "undefined" &&
            typeof scannerSound.stop === "function"
        ) {
            try {
                scannerSound.stop();
            } catch (erro) {
                console.warn("Erro ao parar o som:", erro);
            }
        }

        document.getElementById("colorScanner")?.setAttribute("aria-busy", "false");
        document.getElementById("colorScanner")?.setAttribute("hidden", "");
        document.querySelector(".color-panel")?.classList.remove("is-scanning", "scan-active");

        colorRunning = false;
        updateAnalysisAccess();
    }
}

colorButton?.addEventListener(
    "click",
    generateColorDemo
);

/* ==========================================
   DADOS - ESTADO INICIAL (RESTAURADO)
========================================== */

function resetDice() {
    if (!diceArea) return;

    diceArea.classList.remove("scanning", "scanned");

    dice.forEach((item) => {
        item.classList.remove("black-dice");
        item.classList.add("white-dice");

        const liquid = item.querySelector(".liquid");
        const diceItem = item.closest(".dice-item");
        const percentLabel = diceItem?.querySelector(".dice-percent");

        if (liquid) {
            liquid.style.transition = "none";
            liquid.style.height = "0%";

            void liquid.offsetWidth;

            liquid.style.transition =
                "height 1.2s cubic-bezier(.22,1,.36,1)";
        }

        if (diceItem) {
            diceItem.classList.remove(
                "dice-item-black",
                "dice-item-white"
            );
        }

        if (percentLabel) {
            percentLabel.textContent = "--%";
            percentLabel.classList.remove(
                "dice-percent-green",
                "dice-percent-red"
            );
        }
    });
}
function startDiceScanner() { diceArea?.classList.add("scanning"); }
function stopDiceScanner()  { diceArea?.classList.remove("scanning"); }

function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = randomInt(0, i);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}
function fillDice() {
    const blackIndexes = shuffleArray([0, 1, 2, 3, 4, 5])
        .slice(0, 3);

    const greenDiceResults = [];

    dice.forEach((item, index) => {
        const liquid = item.querySelector(".liquid");
        const diceItem = item.closest(".dice-item");
        const percentLabel = diceItem?.querySelector(".dice-percent");

        if (!liquid) return;

        const isBlack = blackIndexes.includes(index);
        const diceNumber = index + 1;

        let percent;

        if (isBlack) {
            percent = randomInt(15, 30);

            item.classList.remove("white-dice");
            item.classList.add("black-dice");

            diceItem?.classList.remove("dice-item-white");
            diceItem?.classList.add("dice-item-black");

            liquid.style.height = `${percent}%`;

            if (percentLabel) {
                percentLabel.textContent = `${percent}%`;
                percentLabel.classList.remove("dice-percent-green");
                percentLabel.classList.add("dice-percent-red");
            }
        } else {
            percent = randomInt(70, 88);

            item.classList.remove("black-dice");
            item.classList.add("white-dice");

            diceItem?.classList.remove("dice-item-black");
            diceItem?.classList.add("dice-item-white");

            liquid.style.height = `${percent}%`;

            if (percentLabel) {
                percentLabel.textContent = `${percent}%`;
                percentLabel.classList.remove("dice-percent-red");
                percentLabel.classList.add("dice-percent-green");
            }

            greenDiceResults.push({
                number: diceNumber,
                percent: percent
            });
        }
    });

    renderDoublesAISummary(greenDiceResults);
}
function renderDoublesAISummary(results) {
    const summary = document.getElementById("doublesSummary");
    const resultsContainer =
        document.getElementById("doublesAiResults");

    if (!summary || !resultsContainer) {
        return;
    }

    resultsContainer.innerHTML = results
        .map((item) => {
            return `
                <div class="doubles-ai-result">
                    <strong>${item.number}</strong>
                    <span>- ${item.percent}%</span>
                </div>
            `;
        })
        .join("");

    summary.classList.remove("hidden");
}

/* ==========================================
   ANÁLISE DE DUPLOS (com scanner novo)
========================================== */
async function generateDoublesDemo() {
    if (!navigationReady) return;
    if (doublesRunning) return;
    if (isCooldownActive("doubles")) return;
    if (window.GOPlayRounds && !window.GOPlayRounds.podeOperar()) return;

    if (!doublesButton || !diceArea || !doublesSummary) {
        console.error("Elementos dos duplos não encontrados.");
        return;
    }

    // Limite diário: cores e duplos dividem o mesmo saldo (limites.js).
    // Sem saldo, consumir() abre o aviso e devolve false.
    if (window.GOPlayLimits && !window.GOPlayLimits.consumir()) return;

    doublesRunning = true;
    startCooldown("doubles");
    updateAnalysisAccess();
    window.dispatchEvent(new CustomEvent("goplay:analysis-start", {
        detail: { mode: currentGameMode(), kind: "doubles" }
    }));

    // Cancela qualquer reset pendente de uma análise anterior.
    // Mesmo cuidado do fluxo de cores para evitar resets em cima
    // de uma análise recém-gerada.
    if (resetTimerId !== null) {
        clearTimeout(resetTimerId);
        resetTimerId = null;
    }

    try {
        doublesSummary.classList.add("hidden");
        resetDice();

        // Limpa a classe scanned de análises anteriores
        if (diceArea) {
            diceArea.classList.remove("scanned");
        }

        const doublesPanel = document.querySelector(".doubles-panel");
        const diceScanner = document.getElementById("diceScanner");
        const diceScannerStatus = document.getElementById("diceScannerStatus");

        /* Mesmos textos e tempos do scanner de cores (~2,05s = duração do áudio) */
        const scannerStages = [
            { text: "ANALISANDO DADOS RECENTES", ms: 350 },
            { text: "CALCULANDO PROBABILIDADES", ms: 600 },
            { text: "PROCESSANDO DADOS DA MESA", ms: 400 },
            { text: "IA AVALIANDO TENDÊNCIA",    ms: 700 }
        ];

        const setDoublesButton = (text) => {
            doublesButtonStatus = text;
            setButtonLabel(doublesButton, "scan", text);
        };

        diceArea.classList.remove("cs-reveal");
        doublesPanel?.classList.add("is-scanning");

        /* Fase 1: botão cinza "VERIFICANDO..." */
        setDoublesButton("VERIFICANDO");

        /* Som começa já no clique: a parte forte do áudio cai quando o scanner aparece */
        if (typeof scannerSound !== "undefined" && typeof scannerSound.start === "function") {
            try { scannerSound.start(() => {}); }
            catch (erro) { console.warn("Erro ao iniciar o som:", erro); }
        }

        await sleep(550);

        /* Fase 2: grade + feixe + caixa central (amarelo alaranjado) */
        setDoublesButton("ANALISANDO");
        doublesPanel?.classList.add("scan-active");

        if (diceScanner) {
            diceScanner.hidden = false;
            diceScanner.setAttribute("aria-busy", "true");
        }

        for (const stage of scannerStages) {
            if (diceScannerStatus) diceScannerStatus.textContent = stage.text;
            await sleep(stage.ms);
        }

        if (diceScanner) {
            diceScanner.hidden = true;
            diceScanner.setAttribute("aria-busy", "false");
        }
        doublesPanel?.classList.remove("scan-active");

        /* Fase 3: resultado saindo do blur */
        diceArea.classList.add("scanned");
        void diceArea.offsetWidth;
        diceArea.classList.add("cs-reveal");
        setTimeout(() => diceArea.classList.remove("cs-reveal"), 700);

        fillDice();

        await sleep(1300);
        doublesSummary.classList.remove("hidden");

        // Duplos não usa nível de gale; mantém o tempo padrão de 40 segundos.
        resetAnalysisAfterDelay();

    } catch (error) {
        console.error("Erro na animação:", error);
        window.dispatchEvent(new CustomEvent("goplay:analysis-reset"));
    } finally {
        if (typeof scannerSound !== "undefined" && typeof scannerSound.stop === "function") {
            try { scannerSound.stop(); } catch {}
        }
        // Garante que o scanner sumiu no final
        if (diceArea) diceArea.classList.add("scanned");
        stopDiceScanner();
        document.getElementById("diceScanner")?.setAttribute("hidden", "");
        document.querySelector(".doubles-panel")?.classList.remove("is-scanning", "scan-active");

        doublesRunning = false;
        updateAnalysisAccess();
    }
}

doublesButton?.addEventListener("click", generateDoublesDemo);


/* ==========================================
   CENTRAL DE NAVEGAÇÃO / IFRAME
========================================== */

const DEFAULT_IFRAME_URL = "https://888jogo.net/home/embedded";
const BETGREEN_IFRAME_URL = "https://www.betgreen.io/?inviteCode=B1FDC97D5172&modal=register";
const REGISTRATION_URL = "https://yyyb122817-dcg8d7a7bhgjhdc4.a01.azurefd.net/?dl=dhtpj3";
const IFRAME_PLATFORMS = {
    "888": { label: "888", url: DEFAULT_IFRAME_URL, fallback: "Acesse o 888jogo" },
    betaro: { label: "BETGREEN", url: BETGREEN_IFRAME_URL, fallback: "Acesse a BetGreen" }
};
const IFRAME_PREFERENCE_KEY = "goplay_iframe_platform_preferences";
const platformButtons = Array.from(document.querySelectorAll(".iframe-platform-option[data-platform]"));
const iframeFallbackLink = $("iframeFallbackLink");
const iframePlatformStatus = $("iframePlatformStatus");

function getPlatformPreferenceUser() {
    try {
        const session = JSON.parse(localStorage.getItem("goplay_session") || "null");
        return String(session?.username || "guest").trim().toLowerCase() || "guest";
    } catch {
        return "guest";
    }
}

function getSavedIframePlatform() {
    try {
        const preferences = JSON.parse(localStorage.getItem(IFRAME_PREFERENCE_KEY) || "{}");
        const saved = preferences[getPlatformPreferenceUser()];
        return IFRAME_PLATFORMS[saved] ? saved : "888";
    } catch {
        return "888";
    }
}

function saveIframePlatformPreference(platformKey) {
    try {
        const preferences = JSON.parse(localStorage.getItem(IFRAME_PREFERENCE_KEY) || "{}");
        preferences[getPlatformPreferenceUser()] = platformKey;
        localStorage.setItem(IFRAME_PREFERENCE_KEY, JSON.stringify(preferences));
    } catch (error) {
        console.warn("Não foi possível salvar a plataforma padrão:", error);
    }
}

let activeIframePlatform = getSavedIframePlatform();

function syncIframePlatformPicker() {
    platformButtons.forEach(button => {
        const active = button.dataset.platform === activeIframePlatform;
        button.classList.toggle("iframe-platform-option--active", active);
        button.setAttribute("aria-pressed", String(active));
    });
    if (iframePlatformStatus) {
        iframePlatformStatus.textContent = `Padrão: ${IFRAME_PLATFORMS[activeIframePlatform].label}`;
    }
}

function loadDefaultIframe(platformKey = activeIframePlatform) {
    try {
        const platform = IFRAME_PLATFORMS[platformKey] || IFRAME_PLATFORMS["888"];
        activeIframePlatform = IFRAME_PLATFORMS[platformKey] ? platformKey : "888";
        const parsed = new URL(platform.url);

        if (!["https:", "http:"].includes(parsed.protocol)) {
            throw new Error("Endereço inválido.");
        }

        if (!siteFrame) return;

        navigationReady = false;
        updateAnalysisAccess();
        if (iframeRegistrationFallback) iframeRegistrationFallback.hidden = false;
        if (iframeFallbackLink) {
            iframeFallbackLink.href = parsed.href;
            iframeFallbackLink.textContent = platform.fallback;
        }

        showAccessMessage(
            `CARREGANDO ${platform.label}`,
            "Aguarde enquanto a página é aberta."
        );

        siteFrame.onload = () => {
            navigationReady = true;
            updateAnalysisAccess();
            if (iframeRegistrationFallback) iframeRegistrationFallback.hidden = true;

            if (iframePlaceholder) {
                iframePlaceholder.style.display = "none";
            }

            showAccessMessage(
                "NAVEGAÇÃO INICIADA",
                "A página foi carregada com sucesso.",
                "success"
            );

            saveState({
                lastUrl: parsed.href,
                lastUrlOpened: true,
                iframePlatform: activeIframePlatform
            });
        };

        siteFrame.onerror = () => {
            navigationReady = false;
            updateAnalysisAccess();
            if (iframeRegistrationFallback) iframeRegistrationFallback.hidden = false;

            showAccessMessage(
                "ERRO DE CARREGAMENTO",
                `Não foi possível carregar o jogo. Se este for seu primeiro acesso, faça seu cadastro em ${REGISTRATION_URL}`,
                "error"
            );
        };

        siteFrame.src = parsed.href;
        siteFrame.style.display = "block";

    } catch (error) {
        console.error("Erro ao iniciar iframe:", error);
    }
}

platformButtons.forEach(button => {
    button.addEventListener("click", () => {
        const platformKey = button.dataset.platform;
        if (!IFRAME_PLATFORMS[platformKey]) return;

        activeIframePlatform = platformKey;
        saveIframePlatformPreference(platformKey);
        syncIframePlatformPicker();
        loadDefaultIframe(platformKey);
    });
});

// Abre automaticamente ao iniciar o sistema, inclusive no primeiro login.
syncIframePlatformPicker();
loadDefaultIframe();

// Os dois modos usam a mesma página embutida. Mantém o iframe no lugar quando
// já está no destino e abre o endereço padrão se o usuário saiu dele.
window.addEventListener("goplay:game-mode-changed", () => {
    if (!siteFrame) return;
    let currentUrl = "";
    try { currentUrl = new URL(siteFrame.src).href; } catch {}
    const activeUrl = IFRAME_PLATFORMS[activeIframePlatform].url;
    if (currentUrl !== new URL(activeUrl).href) loadDefaultIframe(activeIframePlatform);
});

/* ==========================================
   INICIALIZAÇÃO
========================================== */

resetDice();
applyMultiplier(null);
restoreCooldowns();  
updateAnalysisAccess();

console.log("MEGA SIC - Interface inicializada.");

/* ==========================================
   HORÁRIOS
========================================== */

(function () {
    const SLOT_MS = 3 * 60 * 1000;
    const MINUTO_MS = 60 * 1000;
    const SLOT_VISIBILIDADE_MS = SLOT_MS + MINUTO_MS;
    const HORA_MS = 60 * 60 * 1000;
    const MIN_POR_HORA = 1;
    const MAX_POR_HORA = 5;
    const MIN_QUENTES = 1;
    const MAX_QUENTES = 3;
    const QTD_PROXIMOS = 5;
    const QTD_ENCERRADOS = 6;
    const HORARIOS_KEY = "goplay_horarios";

    const elProximos = document.getElementById("proximosLista");
    const elEncerrados = document.getElementById("encerradosLista");
    const elRelogio = document.getElementById("relogioAtual");

    if (!elProximos || !elEncerrados) return;

    const ICON_RELOGIO =
        '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

    const ICON_FOGO =
        '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/></svg>';

    const ICON_FOGO_PEQUENO =
        '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z"/></svg>';

    let estado = carregarEstado();
    let assinaturaAtual = "";

    /* ---------- Estado / localStorage ---------- */

    function carregarEstado() {
        try {
            const salvo = JSON.parse(localStorage.getItem(HORARIOS_KEY));
            const agendas =
                salvo && salvo.agendas && typeof salvo.agendas === "object" && !Array.isArray(salvo.agendas)
                    ? salvo.agendas
                    : {};
            return { agendas };
        } catch {
            return { agendas: {} };
        }
    }

    function salvarEstado() {
        try { localStorage.setItem(HORARIOS_KEY, JSON.stringify(estado)); }
        catch (erro) { console.error("Erro ao salvar horários:", erro); }
    }

    /* ---------- Utilidades ---------- */

    const pad = n => String(n).padStart(2, "0");

    function formatarHora(ms) {
        const d = new Date(ms);
        return pad(d.getHours()) + ":" + pad(d.getMinutes());
    }

    function formatarHoraCompleta(ms) {
        const d = new Date(ms);
        return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }

    function inicioDaHora(ms) {
        const d = new Date(ms);
        d.setMinutes(0, 0, 0);
        return d.getTime();
    }

    // Chave baseada na data/hora local exibida no painel.
    // Assim, celulares na mesma região e no mesmo horário geram a mesma agenda.
    function chaveHorarioLocal(ms, incluirMinuto = false) {
        const d = new Date(ms);
        return [
            d.getFullYear(),
            pad(d.getMonth() + 1),
            pad(d.getDate()),
            pad(d.getHours()),
            ...(incluirMinuto ? [pad(d.getMinutes())] : [])
        ].join("");
    }

    // PRNG determinístico: mesma chave = mesma sequência em qualquer navegador.
    function criarGeradorDeterministico(chave) {
        let estado = 2166136261;
        for (let i = 0; i < chave.length; i++) {
            estado ^= chave.charCodeAt(i);
            estado = Math.imul(estado, 16777619);
        }

        return function () {
            estado += 0x6D2B79F5;
            let t = estado;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function sorteio(max) {
        try {
            const buffer = new Uint32Array(1);
            crypto.getRandomValues(buffer);
            return buffer[0] % max;
        } catch {
            return Math.floor(Math.random() * max);
        }
    }

    function sorteioEntre(min, max) {
        return min + sorteio(max - min + 1);
    }

    /* ---------- Geração da programação de cada hora ---------- */

    function gerarAgenda(horaInicio) {
        const aleatorio = criarGeradorDeterministico(chaveHorarioLocal(horaInicio));
        const sortear = max => Math.floor(aleatorio() * max);
        const sortearEntreLocal = (min, max) => min + sortear(max - min + 1);

        const qtd = sortearEntreLocal(MIN_POR_HORA, MAX_POR_HORA);
        const duracaoMin = SLOT_MS / 60000;
        const inicios = [];

        // Divide a hora em faixas e escolhe minutos com uma sequência reproduzível.
        for (let i = 0; i < qtd; i++) {
            const faixaIni = Math.floor((i * 60) / qtd);
            const faixaFim = Math.floor(((i + 1) * 60) / qtd);
            const limite = faixaFim - duracaoMin - 1;

            const candidatos = [];
            for (let m = faixaIni; m <= limite; m++) {
                if (m % 3 !== 0) candidatos.push(m);
            }

            const minuto = candidatos.length
                ? candidatos[sortear(candidatos.length)]
                : faixaIni + 1;

            inicios.push(horaInicio + minuto * 60000);
        }

        // Reserve um horário sem destaque sempre que houver mais de um.
        // O foguinho/partículas ficam exclusivos dos minutos MUITO QUENTES.
        const maximoQuentes = Math.min(MAX_QUENTES, Math.max(MIN_QUENTES, qtd - 1));
        const qtdQuentes = sortearEntreLocal(MIN_QUENTES, maximoQuentes);
        const pool = inicios.slice();
        const quentes = [];
        while (quentes.length < qtdQuentes && pool.length) {
            quentes.push(pool.splice(sortear(pool.length), 1)[0]);
        }

        return { inicios, quentes };
    }

    function agendaValida(horaInicio, agenda) {
        if (!agenda || !Array.isArray(agenda.inicios) || !Array.isArray(agenda.quentes)) return false;

        const { inicios, quentes } = agenda;
        if (inicios.length < MIN_POR_HORA || inicios.length > MAX_POR_HORA) return false;
        if (quentes.length < MIN_QUENTES || quentes.length > MAX_QUENTES) return false;

        for (let i = 0; i < inicios.length; i++) {
            const ms = inicios[i];
            if (typeof ms !== "number" || !isFinite(ms)) return false;

            const deslocamento = ms - horaInicio;
            if (deslocamento < 0 || deslocamento > HORA_MS - SLOT_MS) return false;
            if (deslocamento % 60000 !== 0) return false;
            if (i > 0 && ms - inicios[i - 1] < SLOT_MS) return false;
        }

        return quentes.every(q => inicios.includes(q));
    }

    // A agenda é calculada pela chave da hora, sem depender do localStorage.
    // Portanto, limpar os dados do navegador ou abrir outro celular não muda os horários.
    function obterAgenda(horaInicio) {
        return gerarAgenda(horaInicio);
    }

    function limparAgendasAntigas(horaAtual) {
        const limite = horaAtual - 5 * HORA_MS;
        let mudou = false;

        Object.keys(estado.agendas).forEach(chave => {
            if (Number(chave) < limite) {
                delete estado.agendas[chave];
                mudou = true;
            }
        });

        if (mudou) salvarEstado();
    }

    /* ---------- Listas de horários ---------- */

    function montarListas(agora) {
        const horaAtual = inicioDaHora(agora);
        const todos = [];
        const quentes = new Set();

        // 2 horas atrás até a próxima hora: garante 4 próximos e 6 encerrados
        for (let k = -2; k <= 1; k++) {
            const hora = inicioDaHora(horaAtual + k * HORA_MS + HORA_MS / 2);
            const agenda = obterAgenda(hora);
            agenda.inicios.forEach(ms => todos.push(ms));
            agenda.quentes.forEach(ms => quentes.add(ms));
        }

        todos.sort((a, b) => a - b);
        limparAgendasAntigas(horaAtual);

        const proximos = todos
            .filter(inicio => inicio + SLOT_VISIBILIDADE_MS > agora)
            .slice(0, QTD_PROXIMOS);

        const encerrados = todos
            .filter(inicio => inicio + SLOT_VISIBILIDADE_MS <= agora)
            .slice(-QTD_ENCERRADOS)
            .reverse();

        return { proximos, encerrados, quentes };
    }

    /* ---------- Histórico / resultados ---------- */

    // Mesmo minuto de início nas 3 horas anteriores (ex.: 16:17 -> 15:17 · 14:17 · 13:17)
    function calcularHistorico(inicio, limite = 3) {
        return [1, 2, 3]
            .slice(0, limite)
            .map(horas => formatarHora(inicio - horas * 3600000));
    }

    function obterResultado(inicio) {
        const fonte = window.GOPLAY_RESULTADOS;
        if (!fonte) return null;
        const chave = formatarHora(inicio) + " - " + formatarHora(inicio + SLOT_MS);
        const item = fonte[chave];
        return item && item.confirmado === true ? item : null;
    }

    /* ---------- Cartões ---------- */

    function montarCartao(inicio, tipo, agora, quentes, falhas = new Set()) {
        const fim = inicio + SLOT_MS;
        const destaque = quentes.has(inicio);
        const historicoHoras = calcularHistorico(inicio, destaque ? 3 : 2);
        const historico = historicoHoras
            .map(hora => `<b>${hora}</b>`)
            .join(" · ");
        const frequenciaTag = (quantidade = historicoHoras.length) =>
            `<span class="hr-tag hr-tag-frequency">${destaque ? "🔥 " : ""}${quantidade}x NAS 3H</span>`;

        const rotulo = destaque
            ? `<span class="hr-label">${ICON_FOGO_PEQUENO} MUITO QUENTE</span>`
            : `<span class="hr-label hr-label-quente">QUENTE</span>`;

        let tags = "";
        if (tipo === "proximo") {
            const emAndamento = agora >= inicio && agora < inicio + SLOT_VISIBILIDADE_MS;
            tags = `
                <span class="hr-tag ${emAndamento ? "hr-tag-now" : "hr-tag-upcoming"}">${emAndamento ? "AGORA" : "EM BREVE"}</span>
                ${frequenciaTag()}
            `;
        } else {
            const resultado = obterResultado(inicio);
            if (resultado) {
                const vezes = Number(resultado.vezes);
                tags = `
                    <span class="hr-tag hr-tag-success">Triplo ✓</span>
                    ${frequenciaTag(Number.isFinite(vezes) && vezes >= 0 ? Math.floor(vezes) : historicoHoras.length)}
                `;
            } else if (aguardandoResultado(inicio, agora)) {
                tags = `<span class="hr-tag hr-tag-neutral">AGUARDANDO</span>${frequenciaTag()}`;
            } else if (falhas.has(inicio)) {
                tags = `<span class="hr-tag hr-tag-fail">✕ NÃO RESPEITOU</span>${frequenciaTag()}`;
            } else {
                tags = `<span class="hr-tag hr-tag-success">Triplo ✓</span>${frequenciaTag()}`;
            }
        }

        const particulas = destaque
            ? `<span class="hr-particles" aria-hidden="true">${Array.from({length: 12}, (_, i) => `<i class="p${i + 1}"></i>`).join("")}</span>`
            : "";

        return `
            <div class="hr-card ${destaque ? "hot" : ""}" data-id="${inicio}">
                ${particulas}
                <div class="hr-icon">${destaque ? ICON_FOGO : ICON_RELOGIO}</div>
                <div class="hr-main">
                    <div class="hr-time">${formatarHora(inicio)} - ${formatarHora(fim)}</div>
                    ${rotulo}
                    <div class="hr-history">Histórico: ${historico}</div>
                </div>
                <div class="hr-tags">${tags}</div>
            </div>
        `;
    }

    // Os 2 horários recém-finalizados ficam aguardando.
    // Nos demais, o resultado visual é pseudoaleatório e estável entre atualizações.
    const ESPERA_RESULTADO_MS = 20 * 60 * 1000;

    function aguardandoResultado(inicio, agora) {
        const fim = inicio + SLOT_VISIBILIDADE_MS;
        return agora < fim + ESPERA_RESULTADO_MS;
    }

    function escolherFalhas(encerrados, agora) {
        const hash = valor => {
            const rand = criarGeradorDeterministico(chaveHorarioLocal(valor, true));
            return Math.floor(rand() * 100000);
        };

        const falhas = new Set();

        encerrados.forEach(inicio => {
            // Só define resultado depois de 20 minutos do fim do horário.
            if (aguardandoResultado(inicio, agora)) return;

            // Um resultado confirmado prevalece sobre a escolha determinística.
            if (obterResultado(inicio)) return;

            // Mesmo horário/data local = mesmo resultado em todos os celulares.
            if ((hash(inicio) % 2) === 0) falhas.add(inicio);
        });

        return falhas;
    }

    function configurarAbasHorarios() {
        const botoes = document.querySelectorAll("[data-hr-tab]");
        const paineis = {
            agora: document.getElementById("hrAgoraPanel"),
            historico: document.getElementById("hrHistoricoPanel")
        };
        botoes.forEach(botao => botao.addEventListener("click", () => {
            const aba = botao.dataset.hrTab;
            botoes.forEach(item => {
                const ativo = item === botao;
                item.classList.toggle("is-active", ativo);
                item.setAttribute("aria-selected", String(ativo));
            });
            Object.entries(paineis).forEach(([nome, painel]) => {
                if (!painel) return;
                const ativo = nome === aba;
                painel.hidden = !ativo;
                painel.classList.toggle("is-active", ativo);
            });
        }));
    }
    configurarAbasHorarios();

    function renderizar(agora) {
        const { proximos, encerrados, quentes } = montarListas(agora);
        const assinatura =
            proximos.map(inicio => inicio + (agora >= inicio && agora < inicio + SLOT_VISIBILIDADE_MS ? "a" : "p")).join(",") +
            "|" + encerrados.join(",") +
            "|" + encerrados.map(inicio => aguardandoResultado(inicio, agora) ? "A" : "R").join("") +
            "|" + Array.from(quentes).sort().join(",");
        if (assinatura === assinaturaAtual) return;
        assinaturaAtual = assinatura;

        elProximos.innerHTML = proximos
            .map(inicio => montarCartao(inicio, "proximo", agora, quentes, new Set()))
            .join("");

        const falhas = escolherFalhas(encerrados, agora);
        const htmlEncerrados = encerrados
            .map(inicio => montarCartao(inicio, "encerrado", agora, quentes, falhas))
            .join("");
        elEncerrados.innerHTML =
            htmlEncerrados || '<div class="hr-empty">Nenhum horário encerrado ainda.</div>';
    }

    /* ---------- BLOQUEIO DOS HORÁRIOS ----------
       O bloqueio atua em #horariosPanel (seção inteira),
       escondendo abas, painéis "Agora" e "Histórico", horários
       normais, horários quentes, horários finalizados e resultados.
       O aviso de bloqueio é mostrado no lugar. */

    const elHorariosPanel = document.getElementById("horariosPanel");

      /* ---------- BLOQUEIO DOS HORÁRIOS ----------
       O bloqueio atua em #horariosBloqueio (cabeçalho + aviso).
       As abas, os painéis "Agora" e "Histórico", os horários
       normais, os horários quentes, os horários finalizados e
       os resultados de triplos ficam fora desse bloco e
       continuam visíveis mesmo quando bloqueado. */

    const elBloqueio = document.getElementById("horariosBloqueio");

    function aplicarBloqueio() {
        if (!elBloqueio) return;

        const liberado =
            typeof navigationReady !== "undefined" &&
            navigationReady === true;

        elBloqueio.classList.toggle("bloqueado", !liberado);
    }

    window.aplicarBloqueioHorarios = aplicarBloqueio;

    /* ---------- Loop principal ---------- */

    function tick() {
        const agora = Date.now();
        aplicarBloqueio();
        if (elRelogio) elRelogio.textContent = formatarHoraCompleta(agora);
        renderizar(agora);
    }

    tick();
    setInterval(tick, 1000);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) tick();
    });
})();

/* ==========================================
   ALÇA LATERAL: ARRASTAR PARA ROLAR
========================================== */

(function () {
    const handle = document.getElementById("iframeDragHandle");
    if (!handle) return;

    let arrastando = false;
    let ultimoY = 0;

    handle.addEventListener("pointerdown", (event) => {
        arrastando = true;
        ultimoY = event.clientY;
        handle.setPointerCapture(event.pointerId);
        handle.classList.add("dragging");
        document.documentElement.style.scrollBehavior = "auto";
        event.preventDefault();
    });

    handle.addEventListener("pointermove", (event) => {
        if (!arrastando) return;
        const diferenca = ultimoY - event.clientY;
        ultimoY = event.clientY;
        window.scrollBy(0, diferenca);
        event.preventDefault();
    });

    function terminar(event) {
        if (!arrastando) return;
        arrastando = false;
        handle.classList.remove("dragging");
        document.documentElement.style.scrollBehavior = "";
        try { handle.releasePointerCapture(event.pointerId); } catch {}
    }

    handle.addEventListener("pointerup", terminar);
    handle.addEventListener("pointercancel", terminar);
})();

/* ==========================================
   GO PLAY — GESTÃO QIA
========================================== */

(() => {
    "use strict";

    const STORAGE_KEY = "goplay_qia_personal_finance_v1";

    const defaultState = {
        initialBalance: 0,
        goal: 0,
        days: 30,
        stopWin: 0,
        stopLoss: 0,
        projectionStopWinPct: 15,
        projectionStopLossPct: 20,
        startDate: null,
        transactions: [],
        cycles: [],
        deletedTransactions: [],
        currentCycleId: null,
        currentCycleStartedAt: null,
        _qiaSync: { schemaVersion: 2, updatedAt: 0, localSavedAt: 0, fieldUpdatedAt: {}, fieldUpdatedBy: {} }
    };

    const filters = { period: "all", type: "all" };

    let state = loadState();
    let editingId = null;

    function loadState() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (!saved || !Array.isArray(saved.transactions)) return structuredClone(defaultState);
            return { ...defaultState, ...saved, transactions: saved.transactions };
        } catch { return structuredClone(defaultState); }
    }

    function saveState() {
        let localStorageSaved = false;
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
            localStorageSaved = true;
        } catch (error) {
            console.error("Erro ao salvar em localStorage:", error);
            notify("Falha no salvamento principal; tentando o armazenamento local alternativo.");
        }

        try {
            const pendingSave = window.QIACloudSync?.onLocalSave?.(state, localStorageSaved);
            if (pendingSave && typeof pendingSave.catch === "function") {
                pendingSave.catch(error => console.error("Erro no salvamento redundante da QIA:", error));
            }
        } catch (error) {
            console.error("Erro no salvamento redundante da QIA:", error);
        }
    }

    function money(value) {
        return Number(value || 0).toLocaleString("pt-BR", {
            style: "currency", currency: "BRL"
        });
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        })[char]);
    }

    function dateToISO(date) {
        const offset = date.getTimezoneOffset();
        return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
    }

    function today() {
        return dateToISO(new Date());
    }

    function daysBetween(fromISO, toISO) {
        const a = new Date(`${fromISO}T12:00:00`);
        const b = new Date(`${toISO}T12:00:00`);
        return Math.round((b - a) / 86400000);
    }

    function formatDate(iso) {
        return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
    }

    function notify(message) {
        let notice = document.querySelector(".qia-notice");
        if (!notice) {
            notice = document.createElement("div");
            notice.className = "qia-notice";
            document.body.appendChild(notice);
        }
        notice.textContent = message;
        notice.classList.add("show");
        clearTimeout(notify.timer);
        notify.timer = setTimeout(() => notice.classList.remove("show"), 2800);
    }

    function signed(item) {
        return item.type === "income" ? item.amount : -item.amount;
    }

    function transactionsSorted() {
        return [...state.transactions].sort((a, b) =>
            a.date.localeCompare(b.date) || a.createdAt - b.createdAt
        );
    }

    function calculateBalance() {
        return state.transactions.reduce((balance, item) => balance + signed(item),
            Number(state.initialBalance || 0));
    }

    function totals() {
        const income = state.transactions.filter(i => i.type === "income").reduce((s, i) => s + i.amount, 0);
        const expenses = state.transactions.filter(i => i.type === "expense").reduce((s, i) => s + i.amount, 0);
        return { income, expenses, balance: calculateBalance() };
    }

    function todayResult() {
        const t = today();
        return state.transactions
            .filter(i => i.date === t)
            .reduce((sum, i) => sum + signed(i), 0);
    }

    /* Período (dias): contagem a partir da data de início da meta */
    function periodInfo() {
        const total = Number(state.days) || 1;
        const start = state.startDate || today();
        const elapsed = Math.max(0, daysBetween(start, today()));
        const left = Math.max(0, total - elapsed);
        const endDate = new Date(`${start}T12:00:00`);
        endDate.setDate(endDate.getDate() + total);
        return { total, start, elapsed, left, end: dateToISO(endDate) };
    }

    function openPanel() {
        document.querySelector(".qia-overlay")?.classList.add("active");
        document.body.classList.add("qia-open");
        render();
    }

    function closePanel() {
        document.querySelector(".qia-overlay")?.classList.remove("active");
        document.body.classList.remove("qia-open");
    }

    function createInterface() {
        if (document.querySelector(".qia-overlay")) return;

        const launcher = document.createElement("button");
        launcher.className = "qia-launcher";
        launcher.type = "button";
        launcher.innerHTML = `<span class="qia-launcher-icon" aria-hidden="true">◈</span><span>GESTÃO COM IA</span>`;
        launcher.addEventListener("click", openPanel);

        const overlay = document.createElement("div");
        overlay.className = "qia-overlay";

        overlay.innerHTML = `
            <main class="qia-panel" role="dialog" aria-modal="true" aria-label="Gestão financeira com IA">
                <header class="qia-header">
                    <div>
                        <h2>GESTÃO <span class="qia-accent">COM IA</span></h2>
                        <p>Seu controle financeiro pessoal</p>
                    </div>
                    <button class="qia-close" type="button" aria-label="Fechar">×</button>
                </header>

                <div id="qia-alert"></div>

                <section class="qia-grid" id="qia-summary"></section>

                <section class="qia-section">
                    <h3>Configuração financeira</h3>
                    <div class="qia-form-grid">
                        <div class="qia-field"><label for="qia-initial">Saldo inicial (R$)</label><input id="qia-initial" type="number" min="0" step="0.01" placeholder="0,00"></div>
                        <div class="qia-field"><label for="qia-goal">Meta financeira (R$)</label><input id="qia-goal" type="number" min="0" step="0.01" placeholder="0,00"></div>
                        <div class="qia-field"><label for="qia-days">Período (dias)</label><input id="qia-days" type="number" min="1" max="3650" step="1"></div>
                        <div class="qia-field"><label for="qia-stopwin">Stop win diário (R$)</label><input id="qia-stopwin" type="number" min="0" step="0.01" placeholder="0 = desligado"></div>
                        <div class="qia-field"><label for="qia-stoploss">Stop loss diário (R$)</label><input id="qia-stoploss" type="number" min="0" step="0.01" placeholder="0 = desligado"></div>
                        <div class="qia-field"><label for="qia-projection-stopwin">Stop win da projeção (%)</label><input id="qia-projection-stopwin" type="number" min="0" max="1000" step="0.1" placeholder="15"></div>
                        <div class="qia-field"><label for="qia-projection-stoploss">Stop loss da projeção (%)</label><input id="qia-projection-stoploss" type="number" min="0" max="100" step="0.1" placeholder="20"></div>
                    </div>
                    <div class="qia-actions"><button class="qia-btn" id="qia-save-config" type="button">Salvar configurações</button></div>
                </section>

                <section class="qia-section">
                    <h3>Progresso da meta</h3>
                    <div class="qia-goal-row">
                        <span id="qia-goal-label">0% concluído</span>
                        <strong id="qia-goal-value">R$ 0,00</strong>
                    </div>
                    <div class="qia-progress"><div id="qia-goal-bar"></div></div>
                    <p class="qia-goal-hint" id="qia-goal-hint"></p>
                </section>

                <section class="qia-section">
                    <h3 id="qia-form-title">Registrar movimentação</h3>
                    <form id="qia-transaction-form">
                        <div class="qia-form-grid qia-form-grid-4">
                            <div class="qia-field"><label for="qia-type">Tipo</label><select id="qia-type" required><option value="income">Entrada</option><option value="expense">Saída</option></select></div>
                            <div class="qia-field"><label for="qia-description">Descrição</label><input id="qia-description" maxlength="80" placeholder="Ex.: PLAYER..." ></div>
                            <div class="qia-field"><label for="qia-amount">Valor (R$)</label><input id="qia-amount" type="number" min="0.01" step="0.01" required placeholder="0,00"></div>
                            <div class="qia-field"><label for="qia-date">Data</label><input id="qia-date" type="date" required></div>
                        </div>
                        <div class="qia-actions">
                            <button class="qia-btn" id="qia-submit" type="submit">Registrar movimentação</button>
                            <button class="qia-btn secondary qia-hidden" id="qia-cancel-edit" type="button">Cancelar edição</button>
                        </div>
                    </form>
                </section>

                <section class="qia-section"><h3>Evolução financeira</h3><div class="qia-chart" id="qia-chart"></div></section>

                <section class="qia-section qia-projection-section" aria-labelledby="qia-projection-title">
                    <div class="qia-section-head">
                        <div>
                            <h3 id="qia-projection-title">Projeção diária da meta</h3>
                            <p class="qia-projection-note" id="qia-projection-note">Informe saldo inicial, meta e período para montar a projeção.</p>
                        </div>
                    </div>
                    <div class="qia-projection-chart" id="qia-projection-chart"></div>
                    <div class="qia-projection-table-wrap" tabindex="0" role="region" aria-label="Tabela da projeção diária; deslize para ver todos os dias">
                        <table class="qia-table qia-projection-table">
                            <thead><tr><th>Dia</th><th>Data</th><th>Saldo inicial do dia</th><th>Meta diária</th><th>Saldo projetado</th><th>Stop win (+)</th><th>Stop loss (−)</th></tr></thead>
                            <tbody id="qia-projection-rows"></tbody>
                        </table>
                    </div>
                    <p class="qia-projection-disclaimer">Projeção matemática hipotética, não é garantia de resultado nem recomendação financeira. O stop win/loss desta tabela é percentual e independente dos limites diários em reais configurados acima.</p>
                </section>

                <section class="qia-section">
                    <div class="qia-section-head">
                        <h3>Histórico de movimentações</h3>
                        <div class="qia-filters">
                            <select id="qia-filter-period" aria-label="Filtrar por período">
                                <option value="all">Todo o período</option>
                                <option value="today">Hoje</option>
                                <option value="7">Últimos 7 dias</option>
                                <option value="30">Últimos 30 dias</option>
                            </select>
                            <select id="qia-filter-type" aria-label="Filtrar por tipo">
                                <option value="all">Entradas e saídas</option>
                                <option value="income">Só entradas</option>
                                <option value="expense">Só saídas</option>
                            </select>
                        </div>
                    </div>
                    <div class="qia-table-wrap">
                        <table class="qia-table">
                            <thead><tr><th>Data</th><th>Descrição</th><th>Tipo</th><th>Valor</th><th>Ações</th></tr></thead>
                            <tbody id="qia-history"></tbody>
                        </table>
                    </div>
                    <p class="qia-history-count" id="qia-history-count"></p>
                </section>

                <section class="qia-section">
                    <h3>Backup e relatórios</h3>
                    <div class="qia-actions">
                        <button class="qia-btn secondary" id="qia-export-json" type="button">Exportar backup</button>
                        <button class="qia-btn secondary" id="qia-import-json" type="button">Importar backup</button>
                        <button class="qia-btn secondary" id="qia-export-csv" type="button">Exportar CSV</button>
                        <input type="file" id="qia-file" accept=".json,application/json" class="qia-hidden">
                    </div>
                </section>
            </main>
        `;

        document.body.append(launcher, overlay);

        overlay.querySelector(".qia-close").addEventListener("click", closePanel);
        overlay.addEventListener("click", event => { if (event.target === overlay) closePanel(); });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && !document.querySelector(".qia-confirm-overlay")) closePanel();
        });

        document.getElementById("qia-save-config").addEventListener("click", saveConfig);
        ["qia-initial", "qia-goal", "qia-days", "qia-projection-stopwin", "qia-projection-stoploss"].forEach(id => {
            document.getElementById(id).addEventListener("input", renderProjection);
        });
        document.getElementById("qia-transaction-form").addEventListener("submit", saveTransaction);
        document.getElementById("qia-cancel-edit").addEventListener("click", resetForm);
        document.getElementById("qia-export-json").addEventListener("click", exportJSON);
        document.getElementById("qia-import-json").addEventListener("click", () => document.getElementById("qia-file").click());
        document.getElementById("qia-file").addEventListener("change", importJSON);
        document.getElementById("qia-export-csv").addEventListener("click", exportCSV);

        document.getElementById("qia-filter-period").addEventListener("change", event => {
            filters.period = event.target.value;
            renderHistory();
        });
        document.getElementById("qia-filter-type").addEventListener("change", event => {
            filters.type = event.target.value;
            renderHistory();
        });

        document.getElementById("qia-date").value = today();
        render();
    }

    function saveConfig() {
        const initial = Number(document.getElementById("qia-initial").value);
        const goal = Number(document.getElementById("qia-goal").value);
        const days = Number(document.getElementById("qia-days").value);
        const stopWin = Number(document.getElementById("qia-stopwin").value || 0);
        const stopLoss = Number(document.getElementById("qia-stoploss").value || 0);
        const projectionStopWinPct = Number(document.getElementById("qia-projection-stopwin").value || 0);
        const projectionStopLossPct = Number(document.getElementById("qia-projection-stoploss").value || 0);

        if (!Number.isFinite(initial) || initial < 0 ||
            !Number.isFinite(goal) || goal < 0 ||
            !Number.isFinite(stopWin) || stopWin < 0 ||
            !Number.isFinite(stopLoss) || stopLoss < 0 ||
            !Number.isFinite(projectionStopWinPct) || projectionStopWinPct < 0 || projectionStopWinPct > 1000 ||
            !Number.isFinite(projectionStopLossPct) || projectionStopLossPct < 0 || projectionStopLossPct > 100 ||
            !Number.isInteger(days) || days < 1 || days > 3650) {
            notify("Confira os valores informados.");
            return;
        }

        // O prazo recomeça a contar quando o período muda (ou na primeira vez)
        if (!state.startDate || days !== state.days) state.startDate = today();

        state.initialBalance = initial;
        state.goal = goal;
        state.days = days;
        state.stopWin = stopWin;
        state.stopLoss = stopLoss;
        state.projectionStopWinPct = projectionStopWinPct;
        state.projectionStopLossPct = projectionStopLossPct;

        saveState();
        render();
        if (!window.__QIAAutoSaving) notify("Configurações salvas.");
    }

    function saveTransaction(event) {
        event.preventDefault();

        const type = document.getElementById("qia-type").value;
        const description = document.getElementById("qia-description").value.trim();
        const amount = Number(document.getElementById("qia-amount").value);
        const date = document.getElementById("qia-date").value;

        if (!description || !Number.isFinite(amount) || amount <= 0 || !date) {
            notify("Preencha todos os campos corretamente.");
            return;
        }

        if (editingId !== null) {
            const index = state.transactions.findIndex(item => item.id === editingId);
            if (index !== -1) {
                state.transactions[index] = {
                    ...state.transactions[index], type, description, amount, date
                };
            }
            notify("Movimentação atualizada.");
        } else {
            state.transactions.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                type, description, amount, date, createdAt: Date.now()
            });
            notify("Movimentação registrada.");
        }

        saveState();
        resetForm();
        render();
    }

    function editTransaction(id) {
        const item = state.transactions.find(t => t.id === id);
        if (!item) return;

        editingId = id;
        document.getElementById("qia-type").value = item.type;
        document.getElementById("qia-description").value = item.description;
        document.getElementById("qia-amount").value = item.amount;
        document.getElementById("qia-date").value = item.date;
        document.getElementById("qia-submit").textContent = "Salvar alterações";
        document.getElementById("qia-form-title").textContent = "Editando movimentação";
        document.getElementById("qia-cancel-edit").classList.remove("qia-hidden");

        document.getElementById("qia-transaction-form")
            .scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function qiaConfirm(message, title = "Confirmar ação") {
        return new Promise(resolve => {
            const oldModal = document.querySelector(".qia-confirm-overlay");
            if (oldModal) oldModal.remove();

            const overlay = document.createElement("div");
            overlay.className = "qia-confirm-overlay";
            overlay.innerHTML = `
                <div class="qia-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="qia-confirm-title">
                    <div class="qia-confirm-icon">!</div>
                    <h3 id="qia-confirm-title"></h3>
                    <p class="qia-confirm-message"></p>
                    <div class="qia-confirm-actions">
                        <button type="button" class="qia-confirm-cancel">Cancelar</button>
                        <button type="button" class="qia-confirm-accept">Confirmar</button>
                    </div>
                </div>
            `;
            overlay.querySelector("h3").textContent = title;
            overlay.querySelector(".qia-confirm-message").textContent = message;
            document.body.appendChild(overlay);

            const escapeHandler = event => {
                if (event.key === "Escape") finish(false);
            };
            const finish = result => {
                document.removeEventListener("keydown", escapeHandler);
                overlay.remove();
                resolve(result);
            };

            overlay.querySelector(".qia-confirm-cancel").addEventListener("click", () => finish(false));
            overlay.querySelector(".qia-confirm-accept").addEventListener("click", () => finish(true));
            overlay.addEventListener("click", event => { if (event.target === overlay) finish(false); });
            document.addEventListener("keydown", escapeHandler);
            overlay.querySelector(".qia-confirm-cancel").focus();
        });
    }

    async function deleteTransaction(id) {
        const item = state.transactions.find(t => t.id === id);
        if (!item) return;

        const confirmed = await qiaConfirm(
            `Deseja realmente excluir "${item.description}"? Esta ação não poderá ser desfeita.`,
            "Excluir movimentação"
        );
        if (!confirmed) return;

        state.transactions = state.transactions.filter(t => t.id !== id);
        if (editingId === id) resetForm();
        saveState();
        render();
        notify("Movimentação excluída com sucesso.");
    }

    function resetForm() {
        editingId = null;
        document.getElementById("qia-transaction-form").reset();
        document.getElementById("qia-date").value = today();
        document.getElementById("qia-submit").textContent = "Registrar movimentação";
        document.getElementById("qia-form-title").textContent = "Registrar movimentação";
        document.getElementById("qia-cancel-edit").classList.add("qia-hidden");
    }

    function renderAlert() {
        const box = document.getElementById("qia-alert");
        const result = todayResult();
        let html = "";

        if (state.stopWin > 0 && result >= state.stopWin) {
            html = `<div class="qia-alert win"><strong>Stop win atingido</strong><span>Hoje você já está com ${money(result)}. Que tal encerrar por hoje e proteger o lucro?</span></div>`;
        } else if (state.stopLoss > 0 && result <= -state.stopLoss) {
            html = `<div class="qia-alert loss"><strong>Stop loss atingido</strong><span>Hoje o resultado está em ${money(result)}. Pare por hoje e volte amanhã com a cabeça fria.</span></div>`;
        }
        box.innerHTML = html;
    }

    function renderSummary() {
        const data = totals();
        const period = periodInfo();
        const result = todayResult();
        const remaining = Math.max(0, state.goal - data.balance);
        const perDay = period.left > 0 ? remaining / period.left : remaining;

        const resultClass = result > 0 ? "qia-positive" : result < 0 ? "qia-negative" : "";
        const resultText = `${result > 0 ? "+" : result < 0 ? "−" : ""} ${money(Math.abs(result))}`.trim();

        document.getElementById("qia-summary").innerHTML = `
            <article class="qia-card qia-card-main"><span>Saldo atual</span><strong>${money(data.balance)}</strong><small>Saldo inicial + movimentações</small></article>
            <article class="qia-card"><span>Resultado de hoje</span><strong class="${resultClass}">${resultText}</strong><small>${formatDate(today())}</small></article>
            <article class="qia-card"><span>Total de entradas</span><strong class="qia-positive">${money(data.income)}</strong><small>Entradas registradas</small></article>
            <article class="qia-card"><span>Total de saídas</span><strong class="qia-negative">${money(data.expenses)}</strong><small>Saídas registradas</small></article>
            <article class="qia-card"><span>Meta financeira</span><strong>${money(state.goal)}</strong><small>Faltam ${money(remaining)}</small></article>
            <article class="qia-card"><span>Meta por dia</span><strong>${state.goal > 0 ? money(perDay) : "—"}</strong><small>${period.left} ${period.left === 1 ? "dia restante" : "dias restantes"} de ${period.total}</small></article>
        `;

        const progress = state.goal > 0
            ? Math.max(0, Math.min(100, data.balance / state.goal * 100))
            : 0;
        document.getElementById("qia-goal-label").textContent =
            `${progress.toFixed(1).replace(".", ",")}% concluído`;
        document.getElementById("qia-goal-value").textContent = money(data.balance);
        document.getElementById("qia-goal-bar").style.width = `${progress}%`;

        const hint = document.getElementById("qia-goal-hint");
        if (state.goal <= 0) {
            hint.textContent = "Defina uma meta financeira para acompanhar seu progresso.";
        } else if (data.balance >= state.goal) {
            hint.textContent = "Meta atingida! Parabéns pelo resultado.";
        } else if (period.left === 0) {
            hint.textContent = `O prazo de ${period.total} dias terminou em ${formatDate(period.end)}. Ajuste o período para continuar.`;
        } else {
            hint.textContent = `Prazo até ${formatDate(period.end)}. Para chegar lá, você precisa de ${money(perDay)} por dia.`;
        }
    }

    function filteredTransactions() {
        const now = today();
        return state.transactions.filter(item => {
            if (filters.type !== "all" && item.type !== filters.type) return false;
            if (filters.period === "today") return item.date === now;
            if (filters.period === "7" || filters.period === "30") {
                const diff = daysBetween(item.date, now);
                return diff >= 0 && diff < Number(filters.period);
            }
            return true;
        });
    }

    function renderHistory() {
        const tbody = document.getElementById("qia-history");
        const count = document.getElementById("qia-history-count");
        const items = filteredTransactions().sort((a, b) =>
            b.date.localeCompare(a.date) || b.createdAt - a.createdAt
        );

        if (!items.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="qia-empty">${state.transactions.length ? "Nenhuma movimentação neste filtro." : "Nenhuma movimentação registrada."}</td></tr>`;
            count.textContent = "";
            return;
        }

        const sum = items.reduce((s, i) => s + signed(i), 0);
        count.textContent = `${items.length} ${items.length === 1 ? "movimentação" : "movimentações"} · resultado ${sum < 0 ? "−" : ""}${money(Math.abs(sum))}`;

        tbody.innerHTML = items.map(item => `
            <tr>
                <td>${formatDate(item.date)}</td>
                <td>${escapeHTML(item.description)}</td>
                <td><span class="qia-tag ${item.type}">${item.type === "income" ? "Entrada" : "Saída"}</span></td>
                <td class="${item.type === "income" ? "qia-positive" : "qia-negative"}">${item.type === "income" ? "+" : "−"} ${money(item.amount)}</td>
                <td><div class="qia-row-actions">
                    <button type="button" data-edit="${escapeHTML(item.id)}">Editar</button>
                    <button type="button" data-delete="${escapeHTML(item.id)}">Excluir</button>
                </div></td>
            </tr>
        `).join("");

        tbody.querySelectorAll("[data-edit]").forEach(btn =>
            btn.addEventListener("click", () => editTransaction(btn.dataset.edit)));
        tbody.querySelectorAll("[data-delete]").forEach(btn =>
            btn.addEventListener("click", () => deleteTransaction(btn.dataset.delete)));
    }

    function renderChart() {
        const container = document.getElementById("qia-chart");
        const items = transactionsSorted();
        const entries = [{ label: "Início", value: Number(state.initialBalance || 0) }];
        let balance = entries[0].value;

        // um ponto por dia, com o saldo no fim do dia
        items.forEach(item => {
            balance += signed(item);
            const last = entries[entries.length - 1];
            if (last.label === item.date) last.value = balance;
            else entries.push({ label: item.date, value: balance });
        });

        if (entries.length < 2) {
            container.innerHTML = `<div class="qia-chart-empty">Registre movimentações para visualizar sua evolução financeira.</div>`;
            return;
        }

        const width = 900, height = 230, padX = 30, padTop = 24, padBottom = 34;
        const values = entries.map(e => e.value);
        let min = Math.min(...values, 0);
        let max = Math.max(...values, state.goal > 0 ? state.goal : 0, 0);
        if (min === max) max = min + 1;
        const range = max - min;

        const xOf = i => padX + i * (width - padX * 2) / (entries.length - 1);
        const yOf = v => height - padBottom - ((v - min) / range) * (height - padTop - padBottom);

        const points = entries.map((e, i) => [xOf(i), yOf(e.value)]);
        const line = points.map(p => p.join(",")).join(" ");
        const baseY = yOf(0);
        const area = `${xOf(0)},${baseY} ${line} ${xOf(entries.length - 1)},${baseY}`;

        const goalLine = state.goal > 0
            ? `<line x1="${padX}" y1="${yOf(state.goal)}" x2="${width - padX}" y2="${yOf(state.goal)}" stroke="#d7a934" stroke-width="1.5" stroke-dasharray="6 6"/>
               <text x="${width - padX}" y="${yOf(state.goal) - 6}" text-anchor="end" fill="#d7a934" font-size="12">Meta ${escapeHTML(money(state.goal))}</text>`
            : "";

        const first = entries[1].label, lastLabel = entries[entries.length - 1].label;

        container.innerHTML = `
            <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Gráfico da evolução do saldo">
                <defs>
                    <linearGradient id="qiaArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#8b78ff" stop-opacity=".35"/>
                        <stop offset="100%" stop-color="#8b78ff" stop-opacity="0"/>
                    </linearGradient>
                </defs>
                <line x1="${padX}" y1="${baseY}" x2="${width - padX}" y2="${baseY}" stroke="#29362d" stroke-width="1"/>
                ${goalLine}
                <polygon points="${area}" fill="url(#qiaArea)"/>
                <polyline points="${line}" fill="none" stroke="#8b78ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                ${points.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#8b78ff" stroke="#030906" stroke-width="2"><title>${i === 0 ? "Saldo inicial" : formatDate(entries[i].label)}: ${escapeHTML(money(entries[i].value))}</title></circle>`).join("")}
                <text x="${padX}" y="${height - 10}" fill="#84918a" font-size="12">Início</text>
                <text x="${width - padX}" y="${height - 10}" text-anchor="end" fill="#84918a" font-size="12">${formatDate(lastLabel)}</text>
                ${entries.length > 2 ? `<text x="${xOf(1)}" y="${height - 10}" text-anchor="middle" fill="#84918a" font-size="12">${formatDate(first)}</text>` : ""}
            </svg>
        `;
    }

    function projectionRows(initial, goal, days, start, stopWinPct, stopLossPct) {
        if (!(initial > 0) || !(goal > 0) || !(days > 0)) return [];
        const dailyRate = Math.pow(goal / initial, 1 / days) - 1;
        let previous = initial;
        const rows = [];
        for (let day = 1; day <= days; day++) {
            const projected = day === days ? goal : initial * Math.pow(1 + dailyRate, day);
            const date = new Date(`${start}T12:00:00`);
            date.setDate(date.getDate() + day);
            rows.push({
                day,
                date: dateToISO(date),
                opening: previous,
                gain: projected - previous,
                closing: projected,
                stopWin: previous * stopWinPct / 100,
                stopLoss: previous * stopLossPct / 100
            });
            previous = projected;
        }
        return { dailyRate, rows };
    }

    function renderProjectionChart(chart, initial, rows, startDate, days) {
        const series = [
            { day: 0, date: startDate, value: initial },
            ...rows.map(row => ({ day: row.day, date: row.date, value: row.closing }))
        ];
        const width = 980;
        const height = 270;
        const padLeft = 146;
        const padRight = 28;
        const padTop = 22;
        const padBottom = 46;
        const plotBottom = height - padBottom;
        const values = series.map(point => point.value);
        const dataMin = Math.min(...values);
        const dataMax = Math.max(...values);
        const dataSpan = dataMax - dataMin;
        const verticalPadding = dataSpan > 0
            ? dataSpan * 0.1
            : Math.max(Math.abs(dataMax) * 0.08, 1);
        const minValue = Math.max(0, dataMin - verticalPadding);
        const maxValue = dataMax + verticalPadding;
        const range = maxValue - minValue || 1;
        const plotHeight = plotBottom - padTop;
        const x = index => padLeft + index * (width - padLeft - padRight) / Math.max(1, series.length - 1);
        const y = value => plotBottom - ((value - minValue) / range) * plotHeight;
        const coordinates = series.map((point, index) => ({ x: x(index), y: y(point.value) }));
        const linePoints = coordinates.map(point => `${point.x},${point.y}`).join(" ");
        const areaPoints = `${padLeft},${plotBottom} ${linePoints} ${width - padRight},${plotBottom}`;
        const tickCount = 5;
        const grid = Array.from({ length: tickCount }, (_, index) => {
            const value = maxValue - (range * index / (tickCount - 1));
            const tickY = y(value);
            return `
                <line x1="${padLeft}" y1="${tickY}" x2="${width - padRight}" y2="${tickY}" stroke="#29362d" stroke-width="1" stroke-dasharray="4 5"/>
                <text x="${padLeft - 12}" y="${tickY + 4}" text-anchor="end" fill="#a5b4aa" font-size="14">${escapeHTML(money(value))}</text>
            `;
        }).join("");
        const markerStep = days <= 90 ? 1 : Math.ceil(days / 72);
        const markers = series.map((point, index) => {
            if (index !== series.length - 1 && index % markerStep !== 0) return "";
            const radius = days > 90 ? 2.8 : days > 45 ? 2.5 : 3.5;
            return `<circle cx="${coordinates[index].x}" cy="${coordinates[index].y}" r="${radius}" fill="#13c985" stroke="#07120c" stroke-width="1.5"><title>Dia ${point.day} · ${escapeHTML(formatDate(point.date))} · ${escapeHTML(money(point.value))}</title></circle>`;
        }).join("");
        const lastPoint = series[series.length - 1];

        chart.innerHTML = `
            <div class="qia-projection-plot">
                <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Projeção composta: saldo inicial de ${escapeHTML(money(initial))} no Dia 0 até ${escapeHTML(money(lastPoint.value))} no Dia ${days}">
                <defs>
                    <linearGradient id="qiaProjectionFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#13c985" stop-opacity="0.38"/>
                        <stop offset="100%" stop-color="#13c985" stop-opacity="0.02"/>
                    </linearGradient>
                </defs>
                ${grid}
                <line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${plotBottom}" stroke="#3a4a40" stroke-width="1"/>
                <polygon points="${areaPoints}" fill="url(#qiaProjectionFill)"/>
                <polyline points="${linePoints}" fill="none" stroke="#13c985" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                ${markers}
                </svg>
            </div>
            <div class="qia-projection-endpoints" role="group" aria-label="Datas inicial e final da projeção">
                <span>Dia 0 · ${escapeHTML(formatDate(startDate))}</span>
                <span>Dia ${days} · ${escapeHTML(formatDate(lastPoint.date))}</span>
            </div>
        `;
    }

    function renderProjection() {
        const chart = document.getElementById("qia-projection-chart");
        const tbody = document.getElementById("qia-projection-rows");
        const note = document.getElementById("qia-projection-note");
        if (!chart || !tbody || !note) return;

        const initial = Number(document.getElementById("qia-initial").value);
        const goal = Number(document.getElementById("qia-goal").value);
        const days = Number(document.getElementById("qia-days").value);
        const stopWinPct = Number(document.getElementById("qia-projection-stopwin").value || 0);
        const stopLossPct = Number(document.getElementById("qia-projection-stoploss").value || 0);
        if (!(initial > 0) || !(goal > 0) || !Number.isInteger(days) || days < 1 || days > 3650) {
            note.textContent = "Informe saldo inicial maior que zero, meta maior que zero e período entre 1 e 3.650 dias.";
            chart.innerHTML = `<div class="qia-chart-empty">A projeção aparecerá aqui quando os dados estiverem preenchidos.</div>`;
            tbody.innerHTML = `<tr><td colspan="7" class="qia-empty">Preencha saldo inicial, meta e período.</td></tr>`;
            return;
        }

        const startDate = state.startDate || today();
        const result = projectionRows(initial, goal, days, startDate, stopWinPct, stopLossPct);
        const { dailyRate, rows } = result;
        note.textContent = `Para passar de ${money(initial)} a ${money(goal)} em ${days} dias, o crescimento composto equivalente é ${ (dailyRate * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }% ao dia.`;
        tbody.innerHTML = rows.map(row => `
            <tr>
                <td>${row.day}</td>
                <td>${formatDate(row.date)}</td>
                <td>${money(row.opening)}</td>
                <td class="qia-positive">+ ${money(row.gain)}</td>
                <td><strong>${money(row.closing)}</strong></td>
                <td class="qia-positive">+ ${money(row.stopWin)} (${stopWinPct.toLocaleString("pt-BR")}%)</td>
                <td class="qia-negative">− ${money(row.stopLoss)} (${stopLossPct.toLocaleString("pt-BR")}%)</td>
            </tr>`).join("");

        renderProjectionChart(chart, initial, rows, startDate, days);
    }

    function render() {
        if (!document.querySelector(".qia-overlay")) return;
        document.getElementById("qia-initial").value = state.initialBalance;
        document.getElementById("qia-goal").value = state.goal;
        document.getElementById("qia-days").value = state.days;
        document.getElementById("qia-stopwin").value = state.stopWin || "";
        document.getElementById("qia-stoploss").value = state.stopLoss || "";
        document.getElementById("qia-projection-stopwin").value = state.projectionStopWinPct ?? 15;
        document.getElementById("qia-projection-stoploss").value = state.projectionStopLossPct ?? 20;
        renderAlert();
        renderSummary();
        renderHistory();
        renderChart();
        renderProjection();
    }

    window.addEventListener("qia:remote-state", event => {
        const incoming = event.detail;
        if (!incoming || !Array.isArray(incoming.transactions)) return;
        state = { ...defaultState, ...incoming, transactions: incoming.transactions };
        render();
    });
    window.addEventListener("qia:reset-bank", resetForm);

    function downloadFile(filename, content, type) {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportJSON() {
        const snapshot = window.QIACloudSync?.getSnapshot?.(state) || state;
        downloadFile("goplay-qia-backup.json", JSON.stringify(snapshot, null, 2), "application/json");
        notify("Backup exportado.");
    }

    async function importJSON(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const imported = JSON.parse(reader.result);
                const optionalMoney = v => v === undefined || (Number.isFinite(Number(v)) && Number(v) >= 0);
                const valid =
                    imported &&
                    Array.isArray(imported.transactions) &&
                    (imported.cycles === undefined || Array.isArray(imported.cycles)) &&
                    (imported.deletedTransactions === undefined || Array.isArray(imported.deletedTransactions)) &&
                    Number.isFinite(Number(imported.initialBalance)) &&
                    Number(imported.initialBalance) >= 0 &&
                    Number.isFinite(Number(imported.goal)) &&
                    Number(imported.goal) >= 0 &&
                    Number.isInteger(Number(imported.days)) &&
                    Number(imported.days) >= 1 && Number(imported.days) <= 3650 &&
                    optionalMoney(imported.stopWin) &&
                    optionalMoney(imported.stopLoss) &&
                    (imported.projectionStopWinPct === undefined ||
                        (Number.isFinite(Number(imported.projectionStopWinPct)) && Number(imported.projectionStopWinPct) >= 0 && Number(imported.projectionStopWinPct) <= 1000)) &&
                    (imported.projectionStopLossPct === undefined ||
                        (Number.isFinite(Number(imported.projectionStopLossPct)) && Number(imported.projectionStopLossPct) >= 0 && Number(imported.projectionStopLossPct) <= 100)) &&
                    (imported.startDate == null || /^\d{4}-\d{2}-\d{2}$/.test(imported.startDate)) &&
                    imported.transactions.every(item =>
                        item && ["income", "expense"].includes(item.type) &&
                        Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 &&
                        typeof item.description === "string" && item.description.trim().length > 0 &&
                        /^\d{4}-\d{2}-\d{2}$/.test(item.date)
                    );

                if (!valid) throw new Error("Arquivo inválido.");

                const confirmed = await qiaConfirm(
                    "Os dados atuais serão substituídos pelo conteúdo do backup selecionado.",
                    "Importar backup"
                );
                if (!confirmed) return;

                state = {
                    initialBalance: Number(imported.initialBalance),
                    goal: Number(imported.goal),
                    days: Number(imported.days),
                    stopWin: Number(imported.stopWin || 0),
                    stopLoss: Number(imported.stopLoss || 0),
                    projectionStopWinPct: imported.projectionStopWinPct === undefined ? 15 : Number(imported.projectionStopWinPct),
                    projectionStopLossPct: imported.projectionStopLossPct === undefined ? 20 : Number(imported.projectionStopLossPct),
                    startDate: imported.startDate || today(),
                    transactions: imported.transactions.map(item => ({
                        ...item,
                        description: item.description.trim(),
                        amount: Number(item.amount),
                        id: String(item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`),
                        createdAt: Number(item.createdAt) || Date.now()
                    })),
                    cycles: Array.isArray(imported.cycles) ? imported.cycles : (state.cycles || []),
                    deletedTransactions: Array.isArray(imported.deletedTransactions) ? imported.deletedTransactions : (state.deletedTransactions || []),
                    currentCycleId: String(imported.currentCycleId || state.currentCycleId || ""),
                    currentCycleStartedAt: imported.currentCycleStartedAt || state.currentCycleStartedAt || imported.startDate || today(),
                    _qiaSync: imported._qiaSync && typeof imported._qiaSync === "object" ? imported._qiaSync : (state._qiaSync || defaultState._qiaSync)
                };

                saveState();
                resetForm();
                render();
                notify("Backup importado com sucesso.");
            } catch (error) {
                console.error("Erro na importação:", error);
                notify("Não foi possível importar esse arquivo.");
            } finally {
                event.target.value = "";
            }
        };

        reader.onerror = () => {
            notify("Erro ao ler o arquivo selecionado.");
            event.target.value = "";
        };

        reader.readAsText(file);
    }

    function exportCSV() {
        const rows = [
            ["Data", "Descrição", "Tipo", "Valor"],
            ...transactionsSorted().map(item => [
                item.date,
                item.description,
                item.type === "income" ? "Entrada" : "Saída",
                item.amount.toFixed(2).replace(".", ",")
            ])
        ];

        const csv = "﻿" + rows.map(row =>
            row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";")
        ).join("\n");

        downloadFile("goplay-qia-relatorio.csv", csv, "text/csv;charset=utf-8");
        notify("Relatório CSV exportado.");
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", createInterface);
    } else {
        createInterface();
    }
})();

/* =====================================================
   INSTALAÇÃO DO GO PLAY COM BARRA DE PROGRESSO
===================================================== */

(() => {
    "use strict";

    const installButton = document.getElementById("installAppButton");
    const loading = document.getElementById("installLoading");
    const progressBar = document.getElementById("installProgressBar");
    const loadingTitle = document.getElementById("installLoadingTitle");
    const loadingText = document.getElementById("installLoadingText");
    const progressBox = document.querySelector(".install-progress");

    if (!installButton) {
        return;
    }

    let deferredPrompt = null;

    function appJaEstaInstalado() {
        return (
            window.matchMedia("(display-mode: standalone)").matches ||
            window.navigator.standalone === true
        );
    }

    function mostrarBotao() {
        if (!appJaEstaInstalado()) {
            installButton.classList.remove("is-installed");
        }
    }

    function esconderBotao() {
        installButton.classList.add("is-installed");
    }

    function atualizarProgresso(valor) {
        if (progressBar) {
            progressBar.style.width = `${valor}%`;
        }

        if (progressBox) {
            progressBox.setAttribute("aria-valuenow", String(valor));
        }
    }

    function abrirCarregamento() {
        if (!loading) return;

        loading.hidden = false;
        atualizarProgresso(8);
    }

    function fecharCarregamento() {
        if (loading) {
            loading.hidden = true;
        }
    }

    window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();

        deferredPrompt = event;
        mostrarBotao();
    });

    installButton.addEventListener("click", async () => {
        abrirCarregamento();

        if (loadingTitle) {
            loadingTitle.textContent = "Preparando seu aplicativo...";
        }

        if (loadingText) {
            loadingText.textContent =
                "Verificando a instalação disponível.";
        }

        await new Promise((resolve) => {
            setTimeout(resolve, 350);
        });

        atualizarProgresso(35);

        if (!deferredPrompt) {
            atualizarProgresso(100);

            if (loadingTitle) {
                loadingTitle.textContent =
                    "Instalação pelo navegador";
            }

            if (loadingText) {
                loadingText.textContent =
                    "Abra o menu do navegador e escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.";
            }

            setTimeout(fecharCarregamento, 4500);
            return;
        }

        try {
            if (loadingText) {
                loadingText.textContent =
                    "Aguardando sua confirmação...";
            }

            atualizarProgresso(65);

            await deferredPrompt.prompt();

            const resultado =
                await deferredPrompt.userChoice;

            deferredPrompt = null;

            if (resultado.outcome === "accepted") {
                atualizarProgresso(100);

                if (loadingTitle) {
                    loadingTitle.textContent =
                        "Aplicativo instalado!";
                }

                if (loadingText) {
                    loadingText.textContent =
                        "Abra o ícone do GO PLAY para continuar no painel.";
                }

                esconderBotao();
            } else {
                if (loadingTitle) {
                    loadingTitle.textContent =
                        "Instalação cancelada";
                }

                if (loadingText) {
                    loadingText.textContent =
                        "Você poderá instalar o aplicativo depois pelo botão no topo.";
                }
            }
        } catch (erro) {
            console.error("Erro na instalação:", erro);

            if (loadingTitle) {
                loadingTitle.textContent =
                    "Não foi possível instalar agora";
            }

            if (loadingText) {
                loadingText.textContent =
                    "Tente novamente pelo menu do navegador.";
            }
        }

        setTimeout(fecharCarregamento, 4500);
    });

    window.addEventListener("appinstalled", () => {
        deferredPrompt = null;

        esconderBotao();
        atualizarProgresso(100);
    });

    if (appJaEstaInstalado()) {
        esconderBotao();
    } else {
        mostrarBotao();
    }
})();

/* ==========================================
   GOPLAY — WHATSAPP OFICIAL
========================================== */

window.GOPlay = window.GOPlay || {};

window.GOPlay.WHATSAPP_ADMIN = "5538997425368";

window.GOPlay.abrirWhatsApp = function (plano) {

    const mensagem =
        `Olá! Tenho interesse em contratar o plano ${plano} do GOPlay. Gostaria de receber as informações para pagamento e ativação.`;

    const url =
        `https://wa.me/${window.GOPlay.WHATSAPP_ADMIN}?text=${encodeURIComponent(mensagem)}`;

    window.open(url, "_blank", "noopener,noreferrer");
};
/* =====================================================
   AVISO DE ALTA DEMANDA — lembrar fechamento
===================================================== */

(function () {
    "use strict";

    const notice = document.getElementById("demandNotice");
    if (!notice) return;

    const STORAGE_KEY = "goplay_demand_notice_closed";

    // Se o usuário já fechou antes, esconde o aviso
    try {
        if (localStorage.getItem(STORAGE_KEY) === "1") {
            notice.classList.add("hidden");
        }
    } catch {}

    // Marca como fechado ao clicar no X
    const closeBtn = notice.querySelector(".demand-close");
    if (closeBtn) {
        closeBtn.addEventListener("click", () => {
            try {
                localStorage.setItem(STORAGE_KEY, "1");
            } catch {}
        });
    }
})();
