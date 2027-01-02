"use strict";

(() => {
    const AGENTES = [
        { id: "orion", nome: "Orion" },
        { id: "nova", nome: "Nova" },
        { id: "apollo", nome: "Apollo" },
        { id: "ultran", nome: "Ultran" }
    ];
    const ICONES_AGENTES = {
        orion: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V7"/><path d="m16 1 1 2.4 2.5.4-1.9 1.7.5 2.5-2.1-1.3L13.9 8l.5-2.5-1.9-1.7 2.5-.4Z" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g class="bot-eyes" fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path class="bot-eyes-closed" d="M10.7 16q1.8 1.6 3.6 0M17.7 16q1.8 1.6 3.6 0"/><path class="bot-mouth" d="M12.5 22.5q3.5 2 7 0"/><circle class="bot-mouth-sleep" cx="16" cy="23" r="1.2"/></svg>`,
        nova: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 9V5"/><circle cx="16" cy="3.5" r="1.8" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g class="bot-eyes" fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path class="bot-eyes-closed" d="M10.7 16q1.8 1.6 3.6 0M17.7 16q1.8 1.6 3.6 0"/><path class="bot-mouth" d="M12.5 22.5q3.5 2 7 0"/><circle class="bot-mouth-sleep" cx="16" cy="23" r="1.2"/></svg>`,
        apollo: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 9 8 4M21 9l3-5"/><g fill="currentColor"><circle cx="8" cy="4" r="1.5"/><circle cx="24" cy="4" r="1.5"/></g><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".22"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#06101f" stroke="none"/><g class="bot-eyes" fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path class="bot-eyes-closed" d="M10.7 16q1.8 1.6 3.6 0M17.7 16q1.8 1.6 3.6 0"/><path class="bot-mouth" d="M12.5 22.5q3.5 2 7 0"/><circle class="bot-mouth-sleep" cx="16" cy="23" r="1.2"/></svg>`,
        ultran: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 10-3-5 7 3M23 10l3-5-7 3"/><path d="M16 8V4"/><circle cx="16" cy="3" r="1.5" fill="currentColor"/><path d="M5 14H3v6h2M27 14h2v6h-2M11 26v3M21 26v3"/><rect x="5.5" y="9" width="21" height="17" rx="7" fill="currentColor" fill-opacity=".24"/><rect x="8.5" y="12.5" width="15" height="7" rx="3.5" fill="#19090c" stroke="none"/><g class="bot-eyes" fill="currentColor" stroke="none"><circle cx="12.5" cy="16" r="1.8"/><circle cx="19.5" cy="16" r="1.8"/></g><path class="bot-eyes-closed" d="M10.7 16q1.8 1.6 3.6 0M17.7 16q1.8 1.6 3.6 0"/><path class="bot-mouth" d="M12.5 22.5q3.5 2 7 0"/><circle class="bot-mouth-sleep" cx="16" cy="23" r="1.2"/></svg>`
    };

    const DURACAO_CARREGAMENTO_AGENTE_MS = 150_000;
    const ATRASO_INICIAL_MIN = DURACAO_CARREGAMENTO_AGENTE_MS;
    const ATRASO_INICIAL_MAX = DURACAO_CARREGAMENTO_AGENTE_MS;
    const INTERVALO_AGENTE_MIN = DURACAO_CARREGAMENTO_AGENTE_MS;
    const INTERVALO_AGENTE_MAX = DURACAO_CARREGAMENTO_AGENTE_MS;
    const INTERVALO_MENSAGEM_MIN = 3_400;
    const INTERVALO_MENSAGEM_MAX = 4_800;
    const DURACAO_LOADING_INICIAL_MS = 1_000;
    const MENSAGENS_ANALISE = [
        "Estudando o gráfico e suas movimentações",
        "Analisando o histórico de resultados",
        "Verificando padrões e tendências recentes",
        "Comparando estatísticas do jogo",
        "Avaliando os indicadores do gráfico"
    ];
    const DURACOES_ENTRADA_MS = Object.freeze({ "SEM GALE": 23_000, G1: 30_000, G2: 30_000 });
    const PROGRESSOES = Object.freeze(["SEM GALE", "G1", "G2"]);
    const CHAVE_AVISOS = "goplay_agentes_avisos_topo";
    const AUDIO_AVISO_URL = "assets/audio/notificacao-entrada-agentes.mp3?v=202612240754";

    const estados = new Map(AGENTES.map(agente => [agente.id, {
        ativo: false,
        exibindo: false,
        mensagemAtual: null,
        timerMensagem: null
    }]));

    let bloqueioAtivacaoGlobal = null;
    const paradasEmAndamento = new Set();
    let entradaChargePendingAgentId = null;

    let lista;
    let controleAvisos;
    let aviso;
    let entradaAtual = null;
    let timerProximaEntrada = null;
    let timerEntradaAtual = null;
    let timerAviso = null;
    let avisosAtivos = true;
    let filaAgentes = [];
    const agentesExibidosNoCiclo = new Set();
    let ultimoAgenteId = null;
    let primeiraEntradaExibida = false;
    let contextoAudioAvisos = null;
    let bufferAudioAviso = null;
    let carregamentoAudioAviso = null;
    let audioAvisoFallback = null;
    const CHAVE_AUDIO_GLOBAL = "goplay_master_audio_muted";
    let audioGlobalSilenciado = window.GOPlayProfilePreferences?.get(CHAVE_AUDIO_GLOBAL, false) === true;
    const fontesAudioAvisosAtivas = new Set();

    function aleatorioEntre(minimo, maximo) {
        return minimo + Math.floor(Math.random() * (maximo - minimo + 1));
    }

    function prepararAudioAvisos() {
        const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextCtor) return;
        try {
            if (!contextoAudioAvisos) contextoAudioAvisos = new AudioContextCtor();
            if (contextoAudioAvisos.state === "suspended") {
                contextoAudioAvisos.resume().catch(() => {});
            }
            void carregarAudioAviso();
        } catch (_) {
            contextoAudioAvisos = null;
        }
    }

    function carregarAudioAviso() {
        if (bufferAudioAviso) return Promise.resolve(bufferAudioAviso);
        if (carregamentoAudioAviso) return carregamentoAudioAviso;
        if (!contextoAudioAvisos) return Promise.resolve(null);

        carregamentoAudioAviso = fetch(AUDIO_AVISO_URL, { cache: "force-cache" })
            .then(resposta => {
                if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
                return resposta.arrayBuffer();
            })
            .then(dados => contextoAudioAvisos.decodeAudioData(dados))
            .then(buffer => {
                bufferAudioAviso = buffer;
                return buffer;
            })
            .catch(erro => {
                console.warn("Não foi possível carregar o áudio do aviso de entrada:", erro);
                return null;
            })
            .finally(() => {
                carregamentoAudioAviso = null;
            });

        return carregamentoAudioAviso;
    }

    function pararAudioAvisos() {
        fontesAudioAvisosAtivas.forEach(fonte => {
            try { fonte.stop(); } catch (_) { /* A fonte pode já ter terminado. */ }
        });
        fontesAudioAvisosAtivas.clear();
        if (audioAvisoFallback) {
            audioAvisoFallback.pause();
            try { audioAvisoFallback.currentTime = 0; } catch (_) { /* Áudio ainda não inicializado. */ }
        }
    }

    function tocarAudioAvisoFallback() {
        if (audioGlobalSilenciado) return;
        try {
            if (!audioAvisoFallback) {
                audioAvisoFallback = new Audio(AUDIO_AVISO_URL);
                audioAvisoFallback.preload = "auto";
            }
            audioAvisoFallback.currentTime = 0;
            const reproducao = audioAvisoFallback.play();
            if (reproducao?.catch) reproducao.catch(() => {});
        } catch (_) { /* O aviso visual continua funcionando sem áudio. */ }
    }

    function tocarApitoAviso() {
        if (audioGlobalSilenciado) return;
        const contexto = contextoAudioAvisos;
        if (!contexto || contexto.state === "closed") {
            tocarAudioAvisoFallback();
            return;
        }

        const reproduzir = async () => {
            try {
                if (contexto.state === "suspended") await contexto.resume();
                const buffer = bufferAudioAviso || await carregarAudioAviso();
                if (audioGlobalSilenciado) return;
                if (!buffer || contexto.state !== "running") {
                    tocarAudioAvisoFallback();
                    return;
                }
                const fonte = contexto.createBufferSource();
                fonte.buffer = buffer;
                fonte.connect(contexto.destination);
                fontesAudioAvisosAtivas.add(fonte);
                fonte.onended = () => fontesAudioAvisosAtivas.delete(fonte);
                if (audioGlobalSilenciado) {
                    fontesAudioAvisosAtivas.delete(fonte);
                    return;
                }
                fonte.start();
            } catch (erro) {
                console.warn("Não foi possível reproduzir o áudio do aviso de entrada:", erro);
                tocarAudioAvisoFallback();
            }
        };

        void reproduzir();
    }

    function lerPreferenciaAvisos() {
        return window.GOPlayProfilePreferences?.get(CHAVE_AVISOS, true) !== false;
    }

    function salvarPreferenciaAvisos(valor) {
        window.GOPlayProfilePreferences?.set(CHAVE_AVISOS, Boolean(valor));
    }

    window.addEventListener("goplay:preferences-ready", () => {
        avisosAtivos = lerPreferenciaAvisos();
        if (controleAvisos) controleAvisos.checked = avisosAtivos;
        audioGlobalSilenciado = window.GOPlayProfilePreferences?.get(CHAVE_AUDIO_GLOBAL, false) === true;
        if (audioGlobalSilenciado) pararAudioAvisos();
    });

    function montarCartoes() {
        lista.innerHTML = AGENTES.map(agente => `
            <article class="agents-card" data-agent-card="${agente.id}">
                <header class="agents-card__head">
                    <span class="agents-card__avatar" aria-hidden="true">${ICONES_AGENTES[agente.id]}<span class="agents-card__zzz"><i>z</i><i>z</i><i>Z</i></span></span>
                    <div class="agents-card__identity">
                        <h3>${agente.nome}</h3>
                        <p data-agent-status="${agente.id}">Dormindo</p>
                    </div>
                    <button class="agents-card__toggle" type="button" data-agent-toggle="${agente.id}" aria-pressed="false">Iniciar</button>
                </header>
                <div class="agents-card__result" data-agent-result="${agente.id}" data-name="${agente.nome}" data-state="empty" aria-live="polite" aria-label="Entrada de ${agente.nome}"></div>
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

        // Acordado enquanto estiver ativo ou ainda mostrando uma entrada.
        const acordado = estado.ativo || estado.exibindo;
        if (acordado && !cartao.classList.contains("is-awake")) {
            cartao.classList.add("is-waking");
            window.setTimeout(() => cartao.classList.remove("is-waking"), 1000);
        }
        if (!acordado) cartao.classList.remove("is-waking");
        cartao.classList.toggle("is-awake", acordado);
        document.getElementById("goplay-agents-panel")?.classList.toggle(
            "is-awake",
            Boolean(lista.querySelector(".agents-card.is-awake"))
        );
        botao.textContent = estado.ativo ? "Encerrar" : "Iniciar";
        botao.setAttribute("aria-pressed", String(estado.ativo));
        status.textContent = !estado.ativo
            ? (estado.exibindo ? "Entrada exibida" : "Dormindo")
            : estado.exibindo
            ? "Entrada exibida"
            : "Ativo";
    }

    function definirArea(id, modo, entrada = "PLAYER", porcentagem = null, progressao = "SEM GALE") {
        const cartao = obterCartao(id);
        const area = cartao?.querySelector("[data-agent-result]");
        if (!area) return;

        area.dataset.state = modo;
        if (modo === "empty") {
            area.innerHTML = "";
        } else if (modo === "active") {
            area.innerHTML = '<div class="agents-card__waiting"><span class="agents-card__pulse" aria-hidden="true"></span><span class="agents-card__waiting-message" data-agent-waiting-message></span></div>';
            atualizarMensagemAnalise(id);
        } else {
            area.innerHTML = `
                <div class="agents-card__signal-copy">
                    <span>ENTRADA</span>
                    <strong>${entrada}</strong>
                    <b>${porcentagem}%</b>
                    <small>${progressao}</small>
                </div>
            `;
        }
    }

    function alternarAgente(id) {
        const estado = estados.get(id);
        if (!estado) return;
        if (bloqueioAtivacaoGlobal) return;
        if (paradasEmAndamento.has(id)) return;
        if (entradaChargePendingAgentId === id) return;
        if (estado.ativo) pararComAnimacao(id);
        else iniciarComBloqueioGlobal(id);
    }

    function pararComAnimacao(id) {
        const estado = estados.get(id);
        if (!estado?.ativo || bloqueioAtivacaoGlobal || paradasEmAndamento.has(id)) return;

        const inicioEmMs = window.performance?.now?.() ?? Date.now();
        paradasEmAndamento.add(id);
        atualizarBloqueioAgentes();

        const concluirParada = () => {
            if (!paradasEmAndamento.has(id)) return;
            try {
                pararAgente(id);
            } catch (erro) {
                console.error(`Erro ao parar o agente ${id}:`, erro);
            } finally {
                paradasEmAndamento.delete(id);
                atualizarBloqueioAgentes();
            }
        };

        try {
            const agoraEmMs = window.performance?.now?.() ?? Date.now();
            const tempoRestante = Math.max(0, DURACAO_LOADING_INICIAL_MS - (agoraEmMs - inicioEmMs));
            window.setTimeout(concluirParada, tempoRestante);
        } catch (_) {
            concluirParada();
        }
    }

    async function iniciarAgente(id) {
        const estado = estados.get(id);
        if (!estado || estado.ativo) return;
        const limites = window.GOPlayLimits;
        if (typeof limites?.exigirSaldo !== "function") {
            window.alert("Não foi possível verificar seu saldo. Atualize a página e tente novamente.");
            return;
        }
        if (!(await limites.exigirSaldo(500, "ativar os Agentes de IA"))) return;
        prepararAudioAvisos();
        estado.ativo = true;
        definirArea(id, "active");
        programarRotacaoMensagem(id);
        atualizarCartao(id);
        sincronizarFilaAleatoria();
        programarProximaEntrada();
    }

    function atualizarBloqueioAgentes() {
        const bloqueio = bloqueioAtivacaoGlobal;
        const bloqueado = Boolean(bloqueio);
        const carregando = bloqueio?.fase === "loading";
        const liberando = bloqueio?.fase === "releasing";
        lista?.querySelectorAll("[data-agent-toggle]").forEach(botao => {
            const agenteId = botao.dataset.agentToggle;
            const parando = paradasEmAndamento.has(agenteId);
            const cobrandoEntrada = entradaChargePendingAgentId === agenteId;
            botao.disabled = bloqueado || parando || cobrandoEntrada;
            botao.classList.toggle("is-global-start-locked", carregando);
            botao.classList.toggle("is-global-start-releasing", liberando);
            botao.classList.toggle("is-agent-stop-loading", parando);
            botao.setAttribute("aria-disabled", String(bloqueado || parando || cobrandoEntrada));
            botao.setAttribute("aria-busy", String(carregando || parando || cobrandoEntrada));
        });
    }

    function concluirBloqueioAgentes(bloqueio) {
        if (bloqueioAtivacaoGlobal !== bloqueio) return;
        bloqueioAtivacaoGlobal = null;
        atualizarBloqueioAgentes();
    }

    function liberarBloqueioAposTransicao(bloqueio) {
        if (bloqueioAtivacaoGlobal !== bloqueio) return;
        bloqueio.fase = "releasing";
        atualizarBloqueioAgentes();

        const botoes = [...(lista?.querySelectorAll("[data-agent-toggle]") ?? [])];
        if (!botoes.length) {
            concluirBloqueioAgentes(bloqueio);
            return;
        }
        if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
            concluirBloqueioAgentes(bloqueio);
            return;
        }

        let timerFallback = null;
        const transicoesConcluidas = new Set();
        const removerListeners = () => botoes.forEach(botao => {
            botao.removeEventListener("transitionend", finalizarTransicao);
        });
        const finalizarBloqueio = () => {
            removerListeners();
            if (timerFallback !== null) window.clearTimeout(timerFallback);
            concluirBloqueioAgentes(bloqueio);
        };
        const finalizarTransicao = evento => {
            if (evento.target !== evento.currentTarget || evento.propertyName !== "opacity") return;
            if (Number.parseFloat(window.getComputedStyle(evento.currentTarget).opacity) < 0.99) return;
            transicoesConcluidas.add(evento.currentTarget);
            if (transicoesConcluidas.size === botoes.length) finalizarBloqueio();
        };
        botoes.forEach(botao => botao.addEventListener("transitionend", finalizarTransicao));

        try {
            const estilo = window.getComputedStyle(botoes[0]);
            const propriedades = estilo.transitionProperty.split(",").map(item => item.trim());
            const duracoes = estilo.transitionDuration.split(",").map(item => item.trim());
            const indice = propriedades.indexOf("opacity");
            const duracao = indice < 0 ? "0s" : (duracoes[indice % duracoes.length] || "0s");
            const duracaoMs = duracao.endsWith("ms") ? parseFloat(duracao) : parseFloat(duracao) * 1000;
            if (!Number.isFinite(duracaoMs) || duracaoMs <= 0) {
                finalizarBloqueio();
                return;
            }
            timerFallback = window.setTimeout(finalizarBloqueio, duracaoMs + 120);
        } catch (_) {
            finalizarBloqueio();
        }
    }

    function iniciarComBloqueioGlobal(id) {
        const estado = estados.get(id);
        if (!estado || estado.ativo || bloqueioAtivacaoGlobal) return;

        const bloqueio = {
            agenteId: id,
            fase: "loading",
            inicioEmMs: window.performance?.now?.() ?? Date.now()
        };
        bloqueioAtivacaoGlobal = bloqueio;
        atualizarBloqueioAgentes();

        const executarInicio = async () => {
            if (bloqueioAtivacaoGlobal !== bloqueio) return;
            try {
                await iniciarAgente(id);
            } catch (erro) {
                console.error(`Erro ao iniciar o agente ${id}:`, erro);
                if (estado.ativo) {
                    try { pararAgente(id); }
                    catch (erroParada) { console.error(`Erro ao encerrar o agente ${id}:`, erroParada); }
                }
            } finally {
                liberarBloqueioAposTransicao(bloqueio);
            }
        };

        try {
            const agoraEmMs = window.performance?.now?.() ?? Date.now();
            const tempoRestante = Math.max(0, DURACAO_LOADING_INICIAL_MS - (agoraEmMs - bloqueio.inicioEmMs));
            window.setTimeout(executarInicio, tempoRestante);
        } catch (_) {
            executarInicio();
        }
    }

    function pararAgente(id) {
        const estado = estados.get(id);
        if (!estado) return;
        estado.ativo = false;
        if (estado.timerMensagem !== null) window.clearTimeout(estado.timerMensagem);
        estado.timerMensagem = null;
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

    function atualizarMensagemAnalise(id) {
        const estado = estados.get(id);
        const elemento = obterCartao(id)?.querySelector("[data-agent-waiting-message]");
        if (!estado || !elemento) return;

        const mensagensUsadas = new Set(AGENTES
            .filter(agente => agente.id !== id && estados.get(agente.id)?.ativo)
            .map(agente => estados.get(agente.id)?.mensagemAtual)
            .filter(Boolean));
        let candidatas = MENSAGENS_ANALISE.filter(mensagem =>
            mensagem !== estado.mensagemAtual && !mensagensUsadas.has(mensagem)
        );
        if (!candidatas.length) {
            candidatas = MENSAGENS_ANALISE.filter(mensagem => mensagem !== estado.mensagemAtual);
        }
        estado.mensagemAtual = candidatas[Math.floor(Math.random() * candidatas.length)];
        elemento.classList.remove("is-changing");
        void elemento.offsetWidth;
        elemento.textContent = estado.mensagemAtual;
        elemento.classList.add("is-changing");
    }

    function programarRotacaoMensagem(id) {
        const estado = estados.get(id);
        if (!estado || !estado.ativo || estado.exibindo) return;
        if (estado.timerMensagem !== null) window.clearTimeout(estado.timerMensagem);
        estado.timerMensagem = window.setTimeout(() => {
            estado.timerMensagem = null;
            if (!estado.ativo || estado.exibindo) return;
            atualizarMensagemAnalise(id);
            programarRotacaoMensagem(id);
        }, aleatorioEntre(INTERVALO_MENSAGEM_MIN, INTERVALO_MENSAGEM_MAX));
    }

    function pararTodosPorSaldoInsuficiente() {
        if (timerProximaEntrada !== null) window.clearTimeout(timerProximaEntrada);
        timerProximaEntrada = null;
        AGENTES.forEach(({ id }) => {
            const estado = estados.get(id);
            if (!estado) return;
            estado.ativo = false;
            estado.exibindo = false;
            if (estado.timerMensagem !== null) window.clearTimeout(estado.timerMensagem);
            estado.timerMensagem = null;
            definirArea(id, "empty");
            atualizarCartao(id);
        });
        reiniciarSequenciaSeInativa();
    }

    function algumAgenteAtivo() {
        return AGENTES.some(agente => estados.get(agente.id)?.ativo);
    }

    function embaralhar(ids) {
        const resultado = [...ids];
        for (let indice = resultado.length - 1; indice > 0; indice -= 1) {
            const aleatorio = Math.floor(Math.random() * (indice + 1));
            [resultado[indice], resultado[aleatorio]] = [resultado[aleatorio], resultado[indice]];
        }
        return resultado;
    }

    function evitarRepeticaoImediata() {
        if (filaAgentes.length > 1 && filaAgentes[0] === ultimoAgenteId) {
            const outroIndice = 1 + Math.floor(Math.random() * (filaAgentes.length - 1));
            [filaAgentes[0], filaAgentes[outroIndice]] = [filaAgentes[outroIndice], filaAgentes[0]];
        }
    }

    function sincronizarFilaAleatoria() {
        const agenteExibido = entradaAtual?.agenteId;
        const ativos = AGENTES
            .filter(agente => estados.get(agente.id)?.ativo && agente.id !== agenteExibido)
            .map(agente => agente.id);
        const filaAtiva = filaAgentes.filter(id => ativos.includes(id));
        const novosAtivos = ativos.filter(id =>
            !filaAtiva.includes(id) && !agentesExibidosNoCiclo.has(id)
        );

        filaAgentes = novosAtivos.length
            ? embaralhar([...filaAtiva, ...novosAtivos])
            : filaAtiva;
        evitarRepeticaoImediata();
    }

    function escolherProximoAgente() {
        sincronizarFilaAleatoria();

        if (!filaAgentes.length) {
            const ativos = AGENTES
                .filter(agente => estados.get(agente.id)?.ativo && agente.id !== entradaAtual?.agenteId)
                .map(agente => agente.id);
            if (!ativos.length) return null;

            agentesExibidosNoCiclo.clear();
            filaAgentes = embaralhar(ativos);
            evitarRepeticaoImediata();
        }

        const id = filaAgentes.shift();
        if (id) agentesExibidosNoCiclo.add(id);
        return id ? AGENTES.find(agente => agente.id === id) ?? null : null;
    }

    function reiniciarSequenciaSeInativa() {
        if (algumAgenteAtivo() || entradaAtual) return;
        filaAgentes = [];
        agentesExibidosNoCiclo.clear();
        ultimoAgenteId = null;
        primeiraEntradaExibida = false;
    }

    function programarProximaEntrada() {
        if (entradaAtual || entradaChargePendingAgentId || timerProximaEntrada !== null || !algumAgenteAtivo()) return;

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
            void mostrarEntrada(proximo.id);
        }, espera);
    }

    function exibirAviso(agente, entrada, porcentagem, progressao, duracaoMs) {
        if (!avisosAtivos || !aviso) return;
        ocultarAviso();
        aviso.dataset.agentColor = agente.id;
        aviso.querySelector("[data-signal-avatar]").innerHTML = ICONES_AGENTES[agente.id];
        aviso.querySelector("[data-signal-title]").textContent = `${agente.nome} · ENTRADA`;
        aviso.querySelector("[data-signal-detail]").textContent = `${entrada} · ${porcentagem}% · ${progressao}`;
        const progresso = aviso.querySelector(".agents-signal__progress");
        progresso.style.animation = "none";
        progresso.style.setProperty("--agents-signal-duration", `${duracaoMs}ms`);
        aviso.hidden = false;
        aviso.classList.remove("is-visible");
        void aviso.offsetWidth;
        progresso.style.animation = "";
        aviso.classList.add("is-visible");
        tocarApitoAviso();
        timerAviso = window.setTimeout(ocultarAviso, duracaoMs);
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

    async function mostrarEntrada(id) {
        const agente = AGENTES.find(item => item.id === id);
        const estado = estados.get(id);
        if (!agente || !estado || !estado.ativo || entradaChargePendingAgentId) return;

        entradaChargePendingAgentId = id;
        atualizarBloqueioAgentes();
        let debitado = false;
        try {
            debitado = Boolean(await window.GOPlayLimits?.consumir(3, `Entrada dos Agentes de IA (${agente.nome})`));
        } catch (erro) {
            console.error("Não foi possível confirmar os créditos da entrada do agente.", erro);
        } finally {
            if (entradaChargePendingAgentId === id) entradaChargePendingAgentId = null;
            atualizarBloqueioAgentes();
        }
        if (!debitado) {
            pararTodosPorSaldoInsuficiente();
            return;
        }
        if (!estado.ativo) return;

        const porcentagem = 88 + Math.floor(Math.random() * 10);
        const entrada = Math.random() < 0.5 ? "PLAYER" : "BANCA";
        const progressao = PROGRESSOES[aleatorioEntre(0, PROGRESSOES.length - 1)];
        const duracaoEntradaMs = DURACOES_ENTRADA_MS[progressao];
        entradaAtual = { agenteId: id };
        ultimoAgenteId = id;
        primeiraEntradaExibida = true;
        estado.exibindo = true;
        if (estado.timerMensagem !== null) window.clearTimeout(estado.timerMensagem);
        estado.timerMensagem = null;
        definirArea(id, "signal", entrada, porcentagem, progressao);
        atualizarCartao(id);
        exibirAviso(agente, entrada, porcentagem, progressao, duracaoEntradaMs);

        timerEntradaAtual = window.setTimeout(() => {
            estado.exibindo = false;
            definirArea(id, estado.ativo ? "active" : "empty");
            if (estado.ativo) programarRotacaoMensagem(id);
            atualizarCartao(id);
            entradaAtual = null;
            timerEntradaAtual = null;
            if (algumAgenteAtivo()) programarProximaEntrada();
            else reiniciarSequenciaSeInativa();
        }, duracaoEntradaMs);
    }

    window.addEventListener("goplay:master-audio-muted", event => {
        audioGlobalSilenciado = event.detail?.muted === true;
        if (audioGlobalSilenciado) pararAudioAvisos();
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", inicializar, { once: true });
    } else {
        inicializar();
    }
})();
