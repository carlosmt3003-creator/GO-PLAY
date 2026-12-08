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

    /* CONSTANTES */

    const COOLDOWN = 30 * 60 * 1000;     // bloqueio de 30 minutos
    const DURATION = 40 * 1000;          // duração da análise
    const STEP_DURATION = 10 * 1000;     // tempo de cada IA
    const RESULT_TIME = 30 * 1000;       // tempo que o resultado fica na tela
    const COOLDOWN_KEY = "goplay_certeira_cooldown";
    const POSITION_KEY = "goplay_certeira_position";
    const MODO_TESTE = false;            // true = sem bloqueio (só para testar)

       const stages = [
        {
            ai: "deepseek",
            name: "DeepSeek",
            logo: "img/deepseek.png",
            message: "Processando dados históricos...",
            duration: "10 segundos"
        },
        {
            ai: "gpt",
            name: "GPT",
            logo: "img/gpt.png",
            message: "Detectando padrões estatísticos...",
            duration: "10 segundos"
        },
        {
            ai: "claude",
            name: "Claude",
            logo: "img/claude.png",
            message: "Realizando análise comparativa...",
            duration: "10 segundos"
        },
        {
            ai: "gemini",
            name: "Gemini",
            logo: "img/gemini.png",
            message: "Integrando resultados e consolidando relatório...",
            duration: "10 segundos"
        }
    ];
    /* ESTADO */

    let running = false;
    let resultVisible = false;
    let stageTimeout = null;
    let cooldownInterval = null;
    let progressInterval = null;
    let analysisStartedAt = 0;
    let audioCtx = null;

    // Arrastar o painel pelo cabeçalho
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originX = 0;
    let originY = 0;

    // Arrastar o botão flutuante
    let dragPointerId = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOriginX = 0;
    let dragOriginY = 0;
    let dragMoved = false;
    let ignoreSummaryClick = false;

    const cards = Array.from(
        document.querySelectorAll(".certeira-ai-option")
    );

    /* SOM */

    // Prepara o áudio (precisa ser chamado dentro de um clique)
    function prepareAudio() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!audioCtx) audioCtx = new AC();
            if (audioCtx.state === "suspended") audioCtx.resume();
        } catch {}
    }

    // Três apitos curtos + vibração no celular
        const ALERT_TIME = 3600;   // quanto tempo dura o alarme e o vermelho
    let alertTimeout = null;

    // Letras ficam vermelhas enquanto o alarme toca
    function startAlertStyle() {
        widget.classList.add("certeira-alert");
        clearTimeout(alertTimeout);
        alertTimeout = setTimeout(() => {
            widget.classList.remove("certeira-alert");
        }, ALERT_TIME);
    }

    // Alarme de sirene (agudo/grave alternando) + vibração
    function beep() {
        startAlertStyle();

        try {
            if (audioCtx) {
                if (audioCtx.state === "suspended") audioCtx.resume();

                const master = audioCtx.createGain();
                master.gain.value = 0.55;
                master.connect(audioCtx.destination);

                const notes = [1320, 880];     // agudo e grave
                const start = audioCtx.currentTime;

                for (let i = 0; i < 16; i++) {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    const t = start + i * 0.22;

                    osc.type = "square";       // som mais forte e chamativo
                    osc.frequency.value = notes[i % 2];

                    gain.gain.setValueAtTime(0.0001, t);
                    gain.gain.exponentialRampToValueAtTime(1, t + 0.01);
                    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

                    osc.connect(gain);
                    gain.connect(master);
                    osc.start(t);
                    osc.stop(t + 0.22);
                }
            }

            if (navigator.vibrate) {
                navigator.vibrate([300, 120, 300, 120, 300, 120, 300]);
            }
        } catch {}
    }
    /* ESTADO VISUAL */

        function resetCards() {
        cards.forEach(card => {
            card.classList.remove("certeira-ai-active", "certeira-ai-done");

            const stage = card.querySelector(".certeira-ai-stage");
            if (stage) stage.remove();
        });
    }

    // IA analisada: continua acesa e "em pé" até o fim do tempo
    function markCardDone(card) {
        card.classList.remove("certeira-ai-active");
        card.classList.add("certeira-ai-done");

        let stage = card.querySelector(".certeira-ai-stage");
        if (!stage) {
            stage = document.createElement("small");
            stage.className = "certeira-ai-stage";
            card.appendChild(stage);
        }
        stage.textContent = "✓ Análise concluída";
    }

            function setButtonLabel(text, iconSrc) {
        const icon = iconSrc
            ? `<img class="certeira-icon certeira-icon-img" src="${iconSrc}" alt="">`
            : `<span class="certeira-icon">✦</span>`;

        button.innerHTML = `${icon}<span class="certeira-label">${text}</span>`;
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
        // a IA anterior termina, mas continua acesa
        cards.forEach(card => {
            if (card.classList.contains("certeira-ai-active")) {
                markCardDone(card);
            }
        });

        const current = stages[index];
        const card = cards.find(item => {
            const input = item.querySelector("input");
            return input?.value === current.ai;
        });

        if (card) {
            card.classList.remove("certeira-ai-done");
            card.classList.add("certeira-ai-active");

            const old = card.querySelector(".certeira-ai-stage");
            if (old) old.remove();

            const caption = document.createElement("small");
            caption.className = "certeira-ai-stage";
            caption.textContent = current.message;
            card.appendChild(caption);
        }

        result.textContent = current.message;
        setButtonLabel(`${current.name} ${index + 1}/4`);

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
        resultVisible = true;
        widget.classList.remove("is-running");
        generateButton.disabled = true;
        generateButton.textContent = "ANÁLISE FINALIZADA!";
        setButtonLabel("RESULTADO PRONTO!");

        const progress = document.querySelector(".certeira-progress-fill");
        if (progress) progress.style.width = "100%";

        showDemoOutcome();
                // a última IA também termina e as 4 ficam acesas durante o resultado
        cards.forEach(card => {
            if (card.classList.contains("certeira-ai-active")) {
                markCardDone(card);
            }
        });
        beep();

        // Resultado fica 30 segundos e depois volta ao normal.
        setTimeout(() => {
            resultVisible = false;
            resetCards();



            if (demoResult) demoResult.hidden = true;
            resetDemoOutcome();

            if (MODO_TESTE) {
                generateButton.disabled = false;
                generateButton.textContent = "✦ GERAR ANÁLISE";
                result.textContent = "Pronto para uma nova Ánalise.";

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
        }, RESULT_TIME);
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
        prepareAudio();
        widget.classList.add("is-running");

        

        // Trava já no início: análise (40s) + resultado (30s) + 30 min.
        // Se a página for atualizada agora, o botão continua bloqueado.
        if (!MODO_TESTE) {
            localStorage.setItem(
                COOLDOWN_KEY,
                String(Date.now() + DURATION + RESULT_TIME + COOLDOWN)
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

        const progress = document.querySelector(".certeira-progress-fill");
        if (progress) {
            progress.style.width = "0%";
        }

        runStage(0);
        progressInterval = setInterval(updateProgress, 100);
    }

    generateButton.addEventListener("click", startAnalysis);

    /* BLOQUEIO DE 30 MINUTOS */

    function getEndTime() {
        const saved = Number(localStorage.getItem(COOLDOWN_KEY)) || 0;

        // Limite máximo possível, para ignorar valores adulterados
        const max = Date.now() + DURATION + RESULT_TIME + COOLDOWN;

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

    // Só liga o contador (não mexe no prazo salvo)
    function runCooldownTimer() {
        clearInterval(cooldownInterval);
        updateCooldown();
        cooldownInterval = setInterval(updateCooldown, 1000);
    }

    // Grava um novo prazo de 30 minutos a partir de agora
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

    button.addEventListener("click", event => {
        // Soltou depois de arrastar: não abre/fecha.
        if (ignoreSummaryClick) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            return;
        }

        // Durante a análise e durante o resultado: abrir e fechar livremente.
        if (running || resultVisible) return;

        // Bloqueio de 30 minutos
        if (isLocked()) {
            event.preventDefault();
            event.stopPropagation();
            widget.open = false;
            updateCooldown();
        }
    }, true);

    /* POSIÇÃO SALVA */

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

    /* ARRASTAR O BOTÃO FLUTUANTE (PAINEL FECHADO) */

    button.style.touchAction = "none";
    button.style.userSelect = "none";
    button.style.cursor = "grab";

    button.addEventListener("pointerdown", event => {
        if (widget.open) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;

        dragPointerId = event.pointerId;
        dragStartX = event.clientX;
        dragStartY = event.clientY;

        const rect = widget.getBoundingClientRect();
        dragOriginX = rect.left;
        dragOriginY = rect.top;
        dragMoved = false;

        button.setPointerCapture(event.pointerId);
    });

    button.addEventListener("pointermove", event => {
        if (dragPointerId !== event.pointerId) return;

        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;

        // Evita mover o widget por cliques pequenos.
        if (!dragMoved && Math.hypot(dx, dy) < 5) return;

        dragMoved = true;
        event.preventDefault();

        const maxLeft = window.innerWidth - widget.offsetWidth;
        const maxTop = window.innerHeight - button.offsetHeight;

        const left = Math.max(0, Math.min(dragOriginX + dx, maxLeft));
        const top = Math.max(0, Math.min(dragOriginY + dy, maxTop));

        widget.style.left = `${left}px`;
        widget.style.top = `${top}px`;
        widget.style.right = "auto";
        widget.style.bottom = "auto";
    });

    function endFloatingButtonDrag(event) {
        if (dragPointerId !== event.pointerId) return;

        dragPointerId = null;

        if (dragMoved) {
            event.preventDefault();
            ignoreSummaryClick = true;
            savePosition();

            // Impede que soltar após arrastar abra o painel.
            setTimeout(() => {
                ignoreSummaryClick = false;
            }, 300);
        }

        dragMoved = false;
    }

    button.addEventListener("pointerup", endFloatingButtonDrag);
    button.addEventListener("pointercancel", endFloatingButtonDrag);

    /* ARRASTAR O PAINEL PELO CABEÇALHO (PAINEL ABERTO) */

    header.style.cursor = "grab";
    header.style.touchAction = "none";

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

    /* INICIALIZAÇÃO */

    // Em modo teste, apaga qualquer bloqueio salvo ao carregar a página.
    if (MODO_TESTE) {
        localStorage.removeItem(COOLDOWN_KEY);
    }
        // Marca cada caixa com o nome da IA (usado pelo CSS para escolher a cor)
        cards.forEach(card => {
        const input = card.querySelector("input");
        if (input) {
            input.checked = false;    // nada vem marcado
            input.disabled = true;    // usuário não consegue selecionar
        }
        card.dataset.ai = input?.value || "";
    });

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