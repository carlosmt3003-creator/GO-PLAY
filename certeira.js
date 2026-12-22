"use strict";

(() => {
    const widget = document.querySelector(".certeira-widget");
    const button = document.querySelector(".certeira-float-button");
    const panel = document.querySelector(".certeira-panel");
    const generateButton = document.getElementById("certeiraGenerate");
    const result = document.getElementById("certeiraResult");
    const demoResult = document.getElementById("certeiraDemoResult");

    if (!widget || !button || !panel || !generateButton || !result) {
        return;
    }

    /* CONSTANTES */

    const COOLDOWN = 30 * 60 * 1000;     // bloqueio entre análises (30 minutos)
    const STEP_DURATION = 10 * 1000;     // tempo de cada IA
    let analysisDuration = 40 * 1000;
    const RESULT_TIME = 30 * 1000;       // tempo que o resultado fica na tela
    const ALERT_TIME = 3600;             // duração do alarme e das letras vermelhas
    const LEGACY_COOLDOWN_KEY = "goplay_certeira_cooldown";
    const COOLDOWN_KEYS = {
        mega: "goplay_certeira_cooldown_mega",
        football: "goplay_certeira_cooldown_football"
    };
    const getGameMode = () => document.documentElement.dataset.gameMode === "football" ? "football" : "mega";
    const getCooldownKey = () => COOLDOWN_KEYS[getGameMode()];

    function migrateLegacyCooldown() {
        const legacyEnd = Number(localStorage.getItem(LEGACY_COOLDOWN_KEY)) || 0;
        const megaEnd = Number(localStorage.getItem(COOLDOWN_KEYS.mega)) || 0;
        if (legacyEnd > Date.now() && legacyEnd > megaEnd) {
            localStorage.setItem(COOLDOWN_KEYS.mega, String(legacyEnd));
        }
        localStorage.removeItem(LEGACY_COOLDOWN_KEY);
    }
    const OLD_POSITION_KEY = "goplay_certeira_position";   // só para limpar
    const MODO_TESTE = false;            // true = sem bloqueio (só para testar)

    const stages = [
        {
            ai: "deepseek",
            name: "DeepSeek",
            message: "Analisando dados históricos e tendências."
        },
        {
            ai: "gpt",
            name: "GPT",
            message: "Identificando padrões e sinais relevantes."
        },
        {
            ai: "claude",
            name: "Claude Opus 5.5",
            message: "Comparando resultados e critérios da análise."
        },
        {
            ai: "gemini",
            name: "Gemini",
            message: "Consolidando a síntese final dos resultados."
        }
    ];

    /* ESTADO */

    let running = false;
    let selectedStages = stages;
    let resultVisible = false;
    let stageTimeout = null;
    let cooldownInterval = null;
    let activeCooldownKey = getCooldownKey();
    let analysisCooldownKey = null;
    let progressInterval = null;
    let analysisStartedAt = 0;
    let audioCtx = null;
    let alertTimeout = null;
    let rollTimer = null;
    const MASTER_AUDIO_STORAGE_KEY = "goplay_master_audio_muted";
    let masterAudioMuted = (() => {
        try { return localStorage.getItem(MASTER_AUDIO_STORAGE_KEY) === "true"; }
        catch (_) { return false; }
    })();

    function syncMasterAudioMuted(value) {
        masterAudioMuted = Boolean(value);
        if (!audioCtx) return;
        const operation = masterAudioMuted ? audioCtx.suspend?.() : audioCtx.resume?.();
        operation?.catch?.(() => {});
    }

    window.addEventListener("goplay:master-audio-muted", event => {
        syncMasterAudioMuted(event.detail?.muted);
    });
    window.addEventListener("storage", event => {
        if (event.key === MASTER_AUDIO_STORAGE_KEY) syncMasterAudioMuted(event.newValue === "true");
    });

    const cards = Array.from(
        document.querySelectorAll(".certeira-ai-option")
    );

    /* SOM E ALARME */

    // Prepara o áudio (precisa ser chamado dentro de um clique)
    function prepareAudio() {
        if (masterAudioMuted) return;
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!audioCtx) audioCtx = new AC();
            if (audioCtx.state === "suspended") audioCtx.resume();
        } catch {}
    }

    // Letras vermelhas enquanto o alarme toca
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
            if (!masterAudioMuted && audioCtx) {
                if (audioCtx.state === "suspended") audioCtx.resume();

                const master = audioCtx.createGain();
                master.gain.value = 0.55;
                master.connect(audioCtx.destination);

                const notes = [1320, 880];
                const start = audioCtx.currentTime;

                for (let i = 0; i < 16; i++) {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    const t = start + i * 0.22;

                    osc.type = "square";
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

    /* ESTADO VISUAL DAS IAs */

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

    /* DADOS */

    function randomFace() {
        return Math.floor(Math.random() * 6) + 1;
    }

    function renderDie(die, value) {
        die.dataset.v = String(value);
    }

    // Os dados giram trocando de face e depois param no resultado
    function rollDice(card) {
        const dice = Array.from(card.querySelectorAll(".certeira-die"));
        const finals = dice.map(randomFace);
        const settleAt = [12, 17];
        let ticks = 0;

        clearInterval(rollTimer);

        dice.forEach(die => {
            die.classList.add("is-rolling");
            renderDie(die, randomFace());
        });

        rollTimer = setInterval(() => {
            ticks++;
            let rolling = 0;

            dice.forEach((die, i) => {
                if (ticks >= (settleAt[i] ?? 12)) {
                    if (die.classList.contains("is-rolling")) {
                        renderDie(die, finals[i]);
                        die.classList.remove("is-rolling");
                    }
                } else {
                    renderDie(die, randomFace());
                    rolling++;
                }
            });

            if (!rolling) clearInterval(rollTimer);
        }, 95);
    }

    /* RESULTADO DEMONSTRATIVO */

    function resetDemoOutcome() {
        clearInterval(rollTimer);

        document.querySelectorAll(".certeira-die").forEach(die => {
            die.classList.remove("is-rolling");
        });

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

        const footballMode = document.documentElement.dataset.gameMode === "football";
        const predictedLeader = window.GOPlayFootball?.leader;
        const isPlayer = footballMode && predictedLeader === "MANDANTE"
            ? true
            : footballMode && predictedLeader === "VISITANTE"
                ? false
                : Math.random() < 0.5;
        const selectedCard = isPlayer ? playerCard : bankerCard;
        const otherCard = isPlayer ? bankerCard : playerCard;

        otherCard.hidden = true;
        selectedCard.hidden = false;

        const label = selectedCard.querySelector(".certeira-result-copy strong");
        if (label) {
            label.textContent = footballMode
                ? (isPlayer ? "MANDANTE" : "VISITANTE")
                : (isPlayer ? "PLAYER" : "BANKER");
        }
        const kicker = selectedCard.querySelector(".certeira-result-kicker");
        if (kicker && footballMode) kicker.textContent = "ENTRADA ANALISADA";

        demoResult.hidden = false;
        demoResult.classList.remove("certeira-result-show");
        void demoResult.offsetWidth;
        demoResult.classList.add("certeira-result-show");

        rollDice(selectedCard);
    }

    /* ETAPA ATUAL */

    function activateStage(index) {
        // a IA anterior termina, mas continua acesa
        cards.forEach(card => {
            if (card.classList.contains("certeira-ai-active")) {
                markCardDone(card);
            }
        });

        const current = selectedStages[index];
        const card = cards.find(item => {
            const input = item.querySelector("input");
            return input?.value === current.ai;
        });

        let logo = null;

        if (card) {
            card.classList.remove("certeira-ai-done");
            card.classList.add("certeira-ai-active");

            const old = card.querySelector(".certeira-ai-stage");
            if (old) old.remove();

            const caption = document.createElement("small");
            caption.className = "certeira-ai-stage";
            caption.textContent = current.message;
            card.appendChild(caption);

            logo = card.querySelector("img")?.getAttribute("src") || null;
        }

        result.textContent = current.message;
        result.classList.remove("certeira-stage-change");
        void result.offsetWidth;
        result.classList.add("certeira-stage-change");
        const total = selectedStages.length;
        setButtonLabel(`${current.name} ${index + 1}/${total}`, logo);

        if (index === total - 1) {
            generateButton.textContent = "FINALIZANDO GO PLAY...";
        } else {
            generateButton.textContent =
                `${current.name.toUpperCase()} · ETAPA ${index + 1}/${total}`;
        }
    }

    /* PROGRESSO */

    function updateProgress() {
        const progress = document.querySelector(".certeira-progress-fill");
        if (!progress) return;

        const elapsed = Date.now() - analysisStartedAt;
        const percentage = Math.min(100, (elapsed / analysisDuration) * 100);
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

    /* FINALIZAR */

    function finishAnalysis() {
        clearTimeout(stageTimeout);
        clearInterval(progressInterval);

        running = false;
        resultVisible = true;
        widget.classList.remove("is-running");
        generateButton.disabled = true;
        generateButton.textContent = "ANÁLISE FINALIZADA!";
        setButtonLabel("RESULTADO PRONTO!");

        // a última IA também termina: as 4 ficam acesas durante o resultado
        cards.forEach(card => {
            if (card.classList.contains("certeira-ai-active")) {
                markCardDone(card);
            }
        });

        const progress = document.querySelector(".certeira-progress-fill");
        if (progress) progress.style.width = "100%";

        try {
            showDemoOutcome();
        } catch (error) {
            console.error("Certeira: erro ao mostrar o resultado", error);
        }

        beep();

        // Depois do tempo do resultado, tudo volta ao normal
        setTimeout(() => {
            resultVisible = false;
            document.querySelector(".certeira-progress")?.remove();
            resetCards();

            if (demoResult) demoResult.hidden = true;
            resetDemoOutcome();

            if (MODO_TESTE) {
                generateButton.disabled = false;
                generateButton.textContent = "✦ GERAR ANÁLISE";
                result.textContent = "Pronto para uma nova análise.";
                setButtonLabel("ANÁLISE CERTEIRA!");
            } else {
                startCooldown(analysisCooldownKey || activeCooldownKey);
            }
        }, RESULT_TIME);
    }

    /* SEQUÊNCIA DAS QUATRO IAs */

    function runStage(index) {
        if (index >= selectedStages.length) {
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
        if (running) return;

        if (isLocked()) {
            updateCooldown();
            return;
        }

        const choice = document.querySelector('input[name="certeiraIA"]:checked')?.value || "all";
        selectedStages = choice === "all" ? stages : stages.filter(stage => stage.ai === choice);
        if (!selectedStages.length) return;
        analysisDuration = selectedStages.length * STEP_DURATION;

        activeCooldownKey = getCooldownKey();
        analysisCooldownKey = activeCooldownKey;
        running = true;
        prepareAudio();
        widget.classList.add("is-running");

        // Trava já no início: análise + resultado + 30 min.
        // Se a página for atualizada agora, o botão continua bloqueado.
        if (!MODO_TESTE) {
            localStorage.setItem(
                analysisCooldownKey,
                String(Date.now() + analysisDuration + RESULT_TIME + COOLDOWN)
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
        const saved = Number(localStorage.getItem(getCooldownKey())) || 0;

        // Limite máximo possível, para ignorar valores adulterados
        const max = Date.now() + 4 * STEP_DURATION + RESULT_TIME + COOLDOWN;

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
    function startCooldown(key = activeCooldownKey || getCooldownKey()) {
        localStorage.setItem(key, String(Date.now() + COOLDOWN));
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
        localStorage.removeItem(getCooldownKey());

        generateButton.disabled = false;
        generateButton.textContent = "✦ GERAR ANÁLISE";
        setButtonLabel("ANÁLISE CERTEIRA!");
        result.textContent = "ANÁLISE CERTEIRA LIBERADA!";
        widget.open = false;
    }

    /* ABERTURA DO PAINEL */

    button.addEventListener("click", event => {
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

    /* FECHAR O PAINEL: botão X, clique fora ou tecla Esc */

    document.addEventListener("click", event => {
        if (event.target.closest(".certeira-close")) {
            widget.open = false;
        }
    });

    widget.addEventListener("click", event => {
        // clicou no fundo escurecido (fora do painel)
        if (event.target === widget) widget.open = false;
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && widget.open) widget.open = false;
    });

    window.addEventListener("goplay:game-mode-changed", () => {
        if (running) return;
        activeCooldownKey = getCooldownKey();
        if (isLocked()) runCooldownTimer();
        else unlock();
    });

    /* INICIALIZAÇÃO */

    // Em modo teste, apaga qualquer bloqueio salvo ao carregar a página.
    if (MODO_TESTE) {
        Object.values(COOLDOWN_KEYS).forEach(key => localStorage.removeItem(key));
        localStorage.removeItem(LEGACY_COOLDOWN_KEY);
    } else {
        migrateLegacyCooldown();
    }

    // O botão agora é fixo: apaga a posição antiga que ficou salva.
    try {
        localStorage.removeItem(OLD_POSITION_KEY);
    } catch {}

    // A opção inicial é analisar com todas; as opções individuais são selecionáveis.
    cards.forEach(card => {
        const input = card.querySelector("input");
        if (input) input.disabled = false;
        card.dataset.ai = input?.value || "";
    });

    resetCards();
    resetDemoOutcome();

    if (isLocked()) {
        runCooldownTimer();     // retoma o contador sem reiniciar os 30 minutos
    } else {
        setButtonLabel("ANÁLISE CERTEIRA!");
        generateButton.disabled = false;
    }
})();
