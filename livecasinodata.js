(() => {
    "use strict";

    const API_V1 = "https://livecasinodata.com/api/v1";
    const API_ROOT = "https://livecasinodata.com/api";
    const GAME_SLUG = "mega-sic-bac";
    const CACHE_PREFIX = "goplay_livecasinodata_v1_";
    const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
    const MANUAL_COOLDOWN_MS = 15 * 1000;
    const REQUEST_TIMEOUT_MS = 10 * 1000;

    const endpoints = [
        { key: "games", label: "GET /api/v1/games", url: `${API_V1}/games`, role: "core" },
        { key: "window7", label: "GET /games?window=7d", url: `${API_V1}/games?window=7d`, role: "window" },
        { key: "window30", label: "GET /games?window=30d", url: `${API_V1}/games?window=30d`, role: "window" },
        { key: "window90", label: "GET /games?window=90d", url: `${API_V1}/games?window=90d`, role: "window" },
        { key: "game", label: "GET /games/mega-sic-bac", url: `${API_V1}/games/${GAME_SLUG}`, role: "core" },
        { key: "stats", label: "GET /api/v1/stats", url: `${API_V1}/stats`, role: "core" },
        { key: "fairness", label: "GET /api/v1/fairness", url: `${API_V1}/fairness`, role: "core" },
        { key: "datasetV1", label: "GET /api/v1/dataset?window=30d&format=json", url: `${API_V1}/dataset?window=30d&format=json`, role: "discovery" },
        { key: "dataset", label: "GET /api/dataset?window=30d&format=json (documentado)", url: `${API_ROOT}/dataset?window=30d&format=json`, role: "core" }
    ];

    const elements = {
        status: document.getElementById("lcdApiStatus"),
        refresh: document.getElementById("lcdRefresh"),
        gameCount: document.getElementById("lcdGameCount"),
        roundCount: document.getElementById("lcdRoundCount"),
        latency: document.getElementById("lcdLatency"),
        dataAsOf: document.getElementById("lcdDataAsOf"),
        gameMeta: document.getElementById("lcdGameMeta"),
        statsBody: document.getElementById("lcdStatsBody"),
        segments: document.getElementById("lcdSegments"),
        platformStats: document.getElementById("lcdPlatformStats"),
        endpointList: document.getElementById("lcdEndpointList"),
        lastChecked: document.getElementById("lcdLastChecked")
    };

    if (!elements.status || !elements.refresh || !elements.endpointList) return;

    const inFlightByUrl = new Map();
    let activeRefresh = null;
    let lastManualAttempt = 0;
    let cooldownTimer = null;

    const formatNumber = (value, maximumFractionDigits = 2) => {
        if (typeof value !== "number" || !Number.isFinite(value)) return "Não informado pela API";
        return new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(value);
    };

    const formatPercent = value => typeof value === "number" && Number.isFinite(value)
        ? `${formatNumber(value)}%`
        : "Não informado pela API";

    const formatDate = value => {
        if (!value) return "Não informado pela API";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        return new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
            timeZone: "America/Sao_Paulo"
        }).format(date);
    };

    const escapeText = value => String(value ?? "");

    function readCache(key) {
        try {
            const value = localStorage.getItem(CACHE_PREFIX + key);
            if (!value) return null;
            const parsed = JSON.parse(value);
            return parsed && parsed.data ? parsed : null;
        } catch (error) {
            console.warn("LiveCasinoData: não foi possível ler o cache local.", error);
            return null;
        }
    }

    function writeCache(key, data) {
        try {
            localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, savedAt: Date.now() }));
        } catch (error) {
            console.warn("LiveCasinoData: não foi possível salvar o cache local.", error);
        }
    }

    async function requestJson(endpoint) {
        if (inFlightByUrl.has(endpoint.url)) return inFlightByUrl.get(endpoint.url);

        const request = (async () => {
            const controller = new AbortController();
            const startedAt = performance.now();
            let timeoutId;
            try {
                timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
                const response = await fetch(endpoint.url, {
                    method: "GET",
                    mode: "cors",
                    headers: { Accept: "application/json" },
                    cache: "no-store",
                    signal: controller.signal
                });
                const body = await response.text();
                const elapsedMs = Math.round(performance.now() - startedAt);
                let data;
                try {
                    data = JSON.parse(body);
                } catch (error) {
                    return {
                        key: endpoint.key, label: endpoint.label, url: endpoint.url,
                        ok: false, status: response.status, elapsedMs, bytes: new TextEncoder().encode(body).length,
                        error: `Resposta não é JSON válido: ${error.message}`,
                        detail: body.slice(0, 240)
                    };
                }
                const bytes = new TextEncoder().encode(body).length;
                if (!response.ok) {
                    return {
                        key: endpoint.key, label: endpoint.label, url: endpoint.url,
                        ok: false, status: response.status, elapsedMs, bytes,
                        error: `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`,
                        detail: body.slice(0, 240)
                    };
                }
                writeCache(endpoint.key, data);
                return {
                    key: endpoint.key, label: endpoint.label, url: endpoint.url,
                    ok: true, status: response.status, elapsedMs, bytes, data,
                    rateLimit: response.headers.get("X-RateLimit-Limit"),
                    rateWindow: response.headers.get("X-RateLimit-Window")
                };
            } catch (error) {
                const elapsedMs = Math.round(performance.now() - startedAt);
                const isCorsOrNetwork = error instanceof TypeError;
                return {
                    key: endpoint.key, label: endpoint.label, url: endpoint.url,
                    ok: false, status: null, elapsedMs,
                    error: error.name === "AbortError"
                        ? `Tempo limite excedido (${REQUEST_TIMEOUT_MS / 1000}s)`
                        : isCorsOrNetwork
                            ? "Falha Fetch: CORS, rede ou bloqueio do host (status HTTP não legível no navegador)"
                            : `${error.name}: ${error.message}`,
                    detail: isCorsOrNetwork ? "O navegador não permitiu ler a resposta cross-origin." : error.message
                };
            } finally {
                clearTimeout(timeoutId);
            }
        })();

        inFlightByUrl.set(endpoint.url, request);
        try {
            return await request;
        } finally {
            inFlightByUrl.delete(endpoint.url);
        }
    }

    function cacheResult(endpoint) {
        const cached = readCache(endpoint.key);
        if (!cached) return null;
        return {
            key: endpoint.key, label: endpoint.label, url: endpoint.url,
            ok: true, cached: true, savedAt: cached.savedAt, data: cached.data
        };
    }

    function valueOrNA(value, formatter = formatNumber) {
        return value === null || value === undefined ? "Não informado pela API" : formatter(value);
    }

    function statRows(game) {
        const stats = game?.stats || {};
        const fields = [
            ["Total de rodadas", "total_rounds", value => formatNumber(value, 0)],
            ["Taxa de bônus", "bonus_rate_pct", formatPercent],
            ["Multiplicador médio", "avg_multiplier", value => `${formatNumber(value)}×`],
            ["Multiplicador máximo", "max_multiplier", value => `${formatNumber(value)}×`],
            ["LCFI · score", "lcfi_score", value => formatNumber(value, 0)],
            ["LCFI · classificação", "lcfi_grade", value => escapeText(value)],
            ["LCFI · status", "lcfi_status", value => escapeText(value)],
            ["Desvio da taxa de bônus", "bonus_deviation_pct", formatPercent]
        ];

        elements.statsBody.replaceChildren();
        for (const [label, key, formatter] of fields) {
            const row = document.createElement("tr");
            const heading = document.createElement("td");
            heading.textContent = label;
            row.append(heading);
            for (const windowKey of ["d7", "d30", "d90"]) {
                const cell = document.createElement("td");
                const value = stats[windowKey]?.[key];
                cell.textContent = valueOrNA(value, formatter);
                row.append(cell);
            }
            elements.statsBody.append(row);
        }
    }

    function renderGame(game, fairnessEntry, isStale, fairnessIsStale) {
        if (!game) {
            elements.gameMeta.textContent = "Mega Sic Bac não foi encontrado nos dados disponíveis. Nenhum resultado foi presumido.";
            elements.statsBody.replaceChildren();
            const row = document.createElement("tr");
            const cell = document.createElement("td");
            cell.colSpan = 4;
            cell.textContent = "Estatísticas indisponíveis: a API não retornou o jogo.";
            row.append(cell);
            elements.statsBody.append(row);
            elements.segments.replaceChildren();
            const empty = document.createElement("p");
            empty.className = "lcd-muted";
            empty.textContent = "Distribuição indisponível.";
            elements.segments.append(empty);
            return;
        }

        const parts = [
            `Jogo: ${game.name || "Mega Sic Bac"}`,
            `Slug: ${game.slug || GAME_SLUG}`,
            `Provedor: ${game.provider || "Não informado pela API"}`,
            `Categoria: ${game.category || "Não informada pela API"}`,
            `RTP teórico: ${valueOrNA(game.theoretical_rtp_pct, formatPercent)}`,
            `Taxa de bônus teórica: ${valueOrNA(game.theoretical_bonus_rate_pct, formatPercent)}`,
            `Fonte do RTP: ${game.rtp_source || "Não informada pela API"}`,
            `Segmentos teóricos: ${Array.isArray(game.theoretical_segments) ? JSON.stringify(game.theoretical_segments) : "Não informados pela API"}`,
            `Observações: ${game.notes ? (typeof game.notes === "string" ? game.notes : JSON.stringify(game.notes)) : "Não informadas pela API"}`
        ];
        if (fairnessEntry) {
            parts.push(
                `Confiança dos dados: ${valueOrNA(fairnessEntry.data_confidence_pct, formatPercent)}`,
                `Bônus observado (fairness): ${valueOrNA(fairnessEntry.observed_bonus_rate_pct, formatPercent)}`,
                `Bônus teórico (fairness): ${valueOrNA(fairnessEntry.theoretical_bonus_rate_pct, formatPercent)}`,
                `Desvio de bônus (fairness): ${valueOrNA(fairnessEntry.bonus_deviation_pct, formatPercent)}`,
                `Rodadas · 30 dias (fairness): ${valueOrNA(fairnessEntry.total_rounds_30d, value => formatNumber(value, 0))}`,
                `LCFI fairness: ${valueOrNA(fairnessEntry.lcfi_score, value => formatNumber(value, 0))} · ${fairnessEntry.lcfi_grade || "classificação não informada"} · ${fairnessEntry.lcfi_status || "status não informado"}`
            );
        }
        if (isStale) parts.push("DADOS EM CACHE — podem estar desatualizados; não são dados ao vivo.");
        if (fairnessIsStale) parts.push("Campos LCFI/fairness em cache — não são dados ao vivo.");
        elements.gameMeta.textContent = "";
        const summary = document.createElement("strong");
        summary.textContent = parts.join(" · ");
        elements.gameMeta.append(summary);

        statRows(game);
        renderSegments(game.segment_distribution_30d, isStale);
    }

    function renderSegments(segments, isStale) {
        elements.segments.replaceChildren();
        if (!Array.isArray(segments) || segments.length === 0) {
            const empty = document.createElement("p");
            empty.className = "lcd-muted";
            empty.textContent = isStale
                ? "Distribuição não está disponível no último cache salvo."
                : "A API não forneceu a distribuição agregada nesta resposta.";
            elements.segments.append(empty);
            return;
        }

        for (const segment of segments) {
            const row = document.createElement("div");
            row.className = "lcd-segment";
            const name = document.createElement("span");
            name.textContent = segment.result ?? "Categoria não informada";
            const bar = document.createElement("span");
            bar.className = "lcd-segment__bar";
            const fill = document.createElement("i");
            fill.style.width = `${Math.max(0, Math.min(100, Number(segment.pct) || 0))}%`;
            bar.append(fill);
            const amount = document.createElement("span");
            amount.className = "lcd-segment__value";
            amount.textContent = `${formatNumber(segment.count, 0)} · ${formatPercent(segment.pct)}`;
            row.append(name, bar, amount);
            elements.segments.append(row);
        }
        if (isStale) {
            const note = document.createElement("p");
            note.className = "lcd-note";
            note.textContent = "Distribuição exibida do cache local, não da consulta atual.";
            elements.segments.append(note);
        }
    }

    function addPlatformRow(list, label, value) {
        const row = document.createElement("div");
        row.className = "lcd-platform-row";
        const name = document.createElement("span");
        name.textContent = label;
        const amount = document.createElement("strong");
        amount.textContent = value;
        row.append(name, amount);
        list.append(row);
    }

    function renderPlatform(statsData, fairnessData, isStale, fairnessIsStale) {
        elements.platformStats.replaceChildren();
        const list = document.createElement("div");
        list.className = "lcd-platform-list";
        const platform = statsData?.platform || {};
        const windows = statsData?.windows || {};
        const d30 = windows.d30 || {};
        const d90 = windows.d90 || {};
        const platformFairness = fairnessData || {};
        addPlatformRow(list, "Rodadas acumuladas", valueOrNA(platform.total_rounds_all_time, value => formatNumber(value, 0)));
        addPlatformRow(list, "Jogos monitorados", valueOrNA(platform.total_games_tracked, value => formatNumber(value, 0)));
        addPlatformRow(list, "Dados desde", platform.data_since || "Não informado pela API");
        addPlatformRow(list, "Rodadas · 30 dias", valueOrNA(d30.total_rounds, value => formatNumber(value, 0)));
        addPlatformRow(list, "Jogos ativos · 30 dias", valueOrNA(d30.active_games, value => formatNumber(value, 0)));
        addPlatformRow(list, "Bônus médio da plataforma · 30 dias", valueOrNA(d30.platform_avg_bonus_rate_pct, formatPercent));
        addPlatformRow(list, "Multiplicador médio · 30 dias", valueOrNA(d30.platform_avg_multiplier, value => `${formatNumber(value)}×`));
        addPlatformRow(list, "Multiplicador máximo · 30 dias", valueOrNA(d30.platform_max_multiplier, value => `${formatNumber(value)}×`));
        addPlatformRow(list, "Rodadas · 90 dias", valueOrNA(d90.total_rounds, value => formatNumber(value, 0)));
        addPlatformRow(list, "Jogos ativos · 90 dias", valueOrNA(d90.active_games, value => formatNumber(value, 0)));
        addPlatformRow(list, "Bônus médio da plataforma · 90 dias", valueOrNA(d90.platform_avg_bonus_rate_pct, formatPercent));
        addPlatformRow(list, "Multiplicador médio · 90 dias", valueOrNA(d90.platform_avg_multiplier, value => `${formatNumber(value)}×`));
        addPlatformRow(list, "Multiplicador máximo · 90 dias", valueOrNA(d90.platform_max_multiplier, value => `${formatNumber(value)}×`));
        addPlatformRow(list, "Jogos no relatório fairness", valueOrNA(platformFairness.total_games, value => formatNumber(value, 0)));
        addPlatformRow(list, "Jogos com LCFI calculado", valueOrNA(platformFairness.scored_games, value => formatNumber(value, 0)));
        addPlatformRow(list, "LCFI médio da plataforma", valueOrNA(platformFairness.platform_lcfi, value => formatNumber(value, 0)));
        addPlatformRow(list, "Classificação LCFI da plataforma", platformFairness.platform_lcfi_grade || "Não informada pela API");
        if (isStale || fairnessIsStale) {
            const note = document.createElement("p");
            note.className = "lcd-note";
            note.textContent = [
                isStale ? "Métricas de plataforma (/stats) em cache local, não são ao vivo." : "",
                fairnessIsStale ? "Métricas LCFI (/fairness) em cache local, não são ao vivo." : ""
            ].filter(Boolean).join(" ");
            elements.platformStats.append(list, note);
        } else {
            elements.platformStats.append(list);
        }
    }

    function endpointNote(result) {
        if (!result) return "Aguardando teste.";
        if (result.key === "datasetV1" && !result.ok) {
            return `Essa rota não está na documentação; ela aponta para /api/dataset. ${result.error || ""}`.trim();
        }
        if (!result.ok) {
            const cached = cacheResult(endpoints.find(endpoint => endpoint.key === result.key));
            return `${result.error}${result.detail ? ` — ${result.detail}` : ""}${cached ? ` · Painel usa cache local de ${formatDate(cached.savedAt)}, não dado ao vivo.` : ""}`;
        }
        if (result.cached) return `Cache local salvo em ${formatDate(result.savedAt)}; não é dado ao vivo.`;
        if (result.key.startsWith("window")) {
            const game = result.data?.games?.find(item => item.slug === GAME_SLUG);
            if (game && (!game.stats || Object.keys(game.stats).length === 0)) {
                return "HTTP 200, 56 jogos; Mega Sic Bac listado, mas stats veio vazio nesta consulta filtrada.";
            }
        }
        if (result.key === "games") return `${formatNumber(result.data?.meta?.total_games, 0)} jogos; JSON válido.`;
        if (result.key === "game") return "JSON válido; detalhe e distribuição agregada consultados.";
        if (result.key === "stats") return "JSON válido; métricas agregadas da plataforma.";
        if (result.key === "fairness") return "JSON válido; índice agregado e dados de confiança.";
        if (result.key === "datasetV1") return "A documentação oficial publica este recurso em /api/dataset, fora de /api/v1.";
        if (result.key === "dataset") return `${formatNumber(result.data?.meta?.total_rows, 0)} linhas agregadas; granularidade: ${result.data?.meta?.granularity || "—"}.`;
        return "HTTP 200; JSON válido.";
    }

    function renderEndpointList(results) {
        elements.endpointList.replaceChildren();
        for (const endpoint of endpoints) {
            const result = results.find(item => item.key === endpoint.key);
            const row = document.createElement("div");
            row.className = "lcd-endpoint";
            const code = document.createElement("code");
            code.textContent = endpoint.label;
            const status = document.createElement("span");
            status.className = "lcd-endpoint__status";
            if (!result) {
                status.classList.add("lcd-endpoint__status--warn");
                status.textContent = "PENDENTE";
            } else if (!result.ok) {
                status.classList.add("lcd-endpoint__status--fail");
                status.textContent = `${result.status ? `HTTP ${result.status}` : "FALHA"}${cacheResult(endpoint) ? " · CACHE" : ""}`;
            } else if (result.key.startsWith("window") && result.data?.games?.find(game => game.slug === GAME_SLUG)?.stats && Object.keys(result.data.games.find(game => game.slug === GAME_SLUG).stats).length === 0) {
                status.classList.add("lcd-endpoint__status--warn");
                status.textContent = `HTTP ${result.status} · VAZIO`;
            } else if (result.cached) {
                status.classList.add("lcd-endpoint__status--warn");
                status.textContent = "CACHE · NÃO AO VIVO";
            } else {
                status.textContent = `HTTP ${result.status}`;
            }
            const timing = document.createElement("span");
            timing.className = "lcd-endpoint__detail";
            timing.textContent = result?.elapsedMs !== undefined ? `${result.elapsedMs} ms${result.bytes ? ` · ${formatNumber(result.bytes, 0)} bytes` : ""}` : "—";
            const detail = document.createElement("span");
            detail.className = "lcd-endpoint__detail";
            detail.textContent = endpointNote(result);
            row.append(code, status, timing, detail);
            elements.endpointList.append(row);
        }
    }

    function findGame(results, key) {
        const result = results.find(item => item.key === key && item.ok);
        if (!result) return null;
        return result.data?.game || result.data?.games?.find(game => game.slug === GAME_SLUG) || null;
    }

    function updateDashboard(results, isStale = false) {
        renderEndpointList(results);

        // A consulta atual continua sendo a fonte do diagnóstico; o cache só substitui
        // os dados do painel para o endpoint que falhou, mantendo a origem identificável.
        const displayResults = results.map(result => {
            if (result.ok) return result;
            const endpoint = endpoints.find(item => item.key === result.key);
            const cached = endpoint ? cacheResult(endpoint) : null;
            return cached ? {
                ...cached,
                staleFallback: true,
                liveFailure: result,
                elapsedMs: result.elapsedMs,
                checkedAt: result.checkedAt
            } : result;
        });

        const gamesResult = displayResults.find(item => item.key === "games" && item.ok);
        const detailResult = displayResults.find(item => item.key === "game" && item.ok);
        const statsResult = displayResults.find(item => item.key === "stats" && item.ok);
        const fairnessResult = displayResults.find(item => item.key === "fairness" && item.ok);
        const datasetResult = displayResults.find(item => item.key === "dataset" && item.ok);
        const fairnessGame = fairnessResult?.data?.games?.find(game => game.slug === GAME_SLUG);
        const game = findGame(displayResults, "game") || findGame(displayResults, "games");
        const hasFallback = displayResults.some(item => item.staleFallback || item.cached);

        if (elements.gameCount) {
            const count = gamesResult?.data?.meta?.total_games;
            elements.gameCount.textContent = `${valueOrNA(count, value => formatNumber(value, 0))}${gamesResult?.cached ? " · CACHE" : ""}`;
        }
        const platform30 = statsResult?.data?.windows?.d30;
        if (elements.roundCount) {
            elements.roundCount.textContent = `${valueOrNA(platform30?.total_rounds, value => formatNumber(value, 0))}${statsResult?.cached ? " · CACHE" : ""}`;
        }
        const responseTimes = results.filter(item => item.ok && item.elapsedMs !== undefined).map(item => item.elapsedMs);
        if (elements.latency) {
            elements.latency.textContent = responseTimes.length
                ? `${formatNumber(Math.round(responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length), 0)} ms média`
                : "Não disponível";
        }
        const dataAsOf = statsResult?.data?.meta?.data_as_of || statsResult?.data?.meta?.generated_at || gamesResult?.data?.meta?.generated_at;
        if (elements.dataAsOf) elements.dataAsOf.textContent = `${dataAsOf ? formatDate(dataAsOf) : "Não informado pela API"}${statsResult?.cached || gamesResult?.cached ? " · CACHE" : ""}`;

        renderGame(
            game,
            fairnessGame,
            isStale || Boolean(detailResult?.cached || (!detailResult && gamesResult?.cached)),
            Boolean(fairnessResult?.cached)
        );
        renderPlatform(
            statsResult?.data,
            fairnessResult?.data,
            isStale || Boolean(statsResult?.cached),
            Boolean(fairnessResult?.cached)
        );

        const liveCore = ["games", "game", "stats", "fairness", "dataset"].map(key => results.find(item => item.key === key));
        const coreOkay = liveCore.every(item => item?.ok);
        const anyCore = results.some(item => item.ok && endpoints.find(endpoint => endpoint.key === item.key)?.role === "core");
        elements.status.classList.remove("lcd-status--online", "lcd-status--offline", "lcd-status--partial", "lcd-status--checking");
        if (isStale) {
            elements.status.classList.add("lcd-status--offline");
            elements.status.textContent = anyCore ? "OFFLINE · EXIBINDO CACHE" : "OFFLINE · SEM CACHE";
        } else if (coreOkay) {
            elements.status.classList.add(hasFallback ? "lcd-status--partial" : "lcd-status--online");
            elements.status.textContent = hasFallback ? "API ONLINE · CACHE PARCIAL" : "API ONLINE";
        } else if (anyCore) {
            elements.status.classList.add("lcd-status--partial");
            elements.status.textContent = hasFallback ? "API PARCIAL · CACHE NAS FALHAS" : "API ONLINE · PARCIAL";
        } else {
            elements.status.classList.add("lcd-status--offline");
            elements.status.textContent = hasFallback ? "OFFLINE · EXIBINDO CACHE" : "OFFLINE · SEM CACHE";
        }

        if (elements.lastChecked) {
            const timestamp = results.find(item => item.ok && item.checkedAt)?.checkedAt;
            elements.lastChecked.textContent = isStale
                ? `Cache local salvo em ${formatDate(results.find(item => item.savedAt)?.savedAt)} (desatualizado).`
                : `Última consulta: ${formatDate(timestamp || Date.now())}${dataAsOf ? ` · dados da API: ${formatDate(dataAsOf)}` : ""}`;
        }

        // Identifica que a API retornou estatísticas agregadas, e não amostras individuais.
        const granularity = datasetResult?.data?.meta?.granularity;
        const datasetHasRounds = Array.isArray(datasetResult?.data?.data) && datasetResult.data.data.some(row => "round_id" in row || "roundId" in row);
        const note = document.querySelector(".lcd-note--rounds");
        if (note) {
            note.textContent = datasetHasRounds
                ? "O dataset inclui campos de rodada; verifique a descrição dos campos antes de tratá-los como resultados individuais."
                : `A API documenta dados agregados por janela${granularity ? ` (granularidade: ${granularity})` : ""}; nenhum endpoint de histórico individual de rodadas está documentado. Nenhum resultado individual é exibido.`;
        }
    }

    function showInitialCache() {
        const results = endpoints.map(cacheResult).filter(Boolean);
        if (!results.length) return;
        updateDashboard(results, true);
        if (elements.lastChecked) elements.lastChecked.textContent = `Cache local salvo em ${formatDate(results.map(item => item.savedAt).sort().at(-1))}; pode estar desatualizado.`;
    }

    async function refreshAll({ manual = false } = {}) {
        if (activeRefresh) return activeRefresh;
        const now = Date.now();
        if (manual && now - lastManualAttempt < MANUAL_COOLDOWN_MS) {
            const waitSeconds = Math.ceil((MANUAL_COOLDOWN_MS - (now - lastManualAttempt)) / 1000);
            elements.refresh.textContent = `AGUARDE ${waitSeconds}s`;
            if (cooldownTimer) clearTimeout(cooldownTimer);
            cooldownTimer = setTimeout(() => {
                if (!elements.refresh.disabled) elements.refresh.textContent = "TESTAR AGORA";
                cooldownTimer = null;
            }, Math.max(0, MANUAL_COOLDOWN_MS - (now - lastManualAttempt)));
            return;
        }
        if (manual) lastManualAttempt = now;

        elements.refresh.disabled = true;
        elements.refresh.textContent = "CONSULTANDO…";
        elements.status.classList.remove("lcd-status--online", "lcd-status--offline", "lcd-status--partial");
        elements.status.classList.add("lcd-status--checking");
        elements.status.textContent = "CONSULTANDO API…";

        activeRefresh = (async () => {
            const results = await Promise.all(endpoints.map(requestJson));
            results.forEach(result => { result.checkedAt = Date.now(); });
            updateDashboard(results, false);
            return results;
        })();

        try {
            return await activeRefresh;
        } catch (error) {
            console.error("LiveCasinoData: erro inesperado na atualização.", error);
            showInitialCache();
        } finally {
            activeRefresh = null;
            elements.refresh.disabled = false;
            elements.refresh.textContent = "TESTAR AGORA";
        }
    }

    elements.refresh.addEventListener("click", () => { void refreshAll({ manual: true }); });
    showInitialCache();
    void refreshAll();
    window.setInterval(() => {
        if (!document.hidden) void refreshAll();
    }, REFRESH_INTERVAL_MS);
})();
