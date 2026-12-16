"use strict";

/* ==========================================================================
   GO PLAY — CONTROLE DE RODADAS E JANELAS DE OPERAÇÃO
   --------------------------------------------------------------------------
   O que este módulo faz
   - Mantém um relógio sincronizado com fontes externas de horário (UTC).
     O relógio do aparelho NÃO é usado como autoridade: depois de sincronizar,
     o horário é  base + performance.now()  (relógio monotônico, que não muda
     se o usuário mexer na data/hora do celular).
   - Calcula, a partir de um timestamp absoluto, em qual fase do ciclo
     estamos: ABERTA → ENCERRADA → AGUARDANDO → ABERTA → ...
     Não guarda nada por navegador: todo mundo calcula o mesmo resultado.
   - Expõe GOPlayRounds.podeOperar() para os scanners e a Análise Certeira.

   LIMITAÇÃO EXPLÍCITA (detecção do vencedor)
   - O jogo é carregado em um iframe de OUTRO domínio. A política de mesma
     origem do navegador impede ler o resultado ali dentro, e este módulo não
     tenta contornar isso. Portanto NÃO existe detecção real do vencedor:
     a abertura da rodada é um MODELO TEMPORAL (âncora + durações medidas).
   - Se o jogo real tiver rodadas de duração irregular, o modelo vai se
     desalinhar com o tempo. Use o modo ?calibrar=1 para medir e conferir.

   COMPORTAMENTO ENQUANTO NÃO CALIBRADO
   - CONFIG.calibrado = false  →  o módulo fica inativo e invisível, e o site
     funciona como antes (nada é bloqueado). Os tempos do ciclo precisam ser
     medidos no jogo real; este módulo não inventa valores.
========================================================================== */

