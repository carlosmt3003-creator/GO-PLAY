/*
 * GO PLAY — Scanner visual do Claude em canvas (recriado quadro a quadro do vídeo).
 * Requer <canvas id="gptParticleCanvas"> com largura definida no CSS (a altura se ajusta).
 * Não carregue junto com scanner-v2.js: ambos desenham no mesmo canvas.
 *
 * Uso: window.startClaudeCanvasScanner({ numbers, result })
 *   numbers: 33 números (0-9), linha por linha. Par = verde.
 *   result:  { percent, side, other, gale, step } calculado pelo SEU sistema.
 *            Sem result, a animação para na grade.
 */
"use strict";
(() => {
    const canvas = document.getElementById("gptParticleCanvas");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Medidas do vídeo, numa base de 784 de largura
    const BASE = 784, H_GRID = 392, H_RESULT = 440;
    const COLS = 11, ROWS = 3, TILE = 52, STEP = 64.2;
    const GX = 70, GY = [189, 260, 331];
    const RESULT_AT = 7.12, END = 8.8;
    const AMBER = "#e8b64c", GREEN = "#3ee23e";
    const WAVE1 = [[2.92, -0.8], [4.1, 15]];
    const WAVE2 = [[4.55, 14], [4.8, 9], [5.0, 3.2], [5.3, -3]];
    const CURSOR = [[2.33, -.5, 0], [2.9, -.5, 0], [3.1, 1.5, 0], [3.33, 5.5, 0], [3.5, 4.5, 2], [3.67, 8.5, 1], [3.95, 9.5, 1], [4.17, 10.5, 2]];
    const FONT = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
    const MONO = '"IBM Plex Mono", "DejaVu Sans Mono", ui-monospace, monospace';
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const logo = new Image();
    logo.src = "../img/claude.webp?v=2";

    let frame = 0, startedAt = 0, numbers = [], result = null, last = 0, height = H_GRID;
    const clamp = v => Math.min(1, Math.max(0, v));
    const ramp = (t, a, b) => clamp((t - a) / (b - a));
    const smooth = q => q * q * (3 - 2 * q);

    function route(points, t) {
        let p = points[0];
        for (const n of points) {
            if (t <= n[0]) {
                const q = ramp(t, p[0], n[0]);
                return n.slice(1).map((v, i) => p[i + 1] + (v - p[i + 1]) * q);
            }
            p = n;
        }
        return p.slice(1);
    }

    function fit(h) {
        const w = canvas.getBoundingClientRect().width;
        if (!w) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 3);
        const scale = w / BASE;
        const pw = Math.round(w * ratio), ph = Math.round(h * scale * ratio);
        if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw;
            canvas.height = ph;
            canvas.style.height = `${h * scale}px`;
        }
        ctx.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0);
    }

    function box(x, y, w, h, r, fill, stroke, line = 1.5) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
    }

    function circle(x, y, r, fill, stroke, line = 2) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
    }

    function text(value, x, y, size, color, { align = "left", weight = 700, font = FONT, space = 0 } = {}) {
        ctx.font = `${weight} ${size}px ${font}`;
        ctx.fillStyle = color;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const chars = space ? [...value] : [value];
        const widths = chars.map(c => ctx.measureText(c).width + space);
        const total = widths.reduce((a, b) => a + b, 0) - space;
        let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
        chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i]; });
        return total;
    }

    function header(t, done) {
        const pulse = .5 + .5 * Math.cos(t * Math.PI * 2 / 2.15);
        text("ANÁLISE POR IA", 24, 43, 20, "#8aa0a8", { weight: 800 });
        if (!done) {
            ctx.globalAlpha = .45 + .55 * pulse;
            box(200, 24, 109, 39, 11, "#1a1208", "#9a7443");
            text("LENDO", 254.5, 44, 18, "#e0bd98", { align: "center", weight: 800, space: 1.5 });
            ctx.globalAlpha = 1;
        }
        circle(733, 44, 13, null, "#8aa0a8", 2.2);
        text("?", 733, 45, 17, "#8aa0a8", { align: "center" });

        circle(46, 100, 22, "#f7f3ee");
        if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 30, 84, 32, 32);
        text("CLAUDE", 84, 101, 22, "#ece8c8", { weight: 800, space: 1 });
        if (done) text("ANÁLISE CONCLUÍDA", 735, 100, 17, "#77734e", { align: "right", font: MONO, space: 2.2 });
        else text("LEITURA ATIVA", 735, 101, 17, "#77734e", { align: "right", space: 2 });
        ctx.globalAlpha = .45 + .55 * pulse;
        circle(754, 100, 6, "#e8c33e");
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#24200c";
        ctx.fillRect(24, 139, BASE - 48, 1.5);
    }

    // Retorna brilho (0..1), elevação (0..1) e rastro de cada bloco
    function waves(t, col, row) {
        const pos = col + row * 1.4;
        let lit = 1, lift = 0, trail = 0;
        if (t >= 2.25) {
            const dim = ramp(t, 2.25, 2.85);
            const front = route(WAVE1, t)[0];
            const passed = t >= WAVE1[0][0] ? clamp(front - pos + .5) : 0;
            lit = Math.max(1 - dim, t >= WAVE1[1][0] ? 1 : passed);
        }
        for (const [points, dir] of [[WAVE1, 1], [WAVE2, -1]]) {
            const from = points[0][0], to = points[points.length - 1][0];
            if (t < from || t > to + .5) continue;
            const front = route(points, t)[0];
            if (t <= to) lift = Math.max(lift, clamp(1 - Math.abs(pos - front) / 1.6));
            const behind = (front - pos) * dir;
            if (dir < 0 && t <= to && behind < -1) lit = Math.min(lit, .65);
            if (behind > .5) trail = Math.max(trail, clamp(1 - (behind - .5) / 4.5) * (1 - ramp(t, to, to + .5)));
        }
        return { lit, lift, trail };
    }

    function tile(n, x, y, lit, lift, alpha) {
        const green = n % 2 === 0;
        const yy = y - lift * 21;
        const a = alpha * (.34 + .66 * Math.max(lit, lift * .4));
        ctx.globalAlpha = a;
        if (lift > .1) { ctx.shadowColor = green ? GREEN : "#d8c98a"; ctx.shadowBlur = 18 * lift; }
        box(x - TILE / 2, yy - TILE / 2, TILE, TILE, 14, green ? GREEN : "#1a2226");
        ctx.shadowBlur = 0;
        const ink = green ? "#071c0a" : "#eef2f3";
        circle(x, yy, 15, null, ink, 3);
        text(String(n), x, yy + 1, 19, ink, { align: "center", weight: 800 });
        ctx.globalAlpha = 1;
    }

    function grid(t) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 141, BASE, H_RESULT - 141);
        ctx.clip();
        numbers.forEach((n, i) => {
            const col = i % COLS, row = Math.floor(i / COLS);
            const delay = .08 + row * .3 + col * .04 + ((col * 7 + row * 3) % 5) * .04;
            const fall = ramp(t, delay, delay + .45);
            if (!fall) return;
            const x = GX + col * STEP, y = GY[row];
            const drop = (1 - fall) * (1 - fall) * (y - 110);
            const w = waves(t, col, row);
            tile(n, x, y - drop, w.lit, w.lift, Math.min(1, fall * 3));
            if (w.trail > 0) {
                ctx.globalAlpha = w.trail * .7;
                ctx.fillStyle = AMBER;
                ctx.fillRect(x - 26, y + 31, 52, 3);
                ctx.globalAlpha = 1;
            }
        });
        ctx.restore();

        // Barra de leitura: percorre a grade e depois pisca no fim
        let bar = null, alpha = .9;
        if (t >= 2.3 && t < 4.7) bar = route(CURSOR, t);
        else if (t >= 5.15 && t < 5.32) bar = [-.5, 0];
        else if (t >= 5.32 && (t - 5.32) % .85 < .5 && t < 6.75) bar = [10.5, 2];
        if (bar) {
            ctx.globalAlpha = alpha * ramp(t, 2.3, 2.45);
            ctx.fillStyle = AMBER;
            ctx.fillRect(GX + bar[0] * STEP - 1.5, GY[0] + bar[1] * (GY[1] - GY[0]) - 25, 3, 50);
            ctx.globalAlpha = 1;
        }
    }

    function resultPanel(t) {
        const a = smooth(ramp(t, RESULT_AT, RESULT_AT + .38));
        const { percent, side, other, gale, step } = result;
        ctx.globalAlpha = a;
        ctx.font = `800 62px ${FONT}`;
        const value = `${percent}%`;
        const vw = ctx.measureText(value).width;
        ctx.font = `800 21px ${FONT}`;
        const sw = ctx.measureText(side).width + 3 * side.length;
        const x = (BASE - vw - 14 - sw) / 2;
        text(value, x, 204, 62, "#fbfbf6", { weight: 800 });
        text(side, x + vw + 14, 220, 21, "#e8c33e", { weight: 800, space: 3 });
        box(332, 240, 120, 42, 21, "#211a05", "#6d5a17");
        text(gale, 392, 262, 21, "#f0cc4c", { align: "center", weight: 800 });
        text("ACERTO HISTÓRICO", 392, 304, 16, "#77734e", { align: "center", font: MONO, space: 2.5 });
        const lit = Math.round(32 * percent / 100);
        for (let i = 0; i < 32; i++) circle(27 + i * 23.5, 332, 3.6, i < lit ? "#f0cc4c" : "#2b260d");
        text(`${100 - percent}% ${other}`, 24, 363, 18, "#807d68", { font: MONO, space: 1 });
        text(`${gale} · CASA ${step}`, 24, 402, 16, "#625f43", { font: MONO, space: 2.5 });
        ctx.globalAlpha = 1;
    }

    function draw(t) {
        last = t;
        const showResult = result && t >= RESULT_AT;
        const k = result ? smooth(ramp(t, RESULT_AT, RESULT_AT + .38)) : 0;
        height = H_GRID + (H_RESULT - H_GRID) * k;
        fit(height);
        ctx.clearRect(0, 0, BASE, H_RESULT);
        box(1, 1, BASE - 2, height - 2, 24, "#0e0b05", "#29270f", 2);
        header(t, showResult);
        if (showResult) resultPanel(t);
        else grid(t);
    }

    function animate(now) {
        const t = Math.min(END, (now - startedAt) / 1000);
        draw(t);
        if (t < END) frame = requestAnimationFrame(animate);
    }

    function start(options = {}) {
        cancelAnimationFrame(frame);
        numbers = options.numbers?.length === COLS * ROWS
            ? [...options.numbers]
            : Array.from({ length: COLS * ROWS }, () => Math.floor(Math.random() * 10));
        result = options.result || null;
        startedAt = performance.now();
        if (reduced) return draw(result ? END : 2);
        frame = requestAnimationFrame(animate);
    }

    new ResizeObserver(() => { if (numbers.length) draw(last); }).observe(canvas);
    window.startClaudeCanvasScanner = start;
    window.renderClaudeScannerAt = t => { cancelAnimationFrame(frame); draw(t); }; // para testes
})();
