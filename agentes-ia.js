"use strict";

(() => {
    const AGENTES = [
        { id: "nova", nome: "Nova" },
        { id: "apolo", nome: "Apolo" },
        { id: "orion", nome: "Orion" }
    ];
    const ICONES_AGENTES = {
        nova: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V5"/><circle cx="16" cy="3.5" r="1.8" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`,
        apolo: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 9 8 4M21 9l3-5"/><g fill="currentColor"><circle cx="8" cy="4" r="1.5"/><circle cx="24" cy="4" r="1.5"/></g><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`,
        orion: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V7"/><path d="m16 1 1 2.4 2.5.4-1.9 1.7.5 2.5-2.1-1.3L13.9 8l.5-2.5-1.9-1.7 2.5-.4Z" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`
    };
    const INTERVALO_MINIMO = 60_000;
    const INTERVALO_MAXIMO = 5 * 60_000;
    const INTERVALO_ENTRADAS_MINIMO = 5_000;
    const INTERVALO_ENTRADAS_MAXIMO = 20_000;
    const ATRASO_PRIMEIRA_ENTRADA_MINIMO = 15_000;
    const ATRASO_PRIMEIRA_ENTRADA_MAXIMO = 20_000;
    const DURACAO_NOTIFICACAO = 15_000;
    const estados = new Map(AGENTES.map(agente => [agente.id, {
        ativo: false,
        naFila: false,
        exibindo: false,
        timer: null
    }]));

    let fila = [];
    let entradaAtual = null;
    let timerEntrada = null;
    let timerNotificacao = null;
    let launcher;
    let painel;
    let aviso;

    function criarInterface() {
        if (document.getElementById("goplay-agents-launcher")) return;
        if (!document.querySelector(".qia-launcher")) return;

        launcher = document.createElement("button");
        launcher.className = "agents-launcher";
        launcher.id = "goplay-agents-launcher";
        launcher.type = "button";
        launcher.setAttribute("aria-controls", "goplay-agents-panel");
        launcher.setAttribute("aria-expanded", "false");
        launcher.innerHTML = '<span class="agents-launcher__icon" aria-hidden="true">✦</span><span>AGENTES DE IA</span>';

        painel = document.createElement("section");
        painel.className = "agents-panel";
        painel.id = "goplay-agents-panel";
        painel.setAttribute("aria-label", "Agentes de IA");
        painel.setAttribute("aria-hidden", "true");
        painel.innerHTML = `
            <header class="agents-panel__head">
                <div><span class="agents-panel__eyebrow">GO PLAY</span><h2>AGENTES DE IA</h2></div>
                <button class="agents-panel__close" type="button" aria-label="Fechar agentes de IA">×</button>
            </header>
            <p class="agents-panel__intro">Inicie um, dois ou os três agentes.</p>
            <div class="agents-panel__bulk">
                <button class="agents-action agents-action--start" type="button" data-agents-action="start">Iniciar todas</button>
                <button class="agents-action agents-action--stop" type="button" data-agents-action="stop">Parar todas</button>
            </div>
            <div class="agents-list">
                ${AGENTES.map(agente => `
                    <article class="agents-card" data-agent-card="${agente.id}">
                        <span class="agents-card__avatar" aria-hidden="true">${ICONES_AGENTES[agente.id]}</span>
                        <div class="agents-card__identity"><h3>${agente.nome}</h3><p data-agent-status="${agente.id}">Desativado</p></div>
                        <button class="agents-card__toggle" type="button" data-agent-toggle="${agente.id}" aria-pressed="false">Iniciar</button>
                    </article>
                `).join("")}
            </div>
        `;

        aviso = document.createElement("aside");
        aviso.className = "agents-signal";
        aviso.id = "goplay-agent-signal";
        aviso.hidden = true;
        aviso.setAttribute("role", "alert");
        aviso.setAttribute("aria-live", "assertive");
        aviso.innerHTML = `
            <div class="agents-signal__body">
                <span class="agents-signal__avatar" data-signal-avatar aria-hidden="true"></span>
                <p class="agents-signal__message">
                    <strong class="agents-signal__agent" data-signal-agent></strong>
                    <span> encontrou uma entrada para </span>
                    <strong class="agents-signal__market" data-signal-market></strong>
                    <span> no </span>
                    <strong class="agents-signal__color" data-signal-color></strong>
                    <span> com </span>
                    <strong class="agents-signal__percentage" data-signal-percentage></strong>
                    <span> de assertividade · </span>
                    <strong class="agents-signal__market" data-signal-gale></strong>
                </p>
            </div>
            <span class="agents-signal__progress" aria-hidden="true"></span>
        `;

        document.body.append(launcher, painel, aviso);
        launcher.addEventListener("click", alternarPainel);
        painel.querySelector(".agents-panel__close").addEventListener("click", fecharPainel);
        painel.querySelector("[data-agents-action='start']").addEventListener("click", iniciarTodas);
        painel.querySelector("[data-agents-action='stop']").addEventListener("click", pararTodas);
        painel.querySelectorAll("[data-agent-toggle]").forEach(button => {
            button.addEventListener("click", () => alternarAgente(button.dataset.agentToggle));
        });
        document.addEventListener("click", fecharAoClicarFora);
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && painel.classList.contains("is-open")) fecharPainel();
        });
    }

    function alternarPainel() {
        const abrir = !painel.classList.contains("is-open");
        painel.classList.toggle("is-open", abrir);
        painel.setAttribute("aria-hidden", String(!abrir));
        launcher.setAttribute("aria-expanded", String(abrir));
        if (abrir) painel.querySelector(".agents-panel__close").focus();
    }

    function fecharPainel() {
        // O X fecha somente o painel; os timers e agentes continuam ativos.
        painel.classList.remove("is-open");
        painel.setAttribute("aria-hidden", "true");
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    }

    function fecharAoClicarFora(event) {
        if (!painel?.classList.contains("is-open")) return;
        if (painel.contains(event.target) || launcher.contains(event.target)) return;
        fecharPainel();
    }

    function alternarAgente(id) {
        const estado = estados.get(id);
        if (!estado) return;
        if (estado.ativo) pararAgente(id);
        else iniciarAgente(id);
    }

    function iniciarAgente(id) {
        const estado = estados.get(id);
        if (!estado || estado.ativo) return;
        estado.ativo = true;
        atualizarAgente(id);
        programarEntrada(id, true);
    }

    function pararAgente(id) {
        const estado = estados.get(id);
        if (!estado) return;
        estado.ativo = false;
        clearTimeout(estado.timer);
        estado.timer = null;
        fila = fila.filter(item => item.agenteId !== id);
        estado.naFila = false;
        atualizarAgente(id);
    }

    function iniciarTodas() {
        AGENTES.forEach(agente => iniciarAgente(agente.id));
    }

    function pararTodas() {
        AGENTES.forEach(agente => pararAgente(agente.id));
    }

    function atualizarAgente(id) {
        const estado = estados.get(id);
        const card = painel?.querySelector(`[data-agent-card="${id}"]`);
        if (!estado || !card) return;
        const button = card.querySelector("[data-agent-toggle]");
        const status = card.querySelector("[data-agent-status]");
        card.classList.toggle("is-active", estado.ativo);
        button.textContent = estado.ativo ? "Parar" : "Iniciar";
        button.setAttribute("aria-pressed", String(estado.ativo));
        status.textContent = !estado.ativo
            ? "Desativado"
            : estado.naFila
            ? "Entrada na fila"
            : estado.exibindo
            ? "Entrada enviada"
            : "Aguardando entrada";
    }

    function programarEntrada(id, primeira = false) {
        const estado = estados.get(id);
        if (!estado?.ativo) return;
        const intervalo = primeira
            ? ATRASO_PRIMEIRA_ENTRADA_MINIMO + Math.floor(Math.random() * (ATRASO_PRIMEIRA_ENTRADA_MAXIMO - ATRASO_PRIMEIRA_ENTRADA_MINIMO + 1))
            : INTERVALO_MINIMO + Math.floor(Math.random() * (INTERVALO_MAXIMO - INTERVALO_MINIMO + 1));
        estado.timer = window.setTimeout(() => {
            estado.timer = null;
            if (!estado.ativo) return;
            estado.naFila = true;
            fila.push({
                agenteId: id,
                lado: Math.random() < 0.5 ? "PLAYER" : "BANCA",
                porcentagem: 88 + Math.floor(Math.random() * 10),
                gale: Math.random() < 0.5 ? "SEM GALE" : "ATÉ G1"
            });
            atualizarAgente(id);
            exibirProximaEntrada();
        }, intervalo);
    }

    function exibirProximaEntrada() {
        if (entradaAtual) return;
        while (fila.length) {
            const proxima = fila.shift();
            const estado = estados.get(proxima.agenteId);
            if (!estado?.ativo) continue;
            mostrarEntrada(proxima);
            return;
        }
    }

    function mostrarEntrada(entrada) {
        entradaAtual = entrada;
        const estado = estados.get(entrada.agenteId);
        const agente = AGENTES.find(item => item.id === entrada.agenteId);
        const eBanca = entrada.lado === "BANCA";
        estado.naFila = false;
        estado.exibindo = true;
        atualizarAgente(entrada.agenteId);

        aviso.dataset.agentColor = entrada.agenteId;
        aviso.querySelector("[data-signal-avatar]").innerHTML = ICONES_AGENTES[entrada.agenteId];
        aviso.querySelector("[data-signal-agent]").textContent = agente.nome;
        const cor = aviso.querySelector("[data-signal-color]");
        cor.textContent = eBanca ? "vermelho" : "azul";
        cor.classList.toggle("is-banca", eBanca);
        cor.classList.toggle("is-player", !eBanca);
        aviso.querySelector("[data-signal-market]").textContent = eBanca ? "BANKER (BANCA)" : "PLAYER";
        aviso.querySelector("[data-signal-percentage]").textContent = `${entrada.porcentagem}%`;
        aviso.querySelector("[data-signal-gale]").textContent = entrada.gale;

        const progress = aviso.querySelector(".agents-signal__progress");
        progress.style.animation = "none";
        aviso.hidden = false;
        aviso.classList.remove("is-visible");
        void aviso.offsetWidth;
        progress.style.animation = "";
        aviso.classList.add("is-visible");

        timerNotificacao = window.setTimeout(() => {
            aviso.classList.remove("is-visible");
            aviso.hidden = true;
            timerNotificacao = null;
        }, DURACAO_NOTIFICACAO);

        // Depois do aviso de 15s, aguarda mais 5–20s aleatórios antes da próxima entrada.
        const intervaloProximaEntrada = INTERVALO_ENTRADAS_MINIMO
            + Math.floor(Math.random() * (INTERVALO_ENTRADAS_MAXIMO - INTERVALO_ENTRADAS_MINIMO + 1));
        const esperaFila = DURACAO_NOTIFICACAO + intervaloProximaEntrada;
        timerEntrada = window.setTimeout(() => {
            const agenteConcluido = entradaAtual?.agenteId;
            entradaAtual = null;
            timerEntrada = null;
            if (timerNotificacao) {
                clearTimeout(timerNotificacao);
                timerNotificacao = null;
            }
            aviso.classList.remove("is-visible");
            aviso.hidden = true;
            const estadoConcluido = estados.get(agenteConcluido);
            if (estadoConcluido) {
                estadoConcluido.exibindo = false;
                atualizarAgente(agenteConcluido);
                if (estadoConcluido.ativo) programarEntrada(agenteConcluido);
            }
            exibirProximaEntrada();
        }, esperaFila);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", criarInterface, { once: true });
    } else {
        criarInterface();
    }
})();
