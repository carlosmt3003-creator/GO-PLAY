"use strict";

(() => {
    const widget = document.querySelector(".certeira-widget");
    const button = document.querySelector(".certeira-float-button");
    const panel = document.querySelector(".certeira-panel");
    const header = document.querySelector(".certeira-header");
    const generateButton = document.getElementById("certeiraGenerate");
    const result = document.getElementById("certeiraResult");
    const demoResult = document.getElementById("certeiraDemoResult");

    if (!widget || !button || !panel || !header || !generateButton || !result) {
        return;
    }

    const COOLDOWN = 30 * 60 * 1000;
    const DURATION = 40 * 1000;
    const STEP_DURATION = 10 * 1000;
    const COOLDOWN_KEY = "goplay_certeira_cooldown";
     const MODO_TESTE = false; // true = sem bloqueio (só para testar)
   
   

    const POSITION_KEY = "goplay_certeira_position";

    const stages = [
    {
        ai: "deepseek",
        name: "DeepSeek",
        message: "Processando dados históricos...",
        duration: "10 segundos"
    },
    {
        ai: "gpt",
        name: "GPT",
        message: "Detectando padrões estatísticos...",
        duration: "10 segundos"
    },
    {
        ai: "claude",
        name: "Claude",
        message: "Realizando análise comparativa...",
        duration: "10 segundos"
    },
    {
        ai: "gemini",
        name: "Gemini",
        message: "Integrando resultados e consolidando relatório...",
        duration: "10 segundos"
    }
];
    let running = false;
    let stageTimeout = null;
    let cooldownInterval = null;
    let progressInterval = null;
    let analysisStartedAt = 0;

    const cards = Array.from(
        document.querySelectorAll(".certeira-ai-option")
    );

    /* ESTADO VISUAL INICIAL */

    function resetCards() {
        cards.forEach(card => {
            card.classList.remove("certeira-ai-active");

            const stage = card.querySelector(".certeira-ai-stage");
            if (stage) stage.remove();
        });
    }

    function setButtonLabel(text) {
        button.innerHTML = `
            <span class="certeira-icon">✦</span>
            <span class="certeira-label">${text}</span>
        `;
    }

    /* RESULTADO DEMONSTRATIVO: EXIBE APENAS PLAYER OU BANKER */

    function resetDemoOutcome() {
        const playerCard = document.getElementById("certeiraPlayer");
        const bankerCard = document.getElementById("certeiraBanker");

        if (playerCard) playerCard.hidden = false;
        if (bankerCard) bankerCard.hidden = false;

        if (demoResult) {
            demoResult.classList.remove("certeira-result-show");
        }
    }

    function showDemoOutcome() {
        if (!demoResult) return;

        const playerCard = document.getElementById("certeiraPlayer");
        const bankerCard = document.getElementById("certeiraBanker");

        if (!playerCard || !bankerCard) {
            demoResult.hidden = false;
            return;
        }

        const isPlayer = Math.random() < 0.5;
        const selectedCard = isPlayer ? playerCard : bankerCard;
        const otherCard = isPlayer ? bankerCard : playerCard;
        const percentage = Math.floor(Math.random() * 7) + 93;

        otherCard.hidden = true;
        selectedCard.hidden = false;

        const label = selectedCard.querySelector("strong");
        const detail = selectedCard.querySelector("span");

        if (label) {
            label.textContent = isPlayer ? "PLAYER" : "BANKER";
        }

        if (detail) {
            detail.textContent = `${percentage}% `;
        }

        let entry = demoResult.querySelector(".certeira-entry");
        if (!entry) {
            entry = document.createElement("p");
            entry.className = "certeira-entry";
            demoResult.appendChild(entry);
        }
        entry.textContent = "Entrada sem gale!";

        demoResult.hidden = false;
        demoResult.classList.remove("certeira-result-show");
        void demoResult.offsetWidth;
        demoResult.classList.add("certeira-result-show");
    }

    /* ETAPA ATUAL */

    function activateStage(index) {
        resetCards();

        const current = stages[index];
        const card = cards.find(item => {
            const input = item.querySelector("input");
            return input?.value === current.ai;
        });

        if (card) {
            card.classList.add("certeira-ai-active");

            const caption = document.createElement("small");
            caption.className = "certeira-ai-stage";
            caption.textContent = current.message;
            card.appendChild(caption);
        }

        result.textContent = current.message;

        if (index === 3) {
            generateButton.textContent = "FINALIZANDO GO PLAY...";
        } else {
            generateButton.textContent =
                `${current.name.toUpperCase()} · ETAPA ${index + 1}/4`;
        }
    }

    /* PROGRESSO */

    function updateProgress() {
        const progress = document.querySelector(".certeira-progress-fill");
        if (!progress) return;

        const elapsed = Date.now() - analysisStartedAt;
        const percentage = Math.min(100, (elapsed / DURATION) * 100);
        progress.style.width = `${percentage}%`;
    }

    function createProgress() {
        let progress = document.querySelector(".certeira-progress");

        if (!progress) {
            progress = document.createElement("div");
            progress.className = "certeira-progress";

            const fill = document.createElement("div");
            fill.className = "certeira-progress-fill";
            progress.appendChild(fill);
            result.after(progress);
        }
    }

    /* FINALIZAR DEMONSTRAÇÃO */

    function finishAnalysis() {
        clearTimeout(stageTimeout);
        clearInterval(progressInterval);

        running = false;
        widget.classList.remove("is-running");
        generateButton.disabled = true;
        generateButton.textContent = "ANÁLISE FINALIZADA!";

        
        const progress = document.querySelector(
            ".certeira-progress-fill"
        );

        if (progress) {
            progress.style.width = "100%";
        }

       
        // Mostra apenas um resultado, escolhido aleatoriamente.
        showDemoOutcome();

        // Aguarda 10 segundos antes de reiniciar.
        setTimeout(() => {
            resetCards();

            if (demoResult) {
                demoResult.hidden = true;
            }
            resetDemoOutcome();

            if (MODO_TESTE) {
                generateButton.disabled = false;
                generateButton.textContent = "✦ GERAR ANÁLISE";
                result.textContent = "Pronto para uma nova demonstração.";
                cards.forEach(card => {
    let stage = card.querySelector(".certeira-ai-stage");

    if (!stage) {
        stage = document.createElement("small");
        stage.className = "certeira-ai-stage";
        card.appendChild(stage);
    }

    stage.textContent = "Finalizado!";
});
                setButtonLabel("ANÁLISE CERTEIRA!");
            } else {
                startCooldown();
            }
        }, 10000);
    }

    /* SEQUÊNCIA DAS QUATRO IAs */

    function runStage(index) {
        if (index >= stages.length) {
            finishAnalysis();
            return;
        }

        activateStage(index);
        stageTimeout = setTimeout(() => {
            runStage(index + 1);
        }, STEP_DURATION);
    }

    /* INICIAR ANÁLISE */
function startAnalysis() {
    if (running) return;              // já está analisando: ignora o clique

    if (isLocked()) {
        updateCooldown();
        return;
    }

    running = true;
    widget.classList.add("is-running");

    const selected = document.querySelector(
        'input[name="certeiraIA"]:checked'
    );
    const selectedAI = selected?.value;

    if (!selectedAI) {
        running = false;
        widget.classList.remove("is-running");
        return;
    }

    // Trava já no início: análise (40s) + espera final (10s) + 30 min.
    // Se a página for atualizada agora, o botão continua bloqueado.
    if (!MODO_TESTE) {
        localStorage.setItem(
            COOLDOWN_KEY,
            String(Date.now() + DURATION + 10000 + COOLDOWN)
        );
    }

    generateButton.disabled = true;
    generateButton.textContent = "INICIANDO ANÁLISE...";

    if (demoResult) {
        demoResult.hidden = true;
    }
    resetDemoOutcome();
    resetCards();

    analysisStartedAt = Date.now();
    createProgress();

    const progress = document.querySelector(
        ".certeira-progress-fill"
    );
    if (progress) {
        progress.style.width = "0%";
    }

    runStage(0);
    progressInterval = setInterval(updateProgress, 100);
}
    /* EVENTO DO BOTÃO */

    generateButton.addEventListener("click", startAnalysis);

 /* BLOQUEIO DE 30 MINUTOS */

function getEndTime() {
    const saved = Number(localStorage.getItem(COOLDOWN_KEY)) || 0;

    // Limite máximo possível, para ignorar valores adulterados
    const max = Date.now() + DURATION + 10000 + COOLDOWN;

    return Math.min(saved, max);
}

function isLocked() {
    return Date.now() < getEndTime();
}

function formatTime(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/* Só liga o contador (não mexe no prazo salvo) */
function runCooldownTimer() {
    clearInterval(cooldownInterval);
    updateCooldown();
    cooldownInterval = setInterval(updateCooldown, 1000);
}

/* Grava um novo prazo de 30 minutos a partir de agora */
function startCooldown() {
    localStorage.setItem(COOLDOWN_KEY, String(Date.now() + COOLDOWN));
    runCooldownTimer();
}

function updateCooldown() {
    if (running) return;   // durante a análise, não mexe no botão

    const remaining = getEndTime() - Date.now();

    if (remaining <= 0) {
        unlock();
        return;
    }

    generateButton.disabled = true;
    generateButton.textContent = `BLOQUEADO · ${formatTime(remaining)}`;
    setButtonLabel(`LIBERA EM ${formatTime(remaining)}`);
    result.textContent =
        `Aguarde ${formatTime(remaining)} para a próxima Analise.`;
}

function unlock() {
    clearInterval(cooldownInterval);
    localStorage.removeItem(COOLDOWN_KEY);

    generateButton.disabled = false;
    generateButton.textContent = "✦ GERAR ANÁLISE";
    setButtonLabel("ANÁLISE CERTEIRA!");
    result.textContent = "ANÁLISE CERTEIRA LIBERADA!";
    widget.open = false;
}

    /* ABERTURA DO PAINEL */

    bbutton.addEventListener("click", event => {
    if (running) {
        event.preventDefault();
        widget.open = false;
        return;
    }

    if (isLocked()) {
        event.preventDefault();
        widget.open = false;
        updateCooldown();
    }
});

    /* CAIXA ARRASTÁVEL */

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;

    header.style.cursor = "grab";
    header.style.touchAction = "none";

    function savePosition() {
        const rect = widget.getBoundingClientRect();
        localStorage.setItem(POSITION_KEY, JSON.stringify({
            left: rect.left,
            top: rect.top
        }));
    }

    function restorePosition() {
        try {
            const saved = JSON.parse(localStorage.getItem(POSITION_KEY));
            if (!saved) return;

            const maxLeft = window.innerWidth - widget.offsetWidth;
            const maxTop = window.innerHeight - widget.offsetHeight;

            widget.style.left =
                `${Math.max(0, Math.min(saved.left, maxLeft))}px`;
            widget.style.top =
                `${Math.max(0, Math.min(saved.top, maxTop))}px`;
            widget.style.right = "auto";
            widget.style.bottom = "auto";
        } catch {
            localStorage.removeItem(POSITION_KEY);
        }
    }

    header.addEventListener("pointerdown", event => {
        if (event.target.closest("button, input")) return;

        dragging = true;
        const rect = widget.getBoundingClientRect();
        originX = rect.left;
        originY = rect.top;
        startX = event.clientX;
        startY = event.clientY;

        widget.style.left = `${originX}px`;
        widget.style.top = `${originY}px`;
        widget.style.right = "auto";
        widget.style.bottom = "auto";

        header.setPointerCapture(event.pointerId);
    });

    header.addEventListener("pointermove", event => {
        if (!dragging) return;

        const maxLeft = window.innerWidth - widget.offsetWidth;
        const maxTop = window.innerHeight - widget.offsetHeight;

        const left = Math.max(
            0,
            Math.min(originX + event.clientX - startX, maxLeft)
        );
        const top = Math.max(
            0,
            Math.min(originY + event.clientY - startY, maxTop)
        );

        widget.style.left = `${left}px`;
        widget.style.top = `${top}px`;
    });

    function stopDragging() {
        if (!dragging) return;

        dragging = false;
        header.style.cursor = "grab";
        savePosition();
    }

    header.addEventListener("pointerup", stopDragging);
    header.addEventListener("pointercancel", stopDragging);
    window.addEventListener("resize", restorePosition);

    /* ARRASTAR O BOTÃO FLUTUANTE COM O PAINEL FECHADO */

let buttonPointerId = null;
let buttonStartX = 0;
let buttonStartY = 0;
let buttonOriginX = 0;
let buttonOriginY = 0;
let buttonWasDragged = false;

button.addEventListener("pointerdown", event => {
    // Este comportamento é para o botão fechado.
    if (widget.open || event.button !== 0) return;

    buttonPointerId = event.pointerId;
    buttonStartX = event.clientX;
    buttonStartY = event.clientY;

    const rect = widget.getBoundingClientRect();
    buttonOriginX = rect.left;
    buttonOriginY = rect.top;
    buttonWasDragged = false;

    button.setPointerCapture(event.pointerId);
});

button.addEventListener("pointermove", event => {
    if (buttonPointerId !== event.pointerId) return;

    const deltaX = event.clientX - buttonStartX;
    const deltaY = event.clientY - buttonStartY;

    // Evita mover o widget por cliques pequenos.
    if (!buttonWasDragged && Math.hypot(deltaX, deltaY) < 6) return;

    buttonWasDragged = true;
    event.preventDefault();

    const maxLeft = window.innerWidth - widget.offsetWidth;
    const maxTop = window.innerHeight - widget.offsetHeight;

    const left = Math.max(0, Math.min(buttonOriginX + deltaX, maxLeft));
    const top = Math.max(0, Math.min(buttonOriginY + deltaY, maxTop));

    widget.style.left = `${left}px`;
    widget.style.top = `${top}px`;
    widget.style.right = "auto";
    widget.style.bottom = "auto";
});

function finishButtonDrag(event) {
    if (buttonPointerId !== event.pointerId) return;

    buttonPointerId = null;

    if (buttonWasDragged) {
        savePosition();

        // Impede que soltar após arrastar abra o painel.
        event.preventDefault();
        setTimeout(() => {
            buttonWasDragged = false;
        }, 0);
    }
}

button.addEventListener("pointerup", finishButtonDrag);
button.addEventListener("pointercancel", finishButtonDrag);

// Cancela a abertura do <details> se o gesto foi um arraste.
button.addEventListener("click", event => {
    if (buttonWasDragged) {
        event.preventDefault();
        event.stopPropagation();
        buttonWasDragged = false;
    }
}, true);

    /* INICIALIZAÇÃO */

    resetCards();
    resetDemoOutcome();
    restorePosition();

   if (isLocked()) {
    runCooldownTimer();     // retoma o contador sem reiniciar os 30 minutos
} else {
        setButtonLabel("ANÁLISE CERTEIRA!");
        generateButton.disabled = false;
    }
})();