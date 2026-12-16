"use strict";

/* Testes do controle de rodadas — rode com:  node rodadas.test.js
   Usa TEMPO VIRTUAL: um "mundo" simulado avança em passos, cada aparelho tem
   seu próprio performance.now(), seu próprio Date.now() (com erro) e sua latência. */

const R = require("./rodadas.js");

const resultados = [];
let falhas = 0;

function teste(nome, ok, detalhe) {
    resultados.push({ nome, ok, detalhe: detalhe || "" });
    if (!ok) falhas++;
}

const fluxo = () => new Promise(r => setImmediate(r));
async function esvaziar() { for (let i = 0; i < 6; i++) await fluxo(); }

/* ---------------------------- mundo virtual ---------------------------- */

class Mundo {
    constructor(inicioUtc) {
        this.t = inicioUtc;       // horário UTC verdadeiro (ms)
        this.fila = [];
        this.seq = 0;
    }
    agendar(fn, ms) {
        const id = ++this.seq;
        this.fila.push({ quando: this.t + Math.max(0, ms), id, fn });
        return id;
    }
    cancelar(id) { this.fila = this.fila.filter(e => e.id !== id); }
    dormir(ms) { return new Promise(r => this.agendar(r, ms)); }
    async avancar(ms) {
        const fim = this.t + ms;
        for (;;) {
            await esvaziar();
            this.fila.sort((a, b) => a.quando - b.quando || a.id - b.id);
            if (!this.fila.length || this.fila[0].quando > fim) break;
            const e = this.fila.shift();
            this.t = Math.max(this.t, e.quando);
            e.fn();
        }
        this.t = fim;
        await esvaziar();
    }
}

const ISO = ms => new Date(ms).toISOString();

/* Servidores de horário simulados. `modo` por fonte: "ok" | "off" | {desvioMs} */
function criarRede(mundo) {
    return {
        origem: "ok", worldtimeapi: "ok", "timeapi.io": "ok",
        chamadas: 0
    };
}

function criarAparelho(mundo, rede, opcoes = {}) {
    const o = Object.assign({ latenciaMs: 60, skewDate: 0 }, opcoes);
    const perfOrigem = mundo.t - (opcoes.perfIdadeMs !== undefined ? opcoes.perfIdadeMs : 5000 + Math.random() * 90000);
    const ap = {
        perfPausa: 0,                         // ms que o performance.now() "perdeu" (aba congelada)
        skewDate: o.skewDate,
        perfNow: () => mundo.t - perfOrigem - ap.perfPausa,
        dateNow: () => mundo.t + ap.skewDate,
        dormir: ms => mundo.dormir(ms),
        agendar: (fn, ms) => mundo.agendar(fn, ms),
        cancelar: id => mundo.cancelar(id),
        buscar: async url => {
            rede.chamadas++;
            const nome = url.includes("manifest") ? "origem" : url.includes("worldtimeapi") ? "worldtimeapi" : "timeapi.io";
            const modo = rede[nome];
            const lat = o.latenciaMs * (0.8 + Math.random() * 0.4);
            await mundo.dormir(lat);
            const meio = mundo.t;                 // o servidor lê o relógio aqui
            await mundo.dormir(lat);
            if (modo === "off") throw new Error("sem conexão");
            const desvio = typeof modo === "object" ? modo.desvioMs : 0;
            const horario = meio + desvio;
            if (nome === "origem") {
                return { ok: true, headers: { get: k => (k.toLowerCase() === "date" ? new Date(Math.floor(horario / 1000) * 1000).toUTCString() : null) } };
            }
            const iso = ISO(horario);
            const corpo = nome === "worldtimeapi"
                ? { utc_datetime: iso.replace("Z", "123+00:00") }
                : { dateTime: iso.replace("Z", "0000") };
            return { ok: true, json: async () => corpo, headers: { get: () => null } };
        }
    };
    return ap;
}

const T0 = Date.UTC(2026, 11, 16, 15, 0, 0, 0);
const CFG = Object.assign({}, R.CONFIG, {
    calibrado: true,
    ancoraUtcMs: T0 - 7 * 33000 - 12345,   // abertura em algum ciclo anterior (qualquer múltiplo de 33 s)
    preparacaoS: 10, operacaoS: 20, encerramentoS: 3
});
const TOTAL = 33000;
const posNoCiclo = ms => (((ms - CFG.ancoraUtcMs) % TOTAL) + TOTAL) % TOTAL;

