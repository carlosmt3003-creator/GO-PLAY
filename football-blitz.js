(() => {
    "use strict";

    const root = document.documentElement;
    const body = document.body;
    const modeButtons = Array.from(document.querySelectorAll(".game-selector__option[data-game-mode]"));
    const doublesPanel = document.querySelector(".doubles-panel");
    const iframe = document.getElementById("siteFrame");
    const analysisWarning = document.querySelector(".color-panel .warning p");
    const megaWarning = analysisWarning?.textContent.trim() || "";
    const footballWarning = "Essa é uma ferramenta de análise baseada em resultados históricos do jogo, e não deve ser considerada como sinal. A decisão de seguir a análise ou não é exclusivamente sua!";

    window.GOPlayFootball = window.GOPlayFootball || { leader: null, percent: null };
    let analysisSwitchLocked = false;
    let switchReleaseTimer = null;

    function refreshModeButtons() {
        const blocked = analysisSwitchLocked || switchReleaseTimer !== null;
        modeButtons.forEach(button => {
            const maintenance = button.dataset.gameMode === "football";
            button.disabled = blocked || maintenance;
            if (blocked || maintenance) {
                button.setAttribute("aria-disabled", "true");
                button.title = maintenance
                    ? "Football Blitz está temporariamente em manutenção."
                    : "Aguarde os percentuais voltarem ao normal e mais 5 segundos.";
            } else {
                button.removeAttribute("aria-disabled");
                button.removeAttribute("title");
            }
        });
    }

    function lockModeSwitch() {
        analysisSwitchLocked = true;
        if (switchReleaseTimer !== null) {
            window.clearTimeout(switchReleaseTimer);
            switchReleaseTimer = null;
        }
        refreshModeButtons();
    }

    function releaseModeSwitchAfterReset() {
        analysisSwitchLocked = false;
        if (switchReleaseTimer !== null) window.clearTimeout(switchReleaseTimer);
        switchReleaseTimer = window.setTimeout(() => {
            switchReleaseTimer = null;
            refreshModeButtons();
        }, 5000);
        refreshModeButtons();
    }

    function isBusy() {
        return Boolean(
            analysisSwitchLocked ||
            switchReleaseTimer !== null ||
            document.querySelector(".color-panel.is-scanning") ||
            document.querySelector(".doubles-panel.is-scanning") ||
            document.querySelector(".certeira-widget.is-running")
        );
    }

    function createTransition() {
        const overlay = document.createElement("div");
        overlay.className = "fb-mode-transition";
        overlay.setAttribute("aria-hidden", "true");
        overlay.innerHTML = `
            <section class="fb-mode-transition__card" role="status" aria-live="polite">
                <p class="fb-mode-transition__eyebrow">TROCANDO DE MÓDULO</p>
                <h2 class="fb-mode-transition__title">Preparando a nova experiência</h2>
                <div class="fb-mode-transition__route" aria-hidden="true">
                    <span class="fb-mode-transition__node" data-transition-from></span>
                    <span class="fb-mode-transition__arrow">→</span>
                    <span class="fb-mode-transition__node" data-transition-to></span>
                </div>
                <div class="fb-mode-transition__bar" aria-hidden="true"><span></span></div>
                <p class="fb-mode-transition__note" data-transition-note></p>
            </section>`;
        body.appendChild(overlay);
        return overlay;
    }

    const transition = createTransition();

    function updateUrl(mode) {
        const url = new URL(window.location.href);
        if (mode === "football") url.searchParams.set("game", "football");
        else url.searchParams.delete("game");
        window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }

    function syncMode(mode, updateHistory = false) {
        root.dataset.gameMode = mode;
        body.dataset.gameMode = mode;

        modeButtons.forEach(button => {
            const active = button.dataset.gameMode === mode;
            button.classList.toggle("game-selector__option--active", active);
            if (active) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });

        const football = mode === "football";
        const gameTitle = document.getElementById("gamePanelTitle");
        const gameVersion = document.getElementById("gamePanelVersion");
        const colorTitle = document.getElementById("colorPanelTitleText");
        const playerLabel = document.getElementById("playerLabel");
        const bankerLabel = document.getElementById("bankerLabel");
        const statusBadge = document.querySelector(".certeira-status");

        if (gameTitle) gameTitle.textContent = football ? "Claude IA - FOOTBALL BLITZ" : "A IA chegou aos jogos";
        if (gameVersion) gameVersion.textContent = football ? "FOOTBALL BLITZ" : "INTELIGÊNCIA ARTIFICIAL NOS JOGOS";
        if (colorTitle) colorTitle.textContent = football
            ? "Fable 5.2 - FOOTBALL BLITZ"
            : "Análise Fable 5.2 — Cores │ Mega Sic Bac";
        if (playerLabel) playerLabel.textContent = football ? "MANDANTE" : "JOGADOR";
        if (bankerLabel) bankerLabel.textContent = football ? "VISITANTE" : "BANCA";
        if (statusBadge) statusBadge.textContent = football ? "LOCAL" : "ONLINE";
        if (analysisWarning) analysisWarning.textContent = football ? footballWarning : megaWarning;
        if (doublesPanel) doublesPanel.hidden = football;
        document.title = football ? "GO PLAY | Claude IA - FOOTBALL BLITZ" : "GO PLAY | A IA chegou aos jogos";

        if (updateHistory) updateUrl(mode);
        window.GOPlayFootball.leader = null;
        window.GOPlayFootball.percent = null;

        document.querySelectorAll(".color-card").forEach(card => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });
        document.querySelectorAll(".color-panel .ca-card-fill").forEach(fill => {
            fill.style.setProperty("--percent", "0%");
        });
        ["playerPercent", "tiePercent", "bankerPercent"].forEach(id => {
            const element = document.getElementById(id);
            if (element) element.innerHTML = "--<small>%</small>";
        });
        document.getElementById("colorSummary")?.classList.add("hidden");
        window.dispatchEvent(new CustomEvent("goplay:game-mode-changed", { detail: { mode } }));
        refreshModeButtons();
    }

    function changeMode(nextMode) {
        if (!( ["mega", "football"].includes(nextMode)) || root.dataset.gameMode === nextMode) return;
        if (nextMode === "football" && root.dataset.gameMode !== "football") return;
        if (isBusy()) return;

        const previousMode = root.dataset.gameMode === "football" ? "football" : "mega";
        const from = previousMode === "football" ? "FOOTBALL BLITZ" : "MEGA SIC BAC";
        const to = nextMode === "football" ? "FOOTBALL BLITZ" : "MEGA SIC BAC";
        const title = transition.querySelector(".fb-mode-transition__title");
        const fromNode = transition.querySelector("[data-transition-from]");
        const toNode = transition.querySelector("[data-transition-to]");
        const note = transition.querySelector("[data-transition-note]");

        if (title) title.textContent = nextMode === "football" ? "Abrindo Football Blitz" : "Voltando ao Mega Sic Bac";
        if (fromNode) fromNode.textContent = from;
        if (toNode) toNode.textContent = to;
        if (note) note.textContent = "O navegador integrado será mantido no mesmo ponto.";

        transition.setAttribute("aria-hidden", "false");
        transition.classList.add("is-active");
        window.setTimeout(() => syncMode(nextMode, true), 300);
        window.setTimeout(() => {
            transition.classList.remove("is-active");
            transition.setAttribute("aria-hidden", "true");
        }, 1050);
    }

    modeButtons.filter(button => button instanceof HTMLButtonElement).forEach(button => {
        button.addEventListener("click", () => changeMode(button.dataset.gameMode));
    });

    window.addEventListener("goplay:analysis-start", lockModeSwitch);

    window.addEventListener("goplay:analysis-complete", event => {
        lockModeSwitch();
        if (event.detail?.mode !== "football") return;
        const mandante = Number(event.detail.player) || 0;
        const visitante = Number(event.detail.banker) || 0;
        window.GOPlayFootball.leader = mandante >= visitante ? "MANDANTE" : "VISITANTE";
        window.GOPlayFootball.percent = Math.max(mandante, visitante);
    });

    window.addEventListener("goplay:analysis-reset", () => {
        releaseModeSwitchAfterReset();
        if (root.dataset.gameMode !== "football") return;
        window.GOPlayFootball.leader = null;
        window.GOPlayFootball.percent = null;
    });

    syncMode(root.dataset.gameMode === "football" ? "football" : "mega");
})();
