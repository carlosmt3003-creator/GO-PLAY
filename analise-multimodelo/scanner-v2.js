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
        const audio = new Audio(`./audio/v3/${s.file}.mp3?v=1`);
        audio.preload = "auto";
        audio.volume = 0.7;
        return [id, audio];
    }));
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const clamp = v => Math.min(1, Math.max(0, v));
    const ramp = (t, a, b) => clamp((t - a) / (b - a));

    let W = 1, H = 1, id = null, frame = 0, start = 0, audio = null, finished = false;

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

    const PALETTE = {
        gpt: ["#19d3a2", "#22c7e8", "#b6ff6b"],
        claude: ["#ff6a3d", "#ffb347", "#ffe08a"],
        gemini: ["#ff2d2d", "#ffd500", "#18d060", "#1684ff", "#6a55ff"],
        deepseek: ["#2f6bff", "#22c7e8", "#8be8ff"],
        all: ["#19d3a2", "#ff8a4c", "#ffd500", "#4f8cff"]
    };
    const PIPS = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
    const NAMES = { gpt: "GPT", claude: "CLAUDE", gemini: "GEMINI", deepseek: "DEEPSEEK", all: "TODAS AS IAs" };
    const STEPS = ["Preparando dados", "Cruzando combinações", "Comparando modelos", "Montando resultado"];

    function box(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y);
        [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]].forEach(a => ctx.arcTo(...a, r));
        ctx.closePath();
    }
    function gradient(colors, x0, y0, x1, y1) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
        return g;
    }
    function text(value, x, y, size, color, align = "left", weight = 600) {
        ctx.fillStyle = color; ctx.textAlign = align; ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
        ctx.fillText(value, x, y);
    }

    /* Área analisada: cada IA tem um jeito próprio de varrer a matriz de dados. */
    function matrix(t, s, colors, a) {
        const cols = 6, rows = Math.max(3, Math.min(6, Math.floor(a.h / 44)));
        const cell = Math.min(a.w / cols, a.h / rows), left = a.x + (a.w - cell * cols) / 2, top = a.y + (a.h - cell * rows) / 2;
        const width = cell * cols, height = cell * rows, cx = left + width / 2, cy = top + height / 2;
        const sweep = 0.5 - 0.5 * Math.cos(t * 2.4);
        const hit = (x, y) => {
            if (id === "gpt") return 1 - Math.abs((y - top) / height - sweep) * 5;
            if (id === "claude") return 1 - ((Math.atan2(y - cy, x - cx) - t * 3) % TAU + TAU) % TAU / 1.8;
            if (id === "gemini") return 1 - Math.abs(((x - left) / width + (y - top) / height) / 2 - (t * 0.55) % 1.3 + 0.15) * 6;
            if (id === "deepseek") return Math.sin(Math.hypot(x - cx, y - cy) / cell * 2 - t * 7) * 1.4 - 0.4;
            return 1 - Math.abs((x - left) / width - sweep) * 5;
        };
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            const x = left + c * cell, y = top + r * cell, size = cell - 6, glow = clamp(hit(x + cell / 2, y + cell / 2));
            const face = (c * 5 + r * 3 + Math.floor(t * 3 + (c + r) % 3)) % 6;
            const color = colors[(c + r) % colors.length];
            box(x + 3, y + 3, size, size, 7);
            ctx.globalAlpha = 0.07 + glow * 0.3; ctx.fillStyle = color; ctx.fill();
            ctx.globalAlpha = 0.16 + glow * 0.84; ctx.strokeStyle = color; ctx.lineWidth = 1 + glow; ctx.stroke();
            PIPS[face].forEach(p => dot(x + 3 + size * (0.25 + 0.25 * (p % 3)), y + 3 + size * (0.25 + 0.25 * Math.floor(p / 3)), size * 0.07, "#ffffff", 0.2 + glow * 0.8));
        }
        ctx.globalAlpha = 0.95; ctx.shadowColor = colors[1]; ctx.shadowBlur = 16;
        ctx.strokeStyle = gradient(colors, left, top, left + width, top + height); ctx.lineWidth = 3;
        ctx.beginPath();
        if (id === "gpt") { const y = top + sweep * height; ctx.moveTo(left, y); ctx.lineTo(left + width, y); }
        else if (id === "all") { const x = left + sweep * width; ctx.moveTo(x, top); ctx.lineTo(x, top + height); }
        else if (id === "claude") { ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t * 3) * height / 2, cy + Math.sin(t * 3) * height / 2); }
        else if (id === "deepseek") ctx.arc(cx, cy, (t * 1.1 % 1) * height / 2, 0, TAU);
        else { const d = (t * 0.55 % 1.3 - 0.15) * 2; ctx.moveTo(left + clamp(d) * width, top + clamp(d - 1) * height); ctx.lineTo(left + clamp(d - 1) * width, top + clamp(d) * height); }
        ctx.stroke(); ctx.shadowBlur = 0;
        /* cantos da mira */
        [[left, top, 1, 1], [left + width, top, -1, 1], [left, top + height, 1, -1], [left + width, top + height, -1, -1]].forEach(([x, y, dx, dy]) =>
            stroke("#ffffff", 0.8, 2, () => { ctx.moveTo(x, y + dy * 14); ctx.lineTo(x, y); ctx.lineTo(x + dx * 14, y); }));
    }

    function draw(t) {
        const s = SCANS[id], colors = PALETTE[id], done = t >= s.lock;
        const time = calm ? 1 : t, p = ramp(t, 0, s.lock);
        ctx.save();
        ctx.globalAlpha = 1; ctx.fillStyle = "#080d12"; ctx.fillRect(0, 0, W, H);
        const tall = H >= 420, pad = Math.min(24, W * 0.05);
        const inner = Math.min(W - pad * 2, 460), x = (W - inner) / 2;

        /* cabeçalho com o logo e o anel girando */
        const size = tall ? 40 : 26, hy = pad + size * 0.72;
        ctx.strokeStyle = gradient(colors, x, hy - size, x + size * 2, hy + size); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x + size * 0.75, hy, size * 0.86, time * 4, time * 4 + TAU * 0.72); ctx.stroke();
        if (id === "all") IDS.forEach((key, i) => logo(key, x + size * (0.45 + 0.6 * (i % 2)), hy + size * (i < 2 ? -0.3 : 0.3), size * 0.42));
        else logo(id, x + size * 0.75, hy, size * 0.78);
        text(NAMES[id], x + size * 1.9, hy - 2, tall ? 16 : 13, "#ffffff", "left", 800);
        text(done ? "Análise concluída" : "Analisando" + ".".repeat(1 + Math.floor(t * 3) % 3), x + size * 1.9, hy + (tall ? 17 : 13), tall ? 12 : 10, colors[1]);
        text(`${Math.round(p * 100)}%`, x + inner, hy + 8, tall ? 30 : 20, "#ffffff", "right", 800);

        const top = hy + size + (tall ? 8 : 0), stepsH = tall ? 104 : 22, bottom = H - pad - 8;
        matrix(time, s, colors, { x, y: top, w: inner, h: bottom - stepsH - top - 8 });

        /* etapas e barra de progresso */
        const current = Math.min(3, Math.floor(p * 4));
        if (tall) STEPS.forEach((step, i) => {
            const y = bottom - stepsH + 14 + i * 21, ok = p >= (i + 1) / 4, active = i === current && !done;
            ctx.globalAlpha = 1;
            dot(x + 6, y - 4, active ? 4 + Math.sin(t * 9) : 4, ok || active ? colors[i % colors.length] : "#34414c", 1);
            text(step, x + 20, y, 12, ok || active ? "#eef4f8" : "#667481");
            text(ok ? "✓" : active ? "…" : "", x + inner, y, 13, colors[1], "right", 800);
        });
        else text(done ? "Pronto" : STEPS[current], x + inner / 2, bottom - 8, 11, "#eef4f8", "center");
        ctx.globalAlpha = 1; box(x, bottom, inner, 7, 3.5); ctx.fillStyle = "#1b252e"; ctx.fill();
        if (p > 0.02) { box(x, bottom, inner * p, 7, 3.5); ctx.fillStyle = gradient(colors, x, 0, x + inner, 0); ctx.fill(); }

        if (done) {
            const q = ramp(t, s.lock, s.dur);
            circle(W / 2, H / 2, Math.min(W, H) * (0.15 + q * 0.6), colors[1], 1 - q, 5);
            ctx.globalAlpha = 0.28 * (1 - ramp(t, s.lock, s.lock + 0.4)); ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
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
            return;
        }
        frame = requestAnimationFrame(loop);
    }
    function play(from) {
        if (!id || muted()) return;
        audio = audios[id];
        try { audio.currentTime = from; } catch (_) { /* ainda carregando */ }
        audio.play()?.catch(() => {});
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
        id = next; start = performance.now();
        resize(); draw(0); // primeiro quadro imediato: a tela nunca fica preta
        play(0);
        loop();
    }

    new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });
    new ResizeObserver(resize).observe(grid);
    grid.addEventListener("goplay:shared-scanner-stop-audio", () => audio?.pause());
    grid.addEventListener("goplay:shared-scanner-play-audio", () => play(clock()));
    sync();
})();
