"use strict";

/* ==========================================
   CONFIGURAÇÕES
========================================== */

const CONFIG = {
    scannerDuration: 7000,
    colorCooldown: 120000,      
    doublesCooldown: 120000,   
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

let colorRunning = false;
let colorButtonStatus = "ANALISANDO";
let doublesButtonStatus = "ANALISANDO";
let doublesRunning = false;
let audioContext = null;
let navigationReady = false;

/* ID do timeout do reset automático (30s).
   Guardado para poder cancelar agendamentos antigos e evitar
   que um reset dispare em cima de uma análise recém-gerada. */
let resetTimerId = null;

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
   RESET AUTOMÁTICO (APÓS 30 SEGUNDOS)
   Guarda o ID do timeout para cancelar
   agendamentos antigos e evitar que um reset
   dispare em cima de uma análise recém-gerada.
========================================== */

function resetAnalysisAfterDelay() {
    // Cancela qualquer reset pendente antes de agendar um novo
    if (resetTimerId !== null) {
        clearTimeout(resetTimerId);
        resetTimerId = null;
    }

    resetTimerId = setTimeout(() => {
        resetTimerId = null;

        // 1. Reseta o Painel de Cores
        if (playerPercent) playerPercent.innerHTML = "--<small>%</small>";
        if (tiePercent) tiePercent.innerHTML = "--<small>%</small>";
        if (bankerPercent) bankerPercent.innerHTML = "--<small>%</small>";

        colorSummary?.classList.add("hidden");

        document.querySelectorAll(".color-card").forEach(card => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });

        document.querySelectorAll(".ca-card-fill").forEach(fill => {
            fill.style.setProperty("--percent", "0%");
        });

        applyMultiplier(null);

        // 2. Reseta o Painel de Duplos
        resetDice();
        doublesSummary?.classList.add("hidden");
        const doublesAiResults =
            document.getElementById("doublesAiResults");

        if (doublesAiResults) {
            doublesAiResults.innerHTML = "";
        }

    }, 40000); // 30 segundos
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
    try {
        const ctx = await getAudioContext();
        if (!ctx) return;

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
    try {
        const ctx = await getAudioContext();
        if (!ctx) return;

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
    const bar = document.getElementById("multiplierProgress");
    const levelEl = document.getElementById("multiplierLevel");
    const progressbar = document.getElementById("multiplierProgressbar");

    let label;
    if (typeof labelOrPercent === "string") label = labelOrPercent;
    else if (typeof labelOrPercent === "number") label = classifyMultiplier(labelOrPercent);
    else label = null;

    const state = stateFromLabel(label);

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
    const protEl  = document.getElementById("caProtectionText");
    if (levelEl) levelEl.textContent = ANALYSIS_META.level;
    if (protEl)  protEl.textContent  = ANALYSIS_META.protection;

    if (ANALYSIS_META.multiplierLabel) {
        applyMultiplier(ANALYSIS_META.multiplierLabel);
    }
};

/* ==========================================
   SIMULAÇÃO VISUAL DE CORES
   - Modo sorteado a cada análise: SEM GALE, ATÉ G1 ou ATÉ G2
   - Percentual da vencedora (JOGADOR ou BANCA) depende do modo:
       SEM GALE: 55–60% | ATÉ G1: 80–90% | ATÉ G2: 88–97%
   - EMPATE sempre entre 0 e tieMax (3)
   - A outra opção (perdedora) fica com o restante
========================================== */

const GALE_MODES = [
    { label: "SEM GALE", min: 55, max: 60 },
    { label: "ATÉ G1",   min: 80, max: 90 },
    { label: "ATÉ G2",   min: 88, max: 97 }
];

// Modo da análise atual (usado também para atualizar o painel "ANÁLISE COM ...").
let currentGaleMode = GALE_MODES[1];

function generateDemoPercentages() {
    // Sorteia o modo de gale desta análise
    currentGaleMode = GALE_MODES[randomInt(0, GALE_MODES.length - 1)];

    // Sorteia qual entre JOGADOR e BANCA será a vencedora
    const vencedora = randomInt(0, 1) === 0 ? "player" : "banker";
    const perdedora = vencedora === "player" ? "banker" : "player";

    // Empate: sempre entre 0 e o máximo permitido (3)
    const tie = randomInt(0, CONFIG.tieMax);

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

function animateNumber(element, target) {
    if (!element) return;
    if (element._animFrame) {
        cancelAnimationFrame(element._animFrame);
        element._animFrame = null;
    }
    element.innerHTML = `${Number(target)}<small>%</small>`;
}

function showColorSummary(values) {
    const options = [
        { name: "JOGADOR", value: Number(values.player), className: "player", fill: "#playerFill" },
        { name: "EMPATE",  value: Number(values.tie),    className: "tie",    fill: "#tieFill"    },
        { name: "BANCA",   value: Number(values.banker), className: "banker", fill: "#bankerFill" }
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
            const maxTie = CONFIG.tieMax || 3;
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

    if (ANALYSIS_META.multiplierLabel == null) {
        applyMultiplier(highest);
    }

    colorSummary?.classList.remove("hidden");
}

/* ==========================
