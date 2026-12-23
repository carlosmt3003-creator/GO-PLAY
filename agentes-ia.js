"use strict";

(() => {
    const AGENTES = [
        { id: "orion", nome: "Orion" },
        { id: "nova", nome: "Nova" },
        { id: "apollo", nome: "Apollo" },
        { id: "ultran", nome: "Ultran" }
    ];
    const ICONES_AGENTES = {
        orion: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V7"/><path d="m16 1 1 2.4 2.5.4-1.9 1.7.5 2.5-2.1-1.3L13.9 8l.5-2.5-1.9-1.7 2.5-.4Z" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`,
        nova: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V5"/><circle cx="16" cy="3.5" r="1.8" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`,
        apollo: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 9 8 4M21 9l3-5"/><g fill="currentColor"><circle cx="8" cy="4" r="1.5"/><circle cx="24" cy="4" r="1.5"/></g><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`,
        ultran: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 10-3-5 7 3M23 10l3-5-7 3"/><path d="M16 8V4"/><circle cx="16" cy="3" r="1.5" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".24"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#19090c" stroke="none"/><g fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path d="M12.5 22.5q3.5 2 7 0"/></svg>`
    };

    const ATRASO_INICIAL_MIN = 15_000;
    const ATRASO_INICIAL_MAX = 20_000;
    const INTERVALO_AGENTE_MIN = 8_000;
    const INTERVALO_AGENTE_MAX = 20_000;
    const DURACAO_AVISO = 15_000;
    const CHAVE_AVISOS = "goplay_agentes_avisos_topo";

    const estados = new Map(AGENTES.map(agente => [agente.id, {
        ativo: false,
        exibindo: false
    }]));

    let lista;
    let controleAvisos;
    let aviso;
    let entradaAtual = null;
    let timerProximaEntrada = null;
    let timerEntradaAtual = null;
    let timerAviso = null;
    let avisosAtivos = true;
    let indiceUltimoAgente = -1;
    let primeiraEntradaExibida = false;

    function aleatorioEntre(minimo, maximo) {
        return minimo + Math.floor(Math.random() * (maximo - minimo + 1));
    }

    function lerPreferenciaAvisos() {
        try { return localStorage.getItem(CHAVE_AVISOS) !== "false"; }
        catch (_) { return true; }
    }

    function salvarPreferenciaAvisos(valor) {
        try { localStorage.setItem(CHAVE_AVISOS, String(valor)); }
        catch (_) { /* A opção continua funcionando nesta sessão. */ }
    }

    function montarCartoes() {
        lista.innerHTML = AGENTES.map(agente => `
            <article class="agents-card" data-agent-card="${agente.id}">
                <header class="agents-card__head">
                    <span class="agents-card__avatar" aria-hidden="true">${ICONES_AGENTES[agente.id]}</span>
                    <div class="agents-card__identity">
                        <h3>${agente.nome}</h3>
                        <p data-agent-status="${agente.id}">Inativo</p>
                    </div>
                    <button class="agents-card__toggle" type="button" data-agent-toggle="${agente.id}" aria-pressed="false">Iniciar</button>
                </header>
                <div class="agents-card__result" data-agent-result="${agente.id}" data-state="empty" aria-live="polite" aria-label="Área de demonstração de ${agente.nome}"></div>
            </article>
        `).join("");

        lista.querySelectorAll("[data-agent-toggle]").forEach(botao => {
            botao.addEventListener("click", () => alternarAgente(botao.dataset.agentToggle));
        });
    }

    function montarAviso() {
        aviso = document.createElement("aside");
        aviso.className = "agents-signal";
        aviso.id = "goplay-agent-signal";
        aviso.hidden = true;
        aviso.setAttribute("role", "status");
        aviso.setAttribute("aria-live", "polite");
        aviso.innerHTML = `
            <div class="agents-signal__body">
                <span class="agents-signal__avatar" data-signal-avatar aria-hidden="true"></span>
                <div class="agents-signal__copy">
                    <strong data-signal-title></strong>
                    <span data-signal-detail></span>
                </div>
            </div>
            <span class="agents-signal__progress" aria-hidden="true"></span>
        `;
        document.body.append(aviso);
    }

    function inicializar() {
        const painel = document.getElementById("goplay-agents-panel");
        lista = document.getElementById("agentsList");
        controleAvisos = document.getElementById("agentsNotifyToggle");
        if (!painel || !lista || !controleAvisos) return;

        montarCartoes();
        avisosAtivos = lerPreferenciaAvisos();
        controleAvisos.checked = avisosAtivos;
        controleAvisos.addEventListener("change", () => {
            avisosAtivos = controleAvisos.checked;
            salvarPreferenciaAvisos(avisosAtivos);
            if (!avisosAtivos) ocultarAviso();
        });
        montarAviso();
    }

    function obterCartao(id) {
        return lista?.querySelector(`[data-agent-card="${id}"]`) ?? null;
    }

    function atualizarCartao(id) {
        const estado = estados.get(id);
        const cartao = obterCartao(id);
        if (!estado || !cartao) return;

        const botao = cartao.querySelector("[data-agent-toggle]");
        const status = cartao.querySelector("[data-agent-status]");
        cartao.classList.toggle("is-active", estado.ativo);
        botao.textContent = estado.ativo ? "Parar" : "Iniciar";
        botao.setAttribute("aria-pressed", String(estado.ativo));
        status.textContent = !estado.ativo
            ? "Inativo"
            : estado.exibindo
            ? "Exemplo exibido"
            : "Demonstração ativa";
    }

    function definirArea(id, modo, porcentagem = null) {
        const cartao = obterCartao(id);
        const area = cartao?.querySelector("[data-agent-result]");
        if (!area) return;

        area.dataset.state = modo;
        if (modo === "empty") {
            area.innerHTML = "";
        } else if (modo === "active") {
            area.innerHTML = '<div class="agents-card__waiting"><span class="agents-card__pulse" aria-hidden="true"></span><span>MODO DEMONSTRATIVO ATIVO</span></div>';
        } else {
            area.innerHTML = `
                <div class="agents-card__signal-copy">
                    <span>SINAL DEMONSTRATIVO</span>
                    <strong>PLAYER</strong>
                    <b>${porcentagem}%</b>
                    <small>percentual ilustrativo</small>
                </div>
            `;
        }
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
        definirArea(id, "active");
        atualizarCartao(id);
        programarProximaEntrada();
    }

    function pararAgente(id) {
        const estado = estados.get(id);
        if (!estado) return;
        estado.ativo = false;
        if (entradaAtual?.agenteId !== id) {
            estado.exibindo = false;
            definirArea(id, "empty");
        }
        atualizarCartao(id);

        if (!algumAgenteAtivo() && !entradaAtual) {
            if (timerProximaEntrada !== null) window.clearTimeout(timerProximaEntrada);
            timerProximaEntrada = null;
            reiniciarSequenciaSeInativa();
        }
    }

    function algumAgenteAtivo() {
        return AGENTES.some(agente => estados.get(agente.id)?.ativo);
    }

    function escolherProximoAgente() {
        const inicio = indiceUltimoAgente < 0
            ? 0
            : (indiceUltimoAgente + 1) % AGENTES.length;

        for (let deslocamento = 0; deslocamento < AGENTES.length; deslocamento += 1) {
            const indice = (inicio + deslocamento) % AGENTES.length;
            const agente = AGENTES[indice];
            if (estados.get(agente.id)?.ativo) return { agente, indice };
        }
        return null;
    }

    function reiniciarSequenciaSeInativa() {
        if (algumAgenteAtivo() || entradaAtual) return;
        indiceUltimoAgente = -1;
        primeiraEntradaExibida = false;
    }

    function programarProximaEntrada() {
        if (entradaAtual || timerProximaEntrada !== null || !algumAgenteAtivo()) return;

        const espera = primeiraEntradaExibida
            ? aleatorioEntre(INTERVALO_AGENTE_MIN, INTERVALO_AGENTE_MAX)
            : aleatorioEntre(ATRASO_INICIAL_MIN, ATRASO_INICIAL_MAX);

        timerProximaEntrada = window.setTimeout(() => {
            timerProximaEntrada = null;
            const proximo = escolherProximoAgente();
            if (!proximo) {
                reiniciarSequenciaSeInativa();
                return;
            }
            mostrarEntrada(proximo.agente.id, proximo.indice);
        }, espera);
    }

    function exibirAviso(agente, porcentagem) {
        if (!avisosAtivos || !aviso) return;
        ocultarAviso();
        aviso.dataset.agentColor = agente.id;
        aviso.querySelector("[data-signal-avatar]").innerHTML = ICONES_AGENTES[agente.id];
        aviso.querySelector("[data-signal-title]").textContent = `${agente.nome} · SINAL DEMONSTRATIVO`;
        aviso.querySelector("[data-signal-detail]").textContent = `PLAYER · ${porcentagem}% (percentual ilustrativo)`;
        const progresso = aviso.querySelector(".agents-signal__progress");
        progresso.style.animation = "none";
        aviso.hidden = false;
        aviso.classList.remove("is-visible");
        void aviso.offsetWidth;
        progresso.style.animation = "";
        aviso.classList.add("is-visible");
        timerAviso = window.setTimeout(ocultarAviso, DURACAO_AVISO);
    }

    function ocultarAviso() {
        if (timerAviso !== null) {
            window.clearTimeout(timerAviso);
            timerAviso = null;
        }
        if (!aviso) return;
        aviso.classList.remove("is-visible");
        aviso.hidden = true;
    }

    function mostrarEntrada(id, indice) {
        const agente = AGENTES.find(item => item.id === id);
        const estado = estados.get(id);
        if (!agente || !estado) return;

        const porcentagem = 88 + Math.floor(Math.random() * 10);
        entradaAtual = { agenteId: id };
        indiceUltimoAgente = indice;
        primeiraEntradaExibida = true;
        estado.exibindo = true;
        definirArea(id, "signal", porcentagem);
        atualizarCartao(id);
        exibirAviso(agente, porcentagem);

        timerEntradaAtual = window.setTimeout(() => {
            estado.exibindo = false;
            definirArea(id, estado.ativo ? "active" : "empty");
            atualizarCartao(id);
            entradaAtual = null;
            timerEntradaAtual = null;
            if (algumAgenteAtivo()) programarProximaEntrada();
            else reiniciarSequenciaSeInativa();
        }, DURACAO_AVISO);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", inicializar, { once: true });
    } else {
        inicializar();
    }
})();
