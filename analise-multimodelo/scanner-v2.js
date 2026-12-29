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
        deepseek: { dur: 7, lock: 5.7, file: "deepseek", c1: "#4f8cff", c2: "#c9f4ff", bg: "#06172f" },
        all:      { dur: 9, lock: 7.4, file: "todas",    c1: "#3ee58c", c2: "#ffffff", bg: "#0a2417" }
    };
    const logos = Object.fromEntries(IDS.map(id => {
        const img = new Image();
        img.src = `../img/${id}.webp?v=2`;
        return [id, img];
    }));
    const audios = Object.fromEntries(Object.entries(SCANS).map(([id, s]) => {
        const audio = new Audio(`./audio/v4/${s.file}.mp3?v=1`);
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

    function draw(t) {
        const s = SCANS[id], color = PALETTE[id], time = calm ? 2 : t;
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

        tiles.forEach((tile, i) => {
            const fall = ramp(time, 0.05 + i * 0.032, 0.4 + i * 0.032);
            if (!fall) return;
            const c = center(i);
            let lift = -(1 - fall) * (1 - fall) * 46, grow = 1, halo = 0;
            if (scanning && id === "claude") halo = clamp(1 - Math.abs(c.x - x - sweep) / cell);
            if (scanning && id === "deepseek") halo = clamp(Math.sin(Math.hypot(c.x - W / 2, c.y - gy - gridH / 2) / cell * 1.3 - time * 7) * 2 - 1);
            if (scanning && id === "gemini" && [0, 1, 2].some(k => path[(step + k * 5) % path.length] === i)) halo = Math.sin(Math.PI * ((time - 2.9) / 0.45 % 1));
            if (scanning && (id === "gpt" || id === "all") && i === target) halo = 1;
            lift -= halo * 5; grow += halo * 0.12;
            const d = size * grow, left = c.x - d / 2, y = c.y - d / 2 + lift;
            ctx.globalAlpha = fall * Math.max(dim, halo);
            ctx.shadowColor = tile.color; ctx.shadowBlur = 5 + halo * 14;
            box(left, y, d, d, d * 0.28); ctx.fillStyle = tile.color; ctx.fill();
            ctx.shadowBlur = 0;
            circle(c.x, c.y + lift, d * 0.31, "#ffffff", ctx.globalAlpha, 1.4);
            ctx.globalAlpha = fall * Math.max(dim, halo);
            ctx.textBaseline = "middle"; ctx.fillStyle = "#ffffff"; ctx.textAlign = "center";
            ctx.font = `700 ${d * 0.36}px Inter, system-ui, sans-serif`; ctx.fillText(tile.n, c.x, c.y + lift + 0.5);
        });

        /* cantos da área lida */
        [[x, gy - 4, 1, 1], [x + width, gy - 4, -1, 1], [x, gy + gridH + 4, 1, -1], [x + width, gy + gridH + 4, -1, -1]].forEach(([px, py, dx, dy]) =>
            stroke(color, 0.6, 1.5, () => { ctx.moveTo(px, py + dy * 10); ctx.lineTo(px, py); ctx.lineTo(px + dx * 10, py); }));

        if (scanning && (id === "gpt" || id === "all")) {
            (id === "all" ? [0, 4, 8, 12] : [0]).forEach(offset => {
                const a = center(path[(step + offset) % path.length]), b = center(path[(step + offset + 1) % path.length]);
                const q = ramp((time - 2.9) / 0.45 % 1, 0.55, 1);
                const px = a.x + (b.x - a.x) * q, py = a.y + (b.y - a.y) * q, r = cell * 0.62;
                circle(px, py, r, "#ffffff", 0.9, 2);
                [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => stroke("#ffffff", 0.9, 2, () => { ctx.moveTo(px + dx * r, py + dy * r); ctx.lineTo(px + dx * (r + 5), py + dy * (r + 5)); }));
            });
        }
        if (scanning && id === "claude") { ctx.globalAlpha = 0.9; ctx.fillStyle = color; ctx.fillRect(x + clamp(sweep / width) * width - 1, gy - 6, 2, gridH + 12); }
        if (t >= s.lock) {
            ctx.globalAlpha = 0.22 * (1 - ramp(t, s.lock, s.lock + 0.5)); ctx.fillStyle = color; ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
    }

    /* Voz nativa do APK quando disponível; Web Speech nos navegadores. */
    const voice = window.speechSynthesis;
    const nativeVoice = window.GoPlayNativeVoice;
    const NOMES_FEMININOS = /francisca|luciana|thalita|maria|fernanda|vitoria|vitória|let[ií]cia|brenda|elza|giovanna|leila|female|helena|camila|ana/i;
    const NOMES_MASCULINOS = /antonio|antônio|daniel|felipe|ricardo|donato|humberto|fabio|fábio|julio|júlio|nicolau|valerio|valério|carlos|joão|joao|male|masculin/i;
    /* Cancela uma vez ao iniciar nova rodada ou silenciar; frases da mesma rodada são enfileiradas. */
    function stopVoice() {
        try { nativeVoice?.stop(); } catch (_) { /* APK sem serviço TTS */ }
        try { voice?.cancel(); } catch (_) { /* WebViews sem voz */ }
    }
    function say(message) {
        if (grid.dataset.voiceMuted === "true") return;
        const text = String(message ?? "").trim();
        if (!text) return;
        if (nativeVoice && typeof nativeVoice.speak === "function") {
            try { if (nativeVoice.speak(text) !== false) return; } catch (_) { /* usa Web Speech */ }
        }
        if (!voice || typeof voice.speak !== "function" || typeof SpeechSynthesisUtterance !== "function") return;
        const speech = new SpeechSynthesisUtterance(text);
        speech.lang = "pt-BR"; speech.rate = 1.08;
        let voices = [];
        try { voices = voice.getVoices?.() || []; } catch (_) { /* usa a voz padrão */ }
        const locais = voices.filter(v => String(v.lang || "").replace("_", "-").toLowerCase() === "pt-br");
        const masculina = locais.find(v => NOMES_MASCULINOS.test(v.name) && !NOMES_FEMININOS.test(v.name));
        if (masculina) speech.voice = masculina;
        try {
            if (voice.paused) voice.resume();
            voice.speak(speech);
        } catch (_) { /* engines móveis podem não disponibilizar Web Speech */ }
    }
    /* Primeiro toque libera a voz no celular (iOS/Android exigem um gesto). */
    function unlockVoice() {
        if (!voice || grid.dataset.voiceMuted === "true") return;
        try {
            if (voice.paused) voice.resume();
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
        if (audio && !muted()) {
            const pending = audio.play();
            pending?.then(() => audio.pause()).catch(() => {});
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
        shuffle(); resize(); draw(0); // primeiro quadro imediato
        play(0);
        greet();
        loop();
    }

    new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });
    new ResizeObserver(resize).observe(grid);
    document.addEventListener("pointerdown", activateMobileMedia, { passive: true });
    grid.addEventListener("goplay:shared-scanner-stop-audio", () => { audio?.pause(); });
    grid.addEventListener("goplay:shared-scanner-play-audio", () => play(clock()));
    grid.addEventListener("goplay:voice-setting-changed", () => {
        if (grid.dataset.voiceMuted === "true") stopVoice();
        else unlockVoice();
    });
    sync();
})();
