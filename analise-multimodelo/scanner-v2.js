"use strict";
/* GO PLAY — 5 scanners (GPT, Claude, Gemini, DeepSeek e Todas), cada um com seu MP3.
   A imagem é desenhada pelo tempo do próprio áudio: começam e terminam juntos. */
(() => {
    const grid = document.getElementById("historyGrid");
    const canvas = document.getElementById("gptParticleCanvas");
    const ctx = canvas?.getContext("2d");
    if (!grid || !ctx) return;

    const TAU = Math.PI * 2;
    const IDS = ["gpt", "claude", "gemini", "deepseek"];
    const FRASES = {
    gpt: {
        inicial: "Iniciando análise dos padrões...",
        resultado: "A análise aponta {vencedor}, com {porcentagem}% de confiança e {gale}."
    },
    claude: {
        inicial: "Examinando os dados disponíveis...",
        resultado: "Os dados destacam {vencedor}, com {porcentagem}% de confiança e {gale}."
    },
    gemini: {
        inicial: "Identificando possíveis padrões...",
        resultado: "O padrão mais relevante é {vencedor}, com {porcentagem}% de confiança e {gale}."
    },
    deepseek: {
        inicial: "Processando informações em tempo real...",
        resultado: "A análise indica {vencedor}, com {porcentagem}% de confiança e {gale}."
    },
    all: {
        inicial: "Comparando os resultados das inteligências...",
        resultado: "A análise conjunta destaca {vencedor}, com {porcentagem}% de confiança e {gale}."
    }
};

    const SCANS = {
        gpt:      { dur: 7, lock: 5.7, file: "gpt",      c1: "#19d3a2", c2: "#e8fff8", bg: "#06251f" },
        claude:   { dur: 7, lock: 5.7, file: "claude",   c1: "#ff8a4c", c2: "#ffe3cc", bg: "#2b140b" },
        gemini:   { dur: 7, lock: 5.7, file: "gemini",   c1: "#b58cff", c2: "#ffd6f2", bg: "#1b1033" },
        deepseek: { dur: 7, lock: 5.7, file: "deepseek", src: "./audio/v5/deepseek.mp3?v=1", c1: "#4f8cff", c2: "#c9f4ff", bg: "#06172f" },
        all:      { dur: 9, lock: 7.4, file: "todas",    c1: "#3ee58c", c2: "#ffffff", bg: "#0a2417" }
    };
    const logos = Object.fromEntries(IDS.map(id => {
        const img = new Image();
        img.src = `../img/${id}.webp?v=2`;
        return [id, img];
    }));
    const audios = Object.fromEntries(Object.entries(SCANS).map(([id, s]) => {
        const audio = new Audio(s.src || `./audio/v4/${s.file}.mp3?v=2`);
        audio.preload = "auto";
        audio.volume = 0.5;
        return [id, audio];
    }));
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const clamp = v => Math.min(1, Math.max(0, v));
    const ramp = (t, a, b) => clamp((t - a) / (b - a));

    let W = 1, H = 1, id = null, frame = 0, start = 0, audio = null, finished = false, userActivated = false;

    function resize() {
        const box = canvas.getBoundingClientRect();
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        if (!box.width || !box.height) return;
        W = box.width; H = box.height;
        canvas.width = W * ratio; canvas.height = H * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function stroke(color, alpha, width, path) {
        ctx.globalAlpha = clamp(alpha); ctx.strokeStyle = color; ctx.lineWidth = width;
        ctx.beginPath(); path(); ctx.stroke();
    }
    function dot(x, y, r, color, alpha) {
        ctx.globalAlpha = clamp(alpha); ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill();
    }
    const circle = (x, y, r, color, alpha, width = 1.5) => stroke(color, alpha, width, () => ctx.arc(x, y, Math.max(0, r), 0, TAU));
    function logo(key, x, y, size, alpha = 1) {
        dot(x, y, size * 0.72, "#f7f9fc", alpha);
        const img = logos[key];
        if (img.complete && img.naturalWidth) ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    }

    const PALETTE = { gpt: "#35d98a", claude: "#e8b64c", gemini: "#3fc8f0", deepseek: "#5b8cff", all: "#d8e6ff" };
    const BACK = { gpt: "#07150f", claude: "#141006", gemini: "#061219", deepseek: "#080f1f", all: "#0d1118" };
    const NAMES = { gpt: "CHATGPT", claude: "CLAUDE", gemini: "GEMINI", deepseek: "DEEPSEEK", all: "TODAS AS IAs" };
    const RED = "#e23b4e", BLUE = "#2f6fe4", GREEN = "#25c064";
    const COLS = 11, ROWS = 3, TOTAL = COLS * ROWS;
    const random = n => Math.floor(Math.random() * n);
    let tiles = [], path = [];

    /* Sorteia a cada análise: vermelhas, azuis e de 1 a 4 verdes em lugares aleatórios. */
    function shuffle() {
        tiles = Array.from({ length: TOTAL }, () => ({ color: random(2) ? RED : BLUE, n: 1 + random(9) }));
        const greens = new Set(), count = 1 + random(4);
        while (greens.size < count) greens.add(random(TOTAL));
        greens.forEach(i => { tiles[i].color = GREEN; });
        path = Array.from({ length: 16 }, () => random(TOTAL));
    }
    /* Claude e DeepSeek: vermelhas, azuis e de 2 a 4 verdes em lugares aleatórios. */
    function sortearBlocos(total) {
        const blocos = Array.from({ length: total }, () => ({ color: random(2) ? RED : BLUE, n: 1 + random(9) }));
        const verdes = new Set(), quantas = total ? 2 + random(3) : 0;
        while (verdes.size < quantas) verdes.add(random(total));
        verdes.forEach(i => { blocos[i].color = GREEN; });
        return blocos;
    }
    function box(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function text(value, x, y, size, color, align = "left", weight = 700) {
        ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
        ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
        ctx.fillText(value, x, y);
    }

    /* Animação dos vídeos de referência (ChatGPT, Claude e Gemini).
       Tempos em segundos do scanner; posições em [tempo, coluna, linha]. */
    const NOVOS = ["gpt", "claude", "gemini"];
    const ONDAS = { gpt: [[2.4, 3.65], [4.05, 4.65]], claude: [[2.7, 3.75], [4.6, 5.1]], gemini: [[3.0, 4.15], [4.8, 5.6]] };
    const ESCURECE = { gpt: [1.9, 2.45], claude: [2.15, 2.75] };
    const MIRA = [[1.95,0,0],[2.35,0,0],[2.46,1,0],[2.67,3,0.6],[2.87,5,0],[3.08,7,0.5],[3.3,9,0.8],[3.63,10,2],[4,10,2],[4.3,6,0.8],[4.63,0,0],[5.9,0,0],[6.2,0.6,0]];
    const BARRA = [[2.15,-0.5,0],[2.6,-0.5,0],[2.87,1.5,1],[3.08,5.5,0],[3.3,4.5,2],[3.5,8.5,1],[3.75,10.5,2]];
    function rota(pontos, t) {
        let a = pontos[0];
        for (const b of pontos) {
            if (t <= b[0]) {
                const q = ramp(t, a[0], b[0]), e = q * q * (3 - 2 * q);
                return [a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
            }
            a = b;
        }
        return [a[1], a[2]];
    }
    /* Frente diagonal: k = coluna + 1.2 * linha. */
    function onda(t, k) {
        let lift = 0, lit = 0, trail = 0;
        const passes = ONDAS[id];
        passes.forEach(([a, b], n) => {
            const f = -2 + 16.5 * ramp(t, a, b);
            if (t > a && t < b) lift = Math.max(lift, clamp(1 - Math.abs(k - f) / 1.7));
            if (t > a && f > k) {
                if (!n) lit = clamp((f - k) / 0.8);
                trail = Math.max(trail, clamp(1 - (f - k) / 5) * (1 - ramp(t, b, b + 0.4)));
            }
        });
        if (t >= passes[0][1]) lit = 1;
        return { lift, lit, trail };
    }
    function cantos(px, py, r, color, alpha) {
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => stroke(color, alpha, 1.2, () => {
            ctx.moveTo(px + dx * r, py + dy * (r - 5)); ctx.lineTo(px + dx * r, py + dy * r); ctx.lineTo(px + dx * (r - 5), py + dy * r);
        }));
    }

    /* DeepSeek: sonar, rede de ligações e convergência no centro (mesmos tempos do MP3). */
    const PINGS = [2.917, 3.815, 4.712];
    function mergulho(time, center, cx, cy, width, cell) {
        const join = ramp(time, 5.1, 5.7), k = join * join * (3 - 2 * join), some = 1 - ramp(time, 5.6, 5.9);
        PINGS.forEach(ping => {
            const age = time - ping;
            if (age <= 0 || age >= 0.9) return;
            for (let i = 0; i < 3; i++) circle(cx, cy, age * width * 0.7 - i * 9, "#7fa8ff", (1 - age / 0.9) * (0.7 - i * 0.22), 2 - i * 0.5);
        });
        const pull = i => { const c = center(path[i]); return { x: c.x + (cx - c.x) * k, y: c.y + (cy - c.y) * k }; };
        for (let i = 0; i < 12; i++) {
            const q = ramp(time, 3 + i * 0.17, 3.3 + i * 0.17);
            if (!q || !some) continue;
            const a = pull(i), b = pull(i + 1);
            const x = a.x + (b.x - a.x) * q, y = a.y + (b.y - a.y) * q;
            stroke("#9dbdff", 0.65 * some, 1.3, () => { ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); });
            dot(a.x, a.y, 3.5, "#ffffff", some);
            const f = (time * 0.8 + i * 0.13) % 1;
            if (q === 1) dot(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 2, "#c9f4ff", 0.9 * some);
        }
        const open = ramp(time, 5.45, 5.95);
        if (!open) return;
        const r = cell * 1.25 * (1 - (1 - open) * (1 - open));
        ctx.shadowColor = "#5b8cff"; ctx.shadowBlur = 18 + 10 * Math.sin((time - 5.7) * 3);
        dot(cx, cy, r, "#0a1736", 0.96);
        circle(cx, cy, r, "#7fa8ff", open, 2);
        ctx.shadowBlur = 0;
        stroke("#c9f4ff", 0.6 * open, 1.5, () => ctx.arc(cx, cy, r * 0.82, time * 1.5, time * 1.5 + 4));
        const img = logos.deepseek;
        dot(cx, cy, r * 0.52, "#f7f9fc", open);
        if (img.complete && img.naturalWidth) ctx.drawImage(img, cx - r * 0.35, cy - r * 0.35, r * 0.7, r * 0.7);
        else text("✓", cx, cy + r * 0.2, r * 0.6, "#2f6fe4", "center");
    }

    /* Claude e DeepSeek usam as animações dos vídeos (scanner-videos.js). */
    const videos = Object.fromEntries(Object.entries(window.GoPlayScanVideo || {}).map(([key, v]) =>
        [key, { draw: v.create(ctx, logos[key]), total: v.total }]));
    let digits = [];

    function draw(t) {
        if (videos[id]) {
            videos[id].draw(calm ? 2 : t, digits, W, H);
            return;
        }
        const s = SCANS[id], color = PALETTE[id], novo = NOVOS.includes(id), time = calm ? (novo ? 6.5 : 2) : t;
        ctx.save();
        ctx.globalAlpha = 1; ctx.fillStyle = BACK[id]; ctx.fillRect(0, 0, W, H);
        const pad = Math.max(12, Math.min(22, W * 0.035)), width = Math.min(W - pad * 2, 560), x = (W - width) / 2;

        const cell = width / COLS, size = cell * 0.86, gridH = cell * ROWS;
        const block = 92 + gridH, top = Math.max(10, (H - block) / 2);
        text("ANÁLISE POR IA", x, top + 16, 11, "#93a39c");
        box(x + 108, top + 2, 76, 20, 7); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.globalAlpha = 0.5 + 0.4 * Math.abs(Math.sin(time * 3)); ctx.stroke();
        ctx.globalAlpha = 1; text("LENDO", x + 146, top + 16, 10, color, "center");
        if (id === "all") IDS.forEach((key, i) => logo(key, x + 8 + i * 17, top + 44, 13));
        else logo(id, x + 11, top + 44, 17);
        text(NAMES[id], x + (id === "all" ? 76 : 31), top + 49, 13, "#eef6f2");
        text(t >= s.lock ? "CONCLUÍDA" : "LENDO", x + width - 12, top + 48, 10, "#93a39c", "right");
        dot(x + width - 3, top + 44, 3, color, 0.4 + 0.6 * Math.abs(Math.sin(time * 5)));
        ctx.globalAlpha = 0.18; ctx.fillStyle = color; ctx.fillRect(x, top + 66, width, 1);

        const gy = top + 80, step = Math.floor(Math.max(0, time - 2.9) / 0.45);
        const scanning = time >= 2.9 && t < s.lock;
        const target = path[step % path.length];
        const center = i => ({ x: x + (i % COLS) * cell + cell / 2, y: gy + Math.floor(i / COLS) * cell + cell / 2 });
        const dim = 1 - 0.75 * Math.sin(Math.PI * ramp(time, 2.1, 2.9));
        const sweep = ((time - 2.9) / 1.6 % 1) * (width + cell) - cell / 2;

        /* os blocos caem por trás da linha do cabeçalho */
        ctx.save();
        if (novo) { ctx.beginPath(); ctx.rect(0, top + 68, W, H); ctx.clip(); }
        tiles.forEach((tile, i) => {
            const col = i % COLS, row = Math.floor(i / COLS);
            const delay = novo ? 0.08 + row * 0.3 + col * 0.04 + (col * 7 + row * 3) % 5 * 0.04 : 0.05 + i * 0.032;
            const fall = ramp(time, delay, delay + (novo ? 0.45 : 0.35));
            if (!fall) return;
            const c = center(i);
            let lift = -(1 - fall) * (1 - fall) * (novo ? c.y - top - 50 : 46), grow = 1, halo = 0, alpha = 1;
            if (scanning && id === "claude") halo = clamp(1 - Math.abs(c.x - x - sweep) / cell);
            if (scanning && id === "deepseek") PINGS.forEach(ping => {
                const age = time - ping;
                if (age > 0 && age < 0.9) halo = Math.max(halo, clamp(1 - Math.abs(Math.hypot(c.x - W / 2, c.y - gy - gridH / 2) - age * width * 0.7) / cell) * (1 - age / 0.9));
            });
            if (scanning && id === "gemini" && [0, 1, 2].some(k => path[(step + k * 5) % path.length] === i)) halo = Math.sin(Math.PI * ((time - 2.9) / 0.45 % 1));
            if (scanning && (id === "gpt" || id === "all") && i === target) halo = 1;
            let trail = 0;
            if (novo) {
                const w = onda(time, col + row * 1.2);
                trail = w.trail;
                if (id === "gemini") { halo = w.lift; grow += w.lift * 0.12; }
                else {
                    const [a, b] = ESCURECE[id];
                    const escuro = 1 - 0.7 * ramp(time, a, b);
                    alpha = escuro + (1 - escuro) * Math.max(w.lit, w.lift);
                    lift -= w.lift * cell * 0.38; halo = w.lift * 0.45;
                    if (id === "gpt" && w.lift > 0.3) cantos(c.x, c.y, cell * 0.52, color, w.lift * 0.5);
                }
            } else { alpha = Math.max(dim, halo); lift -= halo * 5; grow += halo * 0.12; }
            const d = size * grow, left = c.x - d / 2, y = c.y - d / 2 + lift;
            ctx.globalAlpha = (novo ? Math.min(1, fall * 3) : fall) * alpha;
            ctx.shadowColor = tile.color; ctx.shadowBlur = 5 + halo * 14;
            box(left, y, d, d, d * 0.28); ctx.fillStyle = tile.color; ctx.fill();
            ctx.shadowBlur = 0;
            circle(c.x, c.y + lift, d * 0.31, "#ffffff", ctx.globalAlpha, 1.4);
            ctx.globalAlpha = (novo ? Math.min(1, fall * 3) : fall) * alpha;
            ctx.textBaseline = "middle"; ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
            ctx.font = `700 ${d * 0.36}px Inter, system-ui, sans-serif`; ctx.fillText(tile.n, c.x, c.y + lift + 0.5);
            if (trail > 0 && id === "claude") { ctx.globalAlpha = trail * 0.8; ctx.fillStyle = color; ctx.fillRect(c.x - size * 0.38, c.y + cell * 0.48, size * 0.76, 2); }
            if (trail > 0 && id === "gemini") {
                for (let k = 0; k < 4; k++) dot(c.x - cell * 0.38 + k * cell * 0.25, c.y + cell * 0.5, k === 3 ? 1.8 : 1, color, trail * (0.3 + k * 0.23));
            }
        });
        ctx.restore();
        ctx.save();

        /* cantos da área lida */
        const moldura = id === "gpt" ? ramp(time, 1.9, 2.1) * (1 - ramp(time, 5.9, 6.3)) : novo ? 0 : 1;
        if (moldura) [[x, gy - 4, 1, 1], [x + width, gy - 4, -1, 1], [x, gy + gridH + 4, 1, -1], [x + width, gy + gridH + 4, -1, -1]].forEach(([px, py, dx, dy]) =>
            stroke(color, 0.6 * moldura, 1.5, () => { ctx.moveTo(px, py + dy * 10); ctx.lineTo(px, py); ctx.lineTo(px + dx * 10, py); }));

        if (id === "gpt" && time >= 1.95 && time < 6.25) {
            const [mc, ml] = rota(MIRA, time), px = x + mc * cell + cell / 2, py = gy + ml * cell + cell / 2;
            const r = cell * 0.74, a = 0.75 * ramp(time, 1.95, 2.05) * (1 - ramp(time, 5.95, 6.25));
            circle(px, py, r, "#ffffff", a, 1.5);
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => stroke("#ffffff", a, 1.5, () => { ctx.moveTo(px + dx * (r + 3), py + dy * (r + 3)); ctx.lineTo(px + dx * (r + 7), py + dy * (r + 7)); }));
        }
        if (scanning && id === "all") {
            [0, 4, 8, 12].forEach(offset => {
                const a = center(path[(step + offset) % path.length]), b = center(path[(step + offset + 1) % path.length]);
                const q = ramp((time - 2.9) / 0.45 % 1, 0.55, 1);
                const px = a.x + (b.x - a.x) * q, py = a.y + (b.y - a.y) * q, r = cell * 0.62;
                circle(px, py, r, "#ffffff", 0.9, 2);
                [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => stroke("#ffffff", 0.9, 2, () => { ctx.moveTo(px + dx * r, py + dy * r); ctx.lineTo(px + dx * (r + 5), py + dy * (r + 5)); }));
            });
        }
        if (id === "claude" && time >= 2.15 && time < 6.6) {
            const [bc, bl] = rota(BARRA, time);
            ctx.globalAlpha = 0.95 * ramp(time, 2.15, 2.35) * (1 - ramp(time, 6, 6.6)); ctx.fillStyle = color;
            ctx.fillRect(x + bc * cell + cell / 2 - 1, gy + bl * cell + cell * 0.12, 2.5, cell * 0.76);
        }
        if (id === "deepseek") mergulho(time, center, W / 2, gy + gridH / 2, width, cell);
        if (t >= s.lock) {
            ctx.globalAlpha = (novo ? 0 : 0.22) * (1 - ramp(t, s.lock, s.lock + 0.5)); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
        ctx.restore();
    }

    /* Voz do navegador (português do Brasil). */
    const voice = window.speechSynthesis;
    const NOMES_FEMININOS = /francisca|luciana|thalita|maria|fernanda|vitoria|vitória|let[ií]cia|brenda|elza|giovanna|leila|female|helena|camila|ana/i;
    const NOMES_MASCULINOS = /antonio|antônio|daniel|felipe|ricardo|donato|humberto|fabio|fábio|julio|júlio|nicolau|valerio|valério|carlos|joão|joao|andré|andre|bruno|caio|david|eduardo|enzo|fernando|gabriel|guilherme|gustavo|heitor|henrique|hugo|igor|jorge|josé|jose|leonardo|lucas|luís|luis|luiz|marcelo|marcos|mateus|matheus|nicolas|paulo|pedro|rafael|renato|roberto|rodrigo|rogério|rogerio|sérgio|sergio|thiago|tiago|vicente|vitor|victor|william|male|masculin/i;
    let saySeq = 0, sayTimer = 0;
    /* Cancela a fala atual e invalida qualquer fala que ainda estava agendada. */
    function stopVoice() {
        saySeq += 1;
        clearTimeout(sayTimer);
        try { voice?.cancel(); } catch (_) { /* WebViews sem voz */ }
        return saySeq;
    }
    function say(message) {
        if (!voice || grid.dataset.voiceMuted === "true") return;
        const seq = stopVoice();
        const speech = new SpeechSynthesisUtterance(message);
        speech.lang = "pt-BR"; speech.rate = 1.08;
        const locais = voice.getVoices().filter(v => v.lang.replace("_", "-").toLowerCase() === "pt-br");
        const masculina = locais.find(v => {
            const identificacao = `${v.name} ${v.voiceURI || ""}`;
            return NOMES_MASCULINOS.test(identificacao) && !NOMES_FEMININOS.test(identificacao);
        });
        if (masculina) speech.voice = masculina;
        // Chrome e Safari perdem a fala quando speak() vem logo depois de cancel():
        // por isso a frase nova só entra no próximo ciclo.
        sayTimer = window.setTimeout(() => {
            if (seq !== saySeq) return;
            try { voice.resume(); } catch (_) { /* WebViews sem voz */ }
            voice.speak(speech);
        }, 60);
    }
    /* Primeiro toque libera a voz no celular (iOS/Android exigem um gesto). */
    function unlockVoice() {
        if (!voice || grid.dataset.voiceMuted === "true") return;
        try {
            voice.resume();
            const silent = new SpeechSynthesisUtterance(" ");
            silent.lang = "pt-BR"; silent.rate = 2; silent.volume = 0;
            voice.speak(silent);
        } catch (_) { /* WebViews sem voz */ }
    }
    function greet() {
        say(FRASES[id]?.inicial || FRASES.all.inicial);
    }
    /* A frase final só fala em histórico quando há histórico de verdade. */
    function announce() {
        let mode = "mega";
        try { mode = window.parent.document.documentElement.dataset.gameMode === "football" ? "football" : "mega"; } catch (_) { /* fora do painel */ }
        const data = window.GoPlayCerteira?.calculateDistribution(mode);
        const note = document.getElementById("gptScanResultAviso");
        if (note) note.hidden = Boolean(data);
        const name = label => label === "PLAYER" ? "Jogador" : label.charAt(0) + label.slice(1).toLowerCase();
        const galeBadge = document.getElementById("gptScanResultGale");
        const galeLevel = galeBadge && !galeBadge.hidden ? galeBadge.textContent.trim().toUpperCase().replace(/^ATÉ\s+/, "") : "SEM GALE";
        const gale = galeLevel === "SEM GALE" ? "sem gale" : `até ${galeLevel}`;
        const preencher = (frase, dados) => frase.replace(/\{(\w+)\}/g, (tudo, chave) => dados[chave] ?? tudo);
        const falarResultado = (vencedor, porcentagem) => say(preencher((FRASES[id] || FRASES.all).resultado, {
            vencedor,
            porcentagem,
            gale
        }));
        if (data) {
            const first = data.primaryPercent >= data.secondaryPercent;
            falarResultado(name(first ? data.primaryLabel : data.secondaryLabel), first ? data.primaryPercent : data.secondaryPercent);
            return;
        }
        const winner = document.getElementById("gptScanResultWinner")?.firstChild?.textContent.trim();
        if (winner) falarResultado(name(winner), document.getElementById("gptScanResultWinner")?.querySelector("b")?.textContent.replace("%", "") || "—");
    }

    const muted = () => grid.dataset.audioMuted === "true";
    const clock = () => (performance.now() - start) / 1000;

    function loop() {
        if (!id) return;
        // Com o som tocando, o relógio é o do MP3; mudo ou bloqueado, usa o relógio da página.
        const playing = audio && !audio.paused && !audio.ended;
        if (playing) start = performance.now() - audio.currentTime * 1000;
        const t = audio?.ended ? SCANS[id].dur : Math.min(SCANS[id].dur, clock());
        if (W < 2) resize();
        draw(t);
        if (t >= SCANS[id].dur) {
            finished = true;
            grid.dispatchEvent(new CustomEvent("goplay:scanner-ended"));
            announce(); // o resultado já foi desenhado pelo script.js
            return;
        }
        frame = requestAnimationFrame(loop);
    }
    function play(from) {
        if (!id || muted() || !userActivated) return;
        audio = audios[id];
        try { audio.currentTime = from; } catch (_) { /* ainda carregando */ }
        audio.play()?.catch(() => {});
    }

    /*
       No celular, play() disparado depois por MutationObserver ou timer pode
       ser bloqueado. O primeiro toque libera a mídia e a voz para a análise.
    */
    function activateMobileMedia() {
        userActivated = true;
        unlockVoice();
        const activeAudio = audio;
        if (activeAudio && activeAudio.paused && !activeAudio.ended && !muted()) {
            const pending = activeAudio.play();
            pending?.then(() => activeAudio.pause()).catch(() => {});
        }
    }
    function stop() {
        cancelAnimationFrame(frame);
        audio?.pause();
        audio = null; id = null;
    }
    function sync() {
        const next = grid.classList.contains("is-running") ? grid.dataset.model : null;
        if (!next || !SCANS[next]) { stop(); finished = false; return; }
        if (next === id || finished) return;
        stop();
        // Nova análise: nada da análise anterior pode continuar falando.
        stopVoice();
        id = next; start = performance.now();
        shuffle(); resize();
        digits = sortearBlocos(videos[id]?.total || 0);
        draw(0); // primeiro quadro imediato
        play(0);
        greet();
        loop();
    }

    new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });
    new ResizeObserver(resize).observe(grid);
    document.addEventListener("pointerdown", activateMobileMedia, { passive: true });
    grid.addEventListener("goplay:shared-scanner-stop-audio", () => { audio?.pause(); });
    grid.addEventListener("goplay:shared-scanner-play-audio", () => play(clock()));
    grid.addEventListener("goplay:result-feedback", event => {
        const feedback = event.detail?.feedback;
        if (feedback === "green") say("Resultado bateu com a análise.");
        else if (feedback === "red") say("O resultado não bateu com a análise.");
    });
    grid.addEventListener("goplay:voice-setting-changed", () => {
        if (grid.dataset.voiceMuted === "true") stopVoice();
        else unlockVoice();
    });
    sync();
})();