(function (global) {

    /* ======================================================================
       CONFIGURAÇÃO — único lugar que precisa ser editado
       Todos os tempos em SEGUNDOS (aceita decimais, ex.: 28.5).
    ====================================================================== */

   const CONFIG = {
    // Mude para true somente depois de preencher os valores abaixo
    // com o resultado do modo de calibração (?calibrar=1).
    calibrado: true,

    // Instante UTC (ms) em que o vencedor aparece = início da janela ABERTA
    // em qualquer ciclo conhecido. Ex.: Date.UTC(2026, 11, 16, 15, 4, 5, 300)
    ancoraUtcMs: 1797425668723,

   preparacaoS: 8.3,    // AGUARDANDO: dados parados até o vencedor
   operacaoS: 13.6,     // ABERTA: vencedor → entradas fecham
   encerramentoS: 7.7,  // ENCERRADA: fecha → dados param de girar

    // Compensação fina (ms) somada à âncora. ...
    ajusteMs: -250,

        sincronizacao: {
            fontes: [
                // Mesma origem do site: lê o cabeçalho HTTP "Date" (precisão de 1 s,
                // refinada por várias amostras). Troque a url por qualquer arquivo
                // pequeno e estático do seu site.
                { nome: "origem", tipo: "cabecalho-date", url: "manifest.json" },

                // APIs públicas de horário UTC (precisam permitir CORS).
                {
                    nome: "worldtimeapi",
                    tipo: "json",
                    url: "https://worldtimeapi.org/api/timezone/Etc/UTC",
                    extrair: json => parseIsoUtc(json && json.utc_datetime)
                },
                {
                    nome: "timeapi.io",
                    tipo: "json",
                    url: "https://timeapi.io/api/time/current/zone?timeZone=UTC",
                    extrair: json => parseIsoUtc(json && json.dateTime)
                }
            ],

            minFontes: 2,              // fontes que precisam concordar para validar o horário
            toleranciaFontesMs: 1500,  // diferença máxima aceita entre fontes que "concordam"
            amostrasJson: 4,           // medições por fonte JSON (vale a de menor latência)
            amostrasCabecalho: 8,      // medições para a fonte de cabeçalho Date
            espacamentoMs: 237,        // pausa entre medições (espalha a fase dentro do segundo)
            timeoutMs: 4000,           // limite de cada requisição
            rttMaxMs: 2500,            // descarta medições com latência maior que isto
            resincronizarMs: 5 * 60 * 1000,    // ressincronização periódica
            validadeMaxMs: 15 * 60 * 1000,     // sem conseguir ressincronizar, bloqueia após este tempo
            novaTentativaMs: [2000, 5000, 10000, 30000], // espera entre tentativas após falha
            saltoRelogioMs: 1500       // diferença entre Date.now() e performance.now() que dispara ressincronização
        }
    };

    /* ======================================================================
       UTILIDADES PURAS (testáveis fora do navegador)
    ====================================================================== */

    const FASES = Object.freeze({
        ABERTA: "ABERTA",
        ENCERRADA: "ENCERRADA",
        AGUARDANDO: "AGUARDANDO"
    });

    function modPositivo(valor, divisor) {
        return ((valor % divisor) + divisor) % divisor;
    }

    function mediana(lista) {
        const v = [...lista].sort((a, b) => a - b);
        const meio = Math.floor(v.length / 2);
        return v.length % 2 ? v[meio] : (v[meio - 1] + v[meio]) / 2;
    }

    // Lê "2026-12-16T15:04:05.1234567", com ou sem "Z"/"+00:00" (as fontes já vêm em UTC).
    function parseIsoUtc(texto) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/.exec(String(texto || ""));
        if (!m) return NaN;
        const ms = m[7] ? Number((m[7] + "00").slice(0, 3)) : 0;
        return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], ms);
    }

    function cicloValido(cfg) {
        const { preparacaoS: p, operacaoS: o, encerramentoS: e } = cfg;
        return [p, o, e].every(n => Number.isFinite(n) && n >= 0) &&
            o > 0 && (p + o + e) > 0 && Number.isFinite(cfg.ancoraUtcMs) && cfg.ancoraUtcMs > 0;
    }

    function duracaoTotalMs(cfg) {
        return (cfg.preparacaoS + cfg.operacaoS + cfg.encerramentoS) * 1000;
    }

    /* Máquina de estados do ciclo.
       Dentro de cada ciclo (a partir da âncora):
         [0, operação)                    → ABERTA
         [operação, operação+encerramento) → ENCERRADA
         [operação+encerramento, total)    → AGUARDANDO  (preparação)
       Depois disso o ciclo recomeça sozinho. Função pura: só usa o timestamp recebido. */
    function calcularFase(servidorMs, cfg) {
        const op = cfg.operacaoS * 1000;
        const enc = cfg.encerramentoS * 1000;
        const total = duracaoTotalMs(cfg);
        const origem = cfg.ancoraUtcMs + (cfg.ajusteMs || 0);
        const pos = modPositivo(servidorMs - origem, total);

        let fase, inicio, fim;
        if (pos < op) { fase = FASES.ABERTA; inicio = 0; fim = op; }
        else if (pos < op + enc) { fase = FASES.ENCERRADA; inicio = op; fim = op + enc; }
        else { fase = FASES.AGUARDANDO; inicio = op + enc; fim = total; }

        return {
            fase,
            restanteMs: fim - pos,                 // até o fim desta fase
            duracaoMs: fim - inicio,
            decorridoMs: pos - inicio,
            aberturaEmMs: fase === FASES.ABERTA ? 0 : total - pos, // até a próxima abertura
            ciclo: Math.floor((servidorMs - origem) / total)
        };
    }

    /* Une as medições das fontes. Cada medição é { nome, base }, onde
       base = horário UTC do servidor (ms) menos performance.now() no mesmo instante.
       Escolhe o maior grupo de fontes que concordam entre si (dentro da tolerância). */
    function combinarFontes(medidas, sync) {
        if (medidas.length < sync.minFontes) {
            return { ok: false, motivo: `fontes insuficientes (${medidas.length}/${sync.minFontes})` };
        }

        let melhor = [];
        medidas.forEach(centro => {
            const grupo = medidas.filter(m => Math.abs(m.base - centro.base) <= sync.toleranciaFontesMs);
            if (grupo.length > melhor.length) melhor = grupo;
        });

        if (melhor.length < sync.minFontes) {
            return { ok: false, motivo: "fontes de horário divergentes" };
        }

        return {
            ok: true,
            base: mediana(melhor.map(m => m.base)),
            fontes: melhor.map(m => m.nome)
        };
    }

    /* ======================================================================
       MEDIÇÃO DE HORÁRIO (rede)
       deps = { perfNow, buscar, dormir }  → injetáveis para teste
    ====================================================================== */

    function comTimeout(promessa, ms) {
        let id;
        const limite = new Promise((_, rejeitar) => { id = setTimeout(() => rejeitar(new Error("timeout")), ms); });
        return Promise.race([promessa, limite]).finally(() => clearTimeout(id));
    }

    function urlSemCache(url, marca) {
        return url + (url.includes("?") ? "&" : "?") + "_gp=" + encodeURIComponent(marca);
    }

    async function medirFonte(fonte, sync, deps) {
        const ehCabecalho = fonte.tipo === "cabecalho-date";
        const total = ehCabecalho ? sync.amostrasCabecalho : sync.amostrasJson;
        const amostras = [];

        for (let i = 0; i < total; i++) {
            if (i > 0) await deps.dormir(sync.espacamentoMs);

            try {
                const t0 = deps.perfNow();
                const resposta = await comTimeout(
                    deps.buscar(urlSemCache(fonte.url, t0.toFixed(3) + "-" + i), { cache: "no-store", credentials: "omit" }),
                    sync.timeoutMs
                );
                if (!resposta.ok) continue;

                if (ehCabecalho) {
                    const t1 = deps.perfNow();
                    const data = Date.parse(resposta.headers.get("date"));
                    const idade = Number(resposta.headers.get("age")) || 0;
                    if (!Number.isFinite(data) || (t1 - t0) > sync.rttMaxMs) continue;
                    // limite inferior da base: o servidor lê o relógio no meio da viagem
                    amostras.push({ limite: data + idade * 1000 - (t0 + t1) / 2 });
                } else {
                    const json = await resposta.json();
                    const t1 = deps.perfNow();
                    const servidorMs = Number(fonte.extrair(json));
                    if (!Number.isFinite(servidorMs) || (t1 - t0) > sync.rttMaxMs) continue;
                    amostras.push({ rtt: t1 - t0, base: servidorMs - (t0 + t1) / 2 });
                }
            } catch (erro) {
                /* amostra perdida: segue para a próxima */
            }
        }

        if (ehCabecalho) {
            // O cabeçalho Date só tem segundos inteiros: cada amostra dá um LIMITE INFERIOR da
            // base (erro = fração de segundo perdida). O maior limite é o mais justo; somamos
            // a fração mínima esperada entre N amostras (1000/(N+1)).
            if (amostras.length < 3) return null;
            const maior = Math.max(...amostras.map(a => a.limite));
            return { nome: fonte.nome, base: maior + 1000 / (amostras.length + 1) };
        }

        if (!amostras.length) return null;
        const melhor = amostras.reduce((a, b) => (b.rtt < a.rtt ? b : a));
        return { nome: fonte.nome, base: melhor.base };
    }

    /* ======================================================================
       CONTROLE: relógio sincronizado + estado da rodada
       deps = { perfNow, dateNow, buscar, dormir, agendar, cancelar }
    ====================================================================== */

    function criarControle(cfg, deps, aoMudar) {
        const sync = cfg.sincronizacao;
        const ativo = cfg.calibrado && cicloValido(cfg);

        let base = null;            // horário do servidor (ms) em performance.now() = 0
        let statusSync = ativo ? "SINCRONIZANDO" : "N/A"; // SINCRONIZANDO | OK | FALHA | N/A
        let motivoFalha = "";
        let ultimoOk = 0;           // perf do último sincronismo bem-sucedido
        let tentativas = 0;
        let emAndamento = null;
        let timerTick = null;
        let timerSync = null;
        let ultimaChave = "";
        let ultimoPerf = deps.perfNow();
        let ultimoDate = deps.dateNow();

        function servidorAgora() {
            return base === null ? null : base + deps.perfNow();
        }

        function syncVigente() {
            return statusSync === "OK" && (deps.perfNow() - ultimoOk) <= sync.validadeMaxMs;
        }

        /* Fotografia do estado atual. Sempre recalculada do timestamp absoluto. */
        function estado() {
            if (!ativo) {
                return { modo: "INATIVO", fase: null, liberado: true, sync: statusSync };
            }

            if (!syncVigente()) {
                const status = statusSync === "OK" ? "FALHA" : statusSync;
                return { modo: "ATIVO", fase: null, liberado: false, sync: status, motivo: motivoFalha };
            }

            const agora = servidorAgora();
            const f = calcularFase(agora, cfg);
            return Object.assign({ modo: "ATIVO", sync: "OK", liberado: f.fase === FASES.ABERTA, servidorMs: agora }, f);
        }

        function podeOperar() {
            return estado().liberado === true;
        }

        function notificarSeMudou() {
            const e = estado();
            const chave = [e.modo, e.sync, e.fase].join("|");
            if (chave !== ultimaChave) {
                ultimaChave = chave;
                aoMudar && aoMudar(e, true);
            }
            return e;
        }

        /* ---------- sincronização ---------- */

        function sincronizar(bloquear) {
            if (emAndamento) return emAndamento;
            // Durante novas tentativas após uma falha, mantém "FALHA" (sem piscar entre dois textos)
            if (bloquear && statusSync !== "FALHA") statusSync = "SINCRONIZANDO";

            emAndamento = (async () => {
                const medidas = (await Promise.all(
                    sync.fontes.map(f => medirFonte(f, sync, deps).catch(() => null))
                )).filter(Boolean);

                const r = combinarFontes(medidas, sync);
                const plausivel = r.ok && (r.base + deps.perfNow()) > Date.UTC(2024, 0, 1);

                if (r.ok && plausivel) {
                    // Só troca a base se a diferença for relevante (evita tremer por ruído de rede)
                    if (base === null || bloquear || Math.abs(r.base - base) > 300) base = r.base;
                    statusSync = "OK";
                    motivoFalha = "";
                    ultimoOk = deps.perfNow();
                    tentativas = 0;
                    agendarSync(sync.resincronizarMs, false);
                } else {
                    motivoFalha = r.ok ? "horário fora do esperado" : r.motivo;
                    if (base === null || bloquear || !syncVigente()) statusSync = "FALHA";
                    const espera = sync.novaTentativaMs[Math.min(tentativas, sync.novaTentativaMs.length - 1)];
                    tentativas++;
                    agendarSync(espera, statusSync !== "OK");
                }
            })().finally(() => { emAndamento = null; notificarSeMudou(); });

            return emAndamento;
        }

        function agendarSync(ms, bloquear) {
            if (timerSync) deps.cancelar(timerSync);
            timerSync = deps.agendar(() => sincronizar(bloquear), ms);
        }

        /* ---------- ciclo visual ---------- */

        // Detecta pausa do relógio monotônico (aba congelada/aparelho em repouso) ou mudança
        // da hora do aparelho. Date.now() é usado SÓ como detector, nunca como autoridade.
        function conferirSalto() {
            const p = deps.perfNow();
            const d = deps.dateNow();
            const salto = Math.abs((d - ultimoDate) - (p - ultimoPerf)) > sync.saltoRelogioMs;
            ultimoPerf = p;
            ultimoDate = d;
            if (salto && ativo) {
                if (timerSync) deps.cancelar(timerSync);
                sincronizar(true);
            }
        }

        function tick() {
            conferirSalto();
            const e = notificarSeMudou();
            aoMudar && aoMudar(e, false);
            proximoTick();
        }

        // Alinha a atualização à virada do segundo do SERVIDOR: todos os aparelhos trocam
        // o número no mesmo instante (a contagem em si vem sempre do timestamp absoluto).
        function proximoTick() {
            const agora = servidorAgora();
            const espera = agora === null ? 500 : (1000 - modPositivo(agora, 1000)) + 15;
            timerTick = deps.agendar(tick, Math.min(Math.max(espera, 30), 1000));
        }

        function iniciar() {
            notificarSeMudou();
            if (!ativo) return;
            sincronizar(true);
            proximoTick();
        }

        function ressincronizarSeFalhou() {
            if (ativo && statusSync === "FALHA") {
                if (timerSync) deps.cancelar(timerSync);
                sincronizar(true);
            }
        }

        function parar() {
            if (timerTick) deps.cancelar(timerTick);
            if (timerSync) deps.cancelar(timerSync);
        }

        return { iniciar, parar, estado, podeOperar, servidorAgora, sincronizar, ressincronizarSeFalhou, cfg, ativo };
    }

    /* ======================================================================
       TEXTOS E CORES DE CADA ESTADO
    ====================================================================== */

    function pad(n) { return String(n).padStart(2, "0"); }

    function formatarContagem(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        return pad(Math.floor(total / 60)) + ":" + pad(total % 60);
    }

        function descreverEstado(e) {
        if (e.sync !== "OK") {
            const falhou = e.sync === "FALHA";
            return {
                cor: "aguardando",
                titulo: falhou ? "SEM SINCRONIZAÇÃO" : "SINCRONIZANDO HORÁRIO",
                sub: falhou
                    ? "Entradas bloqueadas até validar o horário. Tentando novamente."
                    : "Entradas bloqueadas até validar o horário.",
                legenda: "", contagem: "--:--", progresso: 0
            };
        }

        if (e.fase === FASES.ABERTA) {
            return {
                cor: "aberta", titulo: "RODADA ABERTA", sub: "Entradas liberadas",
                legenda: "fecha em", contagem: formatarContagem(e.restanteMs),
                progresso: e.restanteMs / e.duracaoMs
            };
        }

        if (e.fase === FASES.ENCERRADA) {
            return {
                cor: "encerrada", titulo: "AGUARDE A PRÓXIMA RODADA", sub: "Entradas fechadas",
                legenda: "", contagem: "--:--",
                progresso: e.decorridoMs / e.duracaoMs
            };
        }

        return {
            cor: "aguardando", titulo: "AGUARDANDO RODADA", sub: "Entradas bloqueadas até o próximo resultado",
            legenda: "abre em", contagem: formatarContagem(e.aberturaEmMs),
            progresso: e.decorridoMs / e.duracaoMs
        };
    }

    /* ======================================================================
       INTERFACE (indicador discreto, no padrão visual atual)
    ====================================================================== */

    function montarIndicador() {
        let el = document.getElementById("rodadaStatus");
        if (el) return el;

        el = document.createElement("section");
        el.id = "rodadaStatus";
        el.className = "rodada-status";
        el.setAttribute("aria-label", "Controle de rodadas");
        el.dataset.estado = "aguardando";
        el.hidden = true;
        el.innerHTML =
            '<span class="rodada-dot" aria-hidden="true"></span>' +
            '<div class="rodada-info">' +
            '<strong class="rodada-titulo" aria-live="polite"></strong>' +
            '<span class="rodada-sub"></span>' +
            "</div>" +
            '<div class="rodada-tempo" role="timer" aria-live="off">' +
            '<small class="rodada-legenda"></small>' +
            '<span class="rodada-contagem">--:--</span>' +
            "</div>" +
            '<div class="rodada-barra" aria-hidden="true"><i></i></div>';

        const alvo = document.getElementById("accessMessage");
        if (alvo && alvo.parentNode) alvo.insertAdjacentElement("afterend", el);
        else (document.querySelector(".container") || document.body).prepend(el);
        return el;
    }

    function atualizarIndicador(el, e) {
        const d = descreverEstado(e);
        const progresso = String(Math.min(1, Math.max(0, d.progresso)));

        if (el.dataset.estado !== d.cor) {
            // troca de fase: reposiciona a barra sem animar
            el.classList.add("sem-transicao");
            el.dataset.estado = d.cor;
            el.style.setProperty("--rodada-progresso", progresso);
            void el.offsetWidth;
            el.classList.remove("sem-transicao");
        } else {
            el.style.setProperty("--rodada-progresso", progresso);
        }

        const t = el.querySelector(".rodada-titulo");
        if (t.textContent !== d.titulo) t.textContent = d.titulo;
        el.querySelector(".rodada-sub").textContent = d.sub;
        el.querySelector(".rodada-legenda").textContent = d.legenda;
        el.querySelector(".rodada-contagem").textContent = d.contagem;
    }

    /* Botões de análise: os dois scanners são controlados pelo updateAnalysisAccess() do
       script.js. A Análise Certeira (certeira.js) é interceptada aqui, na fase de captura,
       sem alterar o arquivo dela. */
    function protegerCerteira(controle, indicador) {
        document.addEventListener("click", evento => {
            const botao = evento.target.closest && evento.target.closest("#certeiraGenerate");
            if (!botao || controle.podeOperar()) return;

            evento.preventDefault();
            evento.stopImmediatePropagation();
            indicador.classList.remove("rodada-aviso");
            void indicador.offsetWidth;
            indicador.classList.add("rodada-aviso");
        }, true);
    }

    function marcarBotaoCerteira(liberado) {
        const botao = document.getElementById("certeiraGenerate");
        if (!botao) return;
        botao.classList.toggle("rodada-bloqueado", !liberado);
        botao.setAttribute("aria-disabled", liberado ? "false" : "true");
    }

    /* ======================================================================
       MODO DE CALIBRAÇÃO  (abra calibrar.html  ou  painel.html?calibrar=1 )
       Mede o ciclo REAL usando o relógio sincronizado: o operador assiste ao jogo
       e toca nos botões nos 3 momentos de cada rodada. Depois de 2–3 rodadas, o
       painel calcula as durações e gera o bloco de configuração pronto.
    ====================================================================== */

    const CAL_KEY = "goplay_rodadas_calibracao";

    const MARCAS = [
        { tipo: "prep", rotulo: "1 · Dados começaram a rolar" },
        { tipo: "open", rotulo: "2 · Vencedor apareceu" },
        { tipo: "close", rotulo: "3 · Entradas fecharam" }
    ];

    // Dado o histórico de marcas (em ordem), calcula as durações observadas.
    function analisarMarcas(marcas) {
        const r = { prep: [], op: [], enc: [], total: [] };
        const proximo = { prep: "open", open: "close", close: "prep" };
        const alvo = { prep: r.prep, open: r.op, close: r.enc };

        for (let i = 1; i < marcas.length; i++) {
            const a = marcas[i - 1], b = marcas[i];
            if (proximo[a.tipo] === b.tipo) alvo[a.tipo].push((b.t - a.t) / 1000);
        }

        ["open", "prep"].forEach(tipo => {
            const lista = marcas.filter(m => m.tipo === tipo);
            for (let i = 1; i < lista.length; i++) r.total.push((lista[i].t - lista[i - 1].t) / 1000);
        });

        return r;
    }

    function resumir(lista) {
        if (!lista.length) return null;
        return { med: mediana(lista), min: Math.min(...lista), max: Math.max(...lista), n: lista.length };
    }

    function arred(n) { return Math.round(n * 10) / 10; }

    function gerarConfiguracao(marcas) {
        const a = analisarMarcas(marcas);
        const op = resumir(a.op), enc = resumir(a.enc), total = resumir(a.total), prep = resumir(a.prep);
        const ultimaAbertura = [...marcas].reverse().find(m => m.tipo === "open");
        if (!op || !enc || !total || !prep || !ultimaAbertura) return null;

        const operacaoS = arred(op.med);
        const encerramentoS = arred(enc.med);
        const totalS = arred(total.med);
        return {
            op, enc, prep, total,
            texto:
                "calibrado: true,\n" +
                "ancoraUtcMs: " + Math.round(ultimaAbertura.t) + ",   // " + new Date(ultimaAbertura.t).toISOString() + "\n" +
                "preparacaoS: " + arred(totalS - operacaoS - encerramentoS) + ",\n" +
                "operacaoS: " + operacaoS + ",\n" +
                "encerramentoS: " + encerramentoS + ","
        };
    }

    function montarCalibracao(controle) {
        const painel = document.createElement("section");
        painel.className = "rodada-calibracao";
        painel.innerHTML =
            "<h2>Calibração do ciclo</h2>" +
            '<p class="rodada-cal-relogio" aria-live="off"></p>' +
            '<p class="rodada-cal-aviso">Assista ao jogo e toque no botão no instante de cada evento. ' +
            "Registre ao menos 3 rodadas completas. Esta ferramenta mede o ciclo; ela não lê o resultado do jogo.</p>" +
            '<div class="rodada-cal-botoes"></div>' +
            '<pre class="rodada-cal-saida" tabindex="0"></pre>' +
            '<div class="rodada-cal-botoes">' +
            '<button type="button" data-acao="desfazer">Desfazer última</button>' +
            '<button type="button" data-acao="limpar">Limpar</button>' +
            '<button type="button" data-acao="copiar">Copiar configuração</button>' +
            "</div>";

        const relogio = painel.querySelector(".rodada-cal-relogio");
        const saida = painel.querySelector(".rodada-cal-saida");
        const grupo = painel.querySelector(".rodada-cal-botoes");

        let marcas = [];
        try { marcas = JSON.parse(localStorage.getItem(CAL_KEY)) || []; } catch { marcas = []; }

        const salvar = () => { try { localStorage.setItem(CAL_KEY, JSON.stringify(marcas)); } catch { /* ignora */ } };

        MARCAS.forEach(m => {
            const b = document.createElement("button");
            b.type = "button";
            b.textContent = m.rotulo;
            b.addEventListener("click", () => {
                const t = controle.servidorAgora();
                if (t === null) { saida.textContent = "Aguarde a sincronização do horário."; return; }
                marcas.push({ tipo: m.tipo, t });
                salvar();
                desenhar();
            });
            grupo.appendChild(b);
        });

        function linha(nome, r) {
            return r ? nome + ": " + arred(r.med) + " s  (mín " + arred(r.min) + " · máx " + arred(r.max) + " · n=" + r.n + ")\n" : nome + ": —\n";
        }

        function desenhar() {
            const a = analisarMarcas(marcas);
            const cfg = gerarConfiguracao(marcas);
            let texto = "Marcas registradas: " + marcas.length + "\n\n";
            texto += linha("Preparação   (rolar → vencedor)", resumir(a.prep));
            texto += linha("Operação     (vencedor → fecha)", resumir(a.op));
            texto += linha("Encerramento (fecha → rolar)  ", resumir(a.enc));
            texto += linha("Ciclo total", resumir(a.total));

            if (cfg) {
                const irregular = (cfg.total.max - cfg.total.min) > 1;
                if (irregular) {
                    texto += "\nATENÇÃO: o ciclo varia mais de 1 s entre rodadas. Um ciclo fixo vai\n" +
                        "desalinhar do jogo real com o passar do tempo.\n";
                }
                texto += "\nCole em CONFIG (rodadas.js):\n" + cfg.texto + "\n";
            } else {
                texto += "\nFaltam marcas para gerar a configuração (1 → 2 → 3, repetido).\n";
            }
            saida.textContent = texto;
        }

        painel.querySelector('[data-acao="desfazer"]').addEventListener("click", () => { marcas.pop(); salvar(); desenhar(); });
        painel.querySelector('[data-acao="limpar"]').addEventListener("click", () => { marcas = []; salvar(); desenhar(); });
        painel.querySelector('[data-acao="copiar"]').addEventListener("click", async () => {
            const cfg = gerarConfiguracao(marcas);
            if (!cfg) return;
            try { await navigator.clipboard.writeText(cfg.texto); } catch { /* seleção manual */ }
        });

        function atualizarRelogio() {
            const t = controle.servidorAgora();
            const e = controle.estado();
            relogio.textContent = t === null
                ? "Sincronizando horário..."
                : "Horário UTC sincronizado: " + new Date(t).toISOString().slice(11, 23) + "  ·  sync: " + e.sync;
        }

        setInterval(atualizarRelogio, 100);
        atualizarRelogio();
        desenhar();
        return painel;
    }

    /* ======================================================================
       INICIALIZAÇÃO NO NAVEGADOR
    ====================================================================== */

    function iniciarNoNavegador() {
        const deps = {
            perfNow: () => performance.now(),
            dateNow: () => Date.now(),
            buscar: (url, opcoes) => fetch(url, opcoes),
            dormir: ms => new Promise(r => setTimeout(r, ms)),
            agendar: (fn, ms) => setTimeout(fn, ms),
            cancelar: id => clearTimeout(id)
        };

        const modoCalibracao = global.GOPLAY_CALIBRAR === true ||
            new URLSearchParams(location.search).get("calibrar") === "1";
        const cfgEfetiva = modoCalibracao
            ? Object.assign({}, CONFIG, { calibrado: false })   // na calibração, nunca bloqueia
            : CONFIG;

        if (CONFIG.calibrado && !cicloValido(CONFIG)) {
            console.error("[GO PLAY · rodadas] CONFIG.calibrado = true, mas ancoraUtcMs/tempos são inválidos. Módulo inativo.");
        } else if (!CONFIG.calibrado && !modoCalibracao) {
            console.warn("[GO PLAY · rodadas] Ciclo não calibrado: nenhum bloqueio será aplicado. Abra a página com ?calibrar=1 para medir o ciclo.");
        }
        console.info("[GO PLAY · rodadas] Sem leitura do resultado do jogo (iframe de outro domínio): a rodada segue o ciclo temporal configurado.");

        let indicador = null;
        let controle;

        function aoMudar(e, mudouFase) {
            if (!indicador) return;

            if (e.modo === "ATIVO") {
                indicador.hidden = false;
                atualizarIndicador(indicador, e);
            }

            if (mudouFase) {
                marcarBotaoCerteira(e.liberado);
                if (typeof global.updateAnalysisAccess === "function") global.updateAnalysisAccess();
                global.dispatchEvent(new CustomEvent("goplay:rodada", { detail: e }));
            }
        }

        controle = criarControle(cfgEfetiva, deps, aoMudar);

        global.GOPlayRounds = {
            podeOperar: () => controle.podeOperar(),
            estado: () => controle.estado(),
            servidorAgora: () => controle.servidorAgora(),
            config: CONFIG
        };

        function montarTudo() {
            indicador = montarIndicador();
            protegerCerteira(controle, indicador);
            controle.iniciar();

            if (modoCalibracao) {
                // Na calibração só o relógio precisa estar sincronizado.
                controle.sincronizar(true);
                indicador.insertAdjacentElement("afterend", montarCalibracao(controle));
            }

            document.addEventListener("visibilitychange", () => {
                if (!document.hidden) controle.ressincronizarSeFalhou();
            });
            window.addEventListener("online", () => controle.ressincronizarSeFalhou());
        }

        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montarTudo);
        else montarTudo();
    }

    /* ======================================================================
       EXPORTAÇÃO
    ====================================================================== */

    const interno = {
        CONFIG, FASES, calcularFase, combinarFontes, medirFonte, criarControle,
        parseIsoUtc, analisarMarcas, gerarConfiguracao, descreverEstado, cicloValido, mediana
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = interno;                       // testes em Node
    } else if (typeof window !== "undefined") {
        global.GOPlayRoundsInterno = interno;
        iniciarNoNavegador();
    }

})(typeof window !== "undefined" ? window : globalThis);