function novoControle(mundo, aparelho, cfg = CFG, eventos = null) {
    const ctl = R.criarControle(cfg, aparelho, (e, mudou) => {
        if (eventos && mudou) eventos.push({ t: mundo.t, fase: e.fase, sync: e.sync, liberado: e.liberado });
    });
    ctl.iniciar();
    return ctl;
}

/* Espera o mundo chegar numa posição específica do ciclo (ms desde a abertura). */
async function irParaPosicao(mundo, alvoMs) {
    const falta = ((alvoMs - posNoCiclo(mundo.t)) % TOTAL + TOTAL) % TOTAL;
    await mundo.avancar(falta);
}

/* ------------------------------- testes -------------------------------- */

(async () => {

    /* 0. Máquina de estados pura: limites exatos */
    {
        const c = { ancoraUtcMs: 1000000, preparacaoS: 10, operacaoS: 20, encerramentoS: 3, ajusteMs: 0 };
        const f = ms => R.calcularFase(1000000 + ms, c).fase;
        const ok =
            f(0) === "ABERTA" && f(19999) === "ABERTA" && f(20000) === "ENCERRADA" &&
            f(22999) === "ENCERRADA" && f(23000) === "AGUARDANDO" && f(32999) === "AGUARDANDO" &&
            f(33000) === "ABERTA" && f(-1) === "AGUARDANDO" && f(33000 * 1000 + 5) === "ABERTA";
        teste("Máquina de estados: fronteiras exatas (inclui ciclos futuros e antes da âncora)", ok);
        const r = R.calcularFase(1000000 + 5000, c);
        teste("Contagem restante calculada do timestamp absoluto (5 s → faltam 15 s)", r.restanteMs === 15000);
    }

    /* 1. Precisão da sincronização com relógio local MUITO errado */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        const ap = criarAparelho(mundo, rede, { skewDate: -400 * 86400000, latenciaMs: 80 });
        const ctl = novoControle(mundo, ap);
        await mundo.avancar(4000);
        const erro = ctl.servidorAgora() - mundo.t;
        teste("Relógio do aparelho 400 dias atrasado: sincroniza e erra pouco", ctl.estado().sync === "OK" && Math.abs(erro) < 400,
            `erro = ${erro.toFixed(0)} ms`);
        ctl.parar();
    }

    /* 2. Dois aparelhos diferentes: mesmo estado e mesma contagem durante 3 ciclos */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        const a = criarAparelho(mundo, rede, { skewDate: +5 * 3600000, latenciaMs: 40 });
        const ca = novoControle(mundo, a);
        await mundo.avancar(3700);                       // B entra depois, com outro relógio e outra latência
        const b = criarAparelho(mundo, rede, { skewDate: -2 * 86400000, latenciaMs: 190 });
        const cb = novoControle(mundo, b);
        await mundo.avancar(5000);

        let amostras = 0, difFase = 0, maxDif = 0, difForaDaFronteira = 0;
        for (let i = 0; i < 400; i++) {
            await mundo.avancar(250);
            const ea = ca.estado(), eb = cb.estado();
            amostras++;
            if (ea.fase !== eb.fase) {
                difFase++;
                // só é aceitável se estiver a menos de 0,6 s de uma fronteira de fase
                const p = posNoCiclo(mundo.t);
                const perto = [0, 20000, 23000, 33000].some(x => Math.abs(p - x) < 600);
                if (!perto) difForaDaFronteira++;
            } else {
                maxDif = Math.max(maxDif, Math.abs(ea.restanteMs - eb.restanteMs));
            }
        }
        teste("Dois aparelhos (relógios e latências diferentes): fases iguais exceto a menos de 0,6 s da fronteira",
            difForaDaFronteira === 0, `${amostras} amostras, ${difFase} discordâncias (todas junto à fronteira: ${difForaDaFronteira === 0})`);
        teste("Dois aparelhos: contagem regressiva difere menos de 0,6 s", maxDif < 600, `maior diferença = ${maxDif.toFixed(0)} ms`);
        ca.parar(); cb.parar();
    }

    /* 3. Entra com a rodada fechada */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        await irParaPosicao(mundo, 27000);   // AGUARDANDO (preparação)
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        const antes = ctl.estado();
        teste("Entra com a rodada fechada: ANTES de sincronizar já está bloqueado", antes.liberado === false && antes.sync === "SINCRONIZANDO");
        await mundo.avancar(3000);
        const e = ctl.estado();
        teste("Entra com a rodada fechada: depois de sincronizar continua AGUARDANDO e bloqueado",
            e.sync === "OK" && e.fase === "AGUARDANDO" && e.liberado === false, `fase=${e.fase}`);
        ctl.parar();
    }

    /* 4. Entra com a rodada aberta + 5. atualiza a página no meio da contagem */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        await irParaPosicao(mundo, 4000);    // rodada aberta há 4 s
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        await mundo.avancar(3000);           // agora 7 s dentro da janela
        const e = ctl.estado();
        const esperado = 20000 - posNoCiclo(mundo.t);
        teste("Entra com a rodada aberta: libera e mostra o tempo restante correto",
            e.fase === "ABERTA" && e.liberado && Math.abs(e.restanteMs - esperado) < 400,
            `restante = ${(e.restanteMs / 1000).toFixed(2)} s (real ${(esperado / 1000).toFixed(2)} s)`);

        await mundo.avancar(4000);
        const antigo = ctl.estado();
        ctl.parar();
        const refresh = criarAparelho(mundo, rede, { perfIdadeMs: 10 });   // F5: página nova, perf.now zerado
        const novo = novoControle(mundo, refresh);
        const antesDeSync = novo.estado();
        await mundo.avancar(3000);
        const depois = novo.estado();
        const dif = Math.abs(depois.restanteMs - (antigo.restanteMs - 3000));
        teste("Atualizar a página (F5) durante a contagem: bloqueia até sincronizar e volta na MESMA contagem",
            antesDeSync.liberado === false && depois.fase === "ABERTA" && dif < 500, `diferença = ${dif.toFixed(0)} ms`);
        novo.parar();
    }

    /* 6. Relógio do celular alterado no meio do uso */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        await irParaPosicao(mundo, 2000);
        const ap = criarAparelho(mundo, rede);
        const eventos = [];
        const ctl = novoControle(mundo, ap, CFG, eventos);
        await mundo.avancar(4000);
        const antes = ctl.estado();
        ap.skewDate += 3 * 3600000;                  // usuário adianta o relógio em 3 h
        await mundo.avancar(1100);
        const durante = ctl.estado();
        await mundo.avancar(4000);
        const depois = ctl.estado();
        const esperado = 20000 - posNoCiclo(mundo.t);
        teste("Usuário muda a hora do celular: o estado NÃO acompanha o relógio local",
            Math.abs(depois.restanteMs - esperado) < 400 && depois.fase === "ABERTA", `restante ${(depois.restanteMs / 1000).toFixed(2)} s, esperado ${(esperado / 1000).toFixed(2)} s`);
        teste("Usuário muda a hora do celular: bloqueia durante a revalidação do horário",
            antes.liberado === true && durante.liberado === false && depois.liberado === true,
            `antes=${antes.liberado} durante=${durante.liberado} (${durante.sync}) depois=${depois.liberado}`);
        ctl.parar();
    }

    /* 7. Aba congelada / aparelho dormiu (performance.now parou, Date.now seguiu) */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        await irParaPosicao(mundo, 1000);
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        await mundo.avancar(4000);
        ap.perfPausa += 60000;                       // o monotônico "perdeu" 60 s
        await mundo.avancar(1100);
        const durante = ctl.estado();
        await mundo.avancar(4000);
        const depois = ctl.estado();
        const posReal = posNoCiclo(mundo.t);
        const faseReal = R.calcularFase(mundo.t, CFG).fase;
        teste("Aba congelada (relógio monotônico parou): detecta, bloqueia e recupera o estado real",
            durante.liberado === false && depois.sync === "OK" && depois.fase === faseReal,
            `real=${faseReal}, durante=${durante.sync}, depois=${depois.fase}`);
        ctl.parar();
    }

    /* 8. Falha na fonte de horário: nunca libera com horário não validado */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        rede.origem = rede.worldtimeapi = rede["timeapi.io"] = "off";
        await irParaPosicao(mundo, 3000);            // rodada ABERTA de verdade
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        let liberouIndevido = false;
        for (let i = 0; i < 60; i++) { await mundo.avancar(1000); if (ctl.podeOperar()) liberouIndevido = true; }
        const e = ctl.estado();
        teste("Todas as fontes de horário fora do ar: entradas permanecem bloqueadas (mesmo com a rodada realmente aberta)",
            !liberouIndevido && e.sync === "FALHA", `sync=${e.sync}, motivo="${e.motivo}"`);

        rede.origem = rede.worldtimeapi = "ok";      // conexão volta
        await mundo.avancar(35000);
        const r = ctl.estado();
        const faseReal = R.calcularFase(mundo.t, CFG).fase;
        teste("Conexão volta: recupera sozinho (tentativas automáticas) e passa a seguir o ciclo",
            r.sync === "OK" && r.fase === faseReal, `sync=${r.sync}, fase=${r.fase}`);
        ctl.parar();
    }

    /* 8b. Apenas uma fonte responde (minFontes = 2) */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        rede.worldtimeapi = rede["timeapi.io"] = "off";
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        await mundo.avancar(6000);
        const e = ctl.estado();
        teste("Só 1 fonte responde: não valida (exige 2 fontes concordando)", e.sync === "FALHA" && e.liberado === false, `motivo="${e.motivo}"`);
        ctl.parar();
    }

    /* 9. Uma fonte adulterada/atrasada é descartada pelas outras duas */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        rede.worldtimeapi = { desvioMs: 45000 };     // fonte 45 s adiantada
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap);
        await mundo.avancar(6000);
        const erro = ctl.servidorAgora() - mundo.t;
        teste("Fonte divergente (+45 s) é descartada; as outras duas prevalecem", ctl.estado().sync === "OK" && Math.abs(erro) < 400, `erro = ${erro.toFixed(0)} ms`);
        ctl.parar();

        const m2 = new Mundo(T0), r2 = criarRede(m2);
        r2["timeapi.io"] = "off"; r2.worldtimeapi = { desvioMs: 45000 };
        const c2 = novoControle(m2, criarAparelho(m2, r2));
        await m2.avancar(6000);
        teste("Só 2 fontes e elas divergem: não valida", c2.estado().sync === "FALHA", `motivo="${c2.estado().motivo}"`);
        c2.parar();
    }

    /* 10. Fim da janela e nova rodada, acompanhando as transições */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        await irParaPosicao(mundo, 25000);
        const ap = criarAparelho(mundo, rede);
        const eventos = [];
        const ctl = novoControle(mundo, ap, CFG, eventos);
        await mundo.avancar(2 * TOTAL + 5000);

        const trocas = eventos.filter(e => e.sync === "OK").map(e => ({ fase: e.fase, atraso: 0, t: e.t }));
        const fases = trocas.map(t => t.fase).join(" → ");
        teste("Sequência de estados ao longo de 2 ciclos: AGUARDANDO → ABERTA → ENCERRADA → AGUARDANDO → ABERTA...",
            /^AGUARDANDO → ABERTA → ENCERRADA → AGUARDANDO → ABERTA → ENCERRADA → AGUARDANDO/.test(fases), fases);

        // erro de cada troca em relação ao instante verdadeiro da fronteira
        const alvoPos = { ABERTA: 0, ENCERRADA: 20000, AGUARDANDO: 23000 };
        let pior = 0;
        trocas.forEach(tr => {
            const p = posNoCiclo(tr.t);
            const d = Math.min(Math.abs(p - alvoPos[tr.fase]), TOTAL - Math.abs(p - alvoPos[tr.fase]));
            if (tr.fase === "AGUARDANDO" && trocas.indexOf(tr) === 0) return; // 1ª leitura (entrada)
            pior = Math.max(pior, d);
        });
        teste("Tempo da operação termina: o bloqueio ocorre na hora certa (±0,6 s)", pior < 600, `pior atraso/adiantamento = ${pior.toFixed(0)} ms`);
        ctl.parar();
    }

    /* 11. Ciclo não calibrado: não interfere (e não faz requisições) */
    {
        const mundo = new Mundo(T0), rede = criarRede(mundo);
        const ap = criarAparelho(mundo, rede);
        const ctl = novoControle(mundo, ap, Object.assign({}, CFG, { calibrado: false }));
        await mundo.avancar(5000);
        teste("Não calibrado: módulo inativo, nada bloqueado, nenhuma requisição de rede",
            ctl.estado().modo === "INATIVO" && ctl.podeOperar() === true && rede.chamadas === 0);
        const inv = novoControle(mundo, criarAparelho(mundo, rede), Object.assign({}, CFG, { operacaoS: 0 }));
        teste("Configuração inválida (operação = 0): módulo inativo", inv.estado().modo === "INATIVO");
    }

    /* 12. Calibração: o cálculo recupera o ciclo real a partir de marcas com erro humano */
    {
        const marcas = [];
        let t = T0;
        const ruido = () => (Math.random() - 0.5) * 300;      // ±150 ms de reação
        for (let ciclo = 0; ciclo < 4; ciclo++) {
            marcas.push({ tipo: "prep", t: t + ruido() });
            marcas.push({ tipo: "open", t: t + 10000 + ruido() });
            marcas.push({ tipo: "close", t: t + 30000 + ruido() });
            t += 33000;
        }
        marcas.push({ tipo: "prep", t: t + ruido() });
        const g = R.gerarConfiguracao(marcas);
        const ok = g && Math.abs(g.op.med - 20) < 0.3 && Math.abs(g.enc.med - 3) < 0.3 && Math.abs(g.total.med - 33) < 0.3 && Math.abs(g.prep.med - 10) < 0.3;
        teste("Calibração: recupera preparação 10 s / operação 20 s / encerramento 3 s / ciclo 33 s (erro < 0,3 s)", !!ok,
            g ? `op=${g.op.med.toFixed(2)} enc=${g.enc.med.toFixed(2)} total=${g.total.med.toFixed(2)}` : "sem resultado");

        const marcasIrregulares = [];
        let u = T0;
        [31000, 36000, 33500, 38000].forEach(dur => {
            marcasIrregulares.push({ tipo: "prep", t: u }, { tipo: "open", t: u + 10000 }, { tipo: "close", t: u + 30000 });
            u += dur;
        });
        marcasIrregulares.push({ tipo: "prep", t: u });
        const gi = R.gerarConfiguracao(marcasIrregulares);
        teste("Calibração: detecta ciclo irregular (variação > 1 s) para o aviso ao operador", !!gi && (gi.total.max - gi.total.min) > 1,
            gi ? `ciclo entre ${gi.total.min.toFixed(1)} s e ${gi.total.max.toFixed(1)} s` : "");
    }

    /* 13. Leitura dos formatos de data das APIs */
    {
        teste("parseIsoUtc aceita microssegundos, 7 casas e sufixos",
            R.parseIsoUtc("2026-12-16T15:04:05.1234567") === Date.UTC(2026, 11, 16, 15, 4, 5, 123) &&
            R.parseIsoUtc("2026-12-16T15:04:05.987654+00:00") === Date.UTC(2026, 11, 16, 15, 4, 5, 987) &&
            R.parseIsoUtc("2026-12-16T15:04:05Z") === Date.UTC(2026, 11, 16, 15, 4, 5, 0) &&
            Number.isNaN(R.parseIsoUtc("lixo")));
    }

    /* ------------------------------ relatório ----------------------------- */
    const larg = Math.max(...resultados.map(r => r.nome.length));
    console.log("\nTESTES DO CONTROLE DE RODADAS\n" + "=".repeat(60));
    resultados.forEach(r => {
        console.log((r.ok ? "PASSOU " : "FALHOU ") + "· " + r.nome + (r.detalhe ? "\n          ↳ " + r.detalhe : ""));
    });
    console.log("=".repeat(60));
    console.log(`${resultados.length - falhas}/${resultados.length} testes passaram.`);
    process.exit(falhas ? 1 : 0);
})();
