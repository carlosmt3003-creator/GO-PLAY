(() => {
    "use strict";

    const root = document.documentElement;
    const body = document.body;
    const modeButtons = Array.from(document.querySelectorAll(".game-selector__option[data-game-mode]"));
    const overPanel = document.getElementById("footballOverPanel");
    const overGrid = document.getElementById("footballOverGrid");
    const overLeader = document.querySelector("#footballOverLeader strong");
    const spreadValue = document.getElementById("footballSpread");
    const overStatus = document.getElementById("footballOverStatus");
    const overButton = document.getElementById("footballOverButton");
    const colorButton = document.getElementById("colorButton");
    const doublesPanel = document.querySelector(".doubles-panel");
    const footballBanner = document.getElementById("footballTestBanner");
    const iframe = document.getElementById("siteFrame");

    const overMarkets = [
        { label: "OVER 1.5", min: 50, max: 66 },
        { label: "OVER 3.5", min: 35, max: 45 },
        { label: "OVER 5.5", min: 30, max: 40 },
        { label: "OVER 7.5", min: 25, max: 35 },
        { label: "OVER 9.5", min: 20, max: 30 },
        { label: "OVER 10.5", min: 15, max: 25 }
    ];

    window.GOPlayFootball = window.GOPlayFootball || { leader: null, percent: null };

    function isBusy() {
        return Boolean(
            document.querySelector(".color-panel.is-scanning") ||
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

    function resetOverView() {
        if (overLeader) overLeader.textContent = "Aguardando análise";
        if (spreadValue) spreadValue.textContent = "—";
        if (overStatus) overStatus.textContent = "";
        if (overGrid) {
            overGrid.replaceChildren();
            const message = document.createElement("p");
            message.className = "football-over-empty";
            message.textContent = "Gere uma análise para ver as seis faixas Over.";
            overGrid.appendChild(message);
        }
        window.GOPlayFootball.leader = null;
        window.GOPlayFootball.percent = null;
    }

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

        if (gameTitle) gameTitle.textContent = football ? "Análise Claude AI - Football Blitz" : "Análise Claude AI - Mega Sic Bac";
        if (gameVersion) gameVersion.textContent = football ? "FOOTBALL BLITZ · MODO TESTE" : "MEGA SIC V2.0";
        if (colorTitle) colorTitle.textContent = football
            ? "Análise Claude AI — Mandante │ Empate │ Visitante"
            : "Análise Claude AI — Cores │ Mega Sic Bac";
        if (playerLabel) playerLabel.textContent = football ? "MANDANTE" : "JOGADOR";
        if (bankerLabel) bankerLabel.textContent = football ? "VISITANTE" : "BANCA";
        if (statusBadge) statusBadge.textContent = football ? "MODO TESTE" : "ONLINE";
        if (footballBanner) footballBanner.hidden = !football;
        if (overPanel) overPanel.hidden = !football;
        if (doublesPanel) doublesPanel.hidden = football;
        document.title = football ? "GO PLAY | Football Blitz — Modo Teste" : "GO PLAY | Análise Mega Sic Bac";

        if (updateHistory) updateUrl(mode);
        resetOverView();

        document.querySelectorAll(".color-card").forEach(card => {
            card.classList.remove("highest-percent", "updated");
            card.style.setProperty("--percent", "0%");
        });
        ["playerPercent", "tiePercent", "bankerPercent"].forEach(id => {
            const element = document.getElementById(id);
            if (element) element.innerHTML = "--<small>%</small>";
        });
        document.getElementById("colorSummary")?.classList.add("hidden");
    }

    function changeMode(nextMode) {
        if (!(["mega", "football"].includes(nextMode)) || root.dataset.gameMode === nextMode) return;
        if (isBusy()) {
            if (overStatus) overStatus.textContent = "Aguarde a análise atual terminar antes de trocar de jogo.";
            return;
        }

        const previousMode = root.dataset.gameMode === "football" ? "football" : "mega";
        const from = previousMode === "football" ? "FOOTBALL BLITZ · DEMO" : "MEGA SIC BAC";
        const to = nextMode === "football" ? "FOOTBALL BLITZ · DEMO" : "MEGA SIC BAC";
        const title = transition.querySelector(".fb-mode-transition__title");
        const fromNode = transition.querySelector("[data-transition-from]");
        const toNode = transition.querySelector("[data-transition-to]");
        const note = transition.querySelector("[data-transition-note]");

        if (title) title.textContent = nextMode === "football" ? "Abrindo Football Blitz" : "Voltando ao Mega Sic Bac";
        if (fromNode) fromNode.textContent = from;
        if (toNode) toNode.textContent = to;
        if (note) note.textContent = nextMode === "football"
            ? "Modo demonstrativo. A API oficial não está conectada; o iframe atual será mantido aberto."
            : "Voltando ao painel Mega Sic Bac. O iframe atual será mantido aberto.";

        transition.setAttribute("aria-hidden", "false");
        transition.classList.add("is-active");
        window.setTimeout(() => syncMode(nextMode, true), 300);
        window.setTimeout(() => {
            transition.classList.remove("is-active");
            transition.setAttribute("aria-hidden", "true");
        }, 1050);
    }

    function randomInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function makeMarketCard(market) {
        const value = randomInt(market.min, market.max);
        const card = document.createElement("article");
        card.className = "football-over-item";
        card.innerHTML = `
            <div class="football-over-item__top">
                <span class="football-over-item__name"></span>
                <strong class="football-over-item__value"></strong>
            </div>
            <div class="football-over-item__track" role="progressbar" aria-valuemin="0" aria-valuemax="100">
                <span class="football-over-item__fill"></span>
            </div>
            <small class="football-over-item__range"></small>`;
        card.querySelector(".football-over-item__name").textContent = market.label;
        card.querySelector(".football-over-item__value").textContent = `${value}%`;
        card.querySelector(".football-over-item__range").textContent = `faixa de teste: ${market.min}–${market.max}%`;
        const track = card.querySelector(".football-over-item__track");
        track.setAttribute("aria-valuenow", String(value));
        track.setAttribute("aria-label", `${market.label}, estimativa simulada de ${value}%`);
        card.querySelector(".football-over-item__fill").style.width = `${value}%`;
        return card;
    }

    function renderOverMarkets(detail) {
        if (root.dataset.gameMode !== "football" || !overGrid) return;
        const mandante = Number(detail.player) || 0;
        const visitante = Number(detail.banker) || 0;
        const leader = mandante >= visitante ? "MANDANTE" : "VISITANTE";
        const leaderPercent = Math.max(mandante, visitante);
        window.GOPlayFootball.leader = leader;
        window.GOPlayFootball.percent = leaderPercent;

        if (overLeader) overLeader.textContent = `${leader} · ${leaderPercent}%`;
        const spread = randomInt(1, 5);
        if (spreadValue) spreadValue.textContent = `${leader} +${spread} ${spread === 1 ? "ponto" : "pontos"}`;
        overGrid.replaceChildren(...overMarkets.map(makeMarketCard));
        if (overStatus) overStatus.textContent = "Faixas aleatórias de demonstração — aguarde integração com dados oficiais.";
    }

    modeButtons.forEach(button => {
        button.addEventListener("click", () => changeMode(button.dataset.gameMode));
    });

    overButton?.addEventListener("click", () => {
        if (!colorButton || colorButton.disabled) {
            if (overStatus) overStatus.textContent = "A análise ainda está indisponível; verifique a navegação ou o limite atual.";
            return;
        }
        colorButton.click();
    });

    window.addEventListener("goplay:analysis-complete", event => {
        if (event.detail?.mode === "football") renderOverMarkets(event.detail);
    });
    window.addEventListener("goplay:analysis-reset", () => {
        if (root.dataset.gameMode === "football") resetOverView();
    });

    syncMode(root.dataset.gameMode === "football" ? "football" : "mega");
})();
