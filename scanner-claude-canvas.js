/*
 * GO PLAY — Scanner visual do Claude em canvas.
 * Extraído da animação atual em scanner-v2.js; sem áudio, voz ou lógica de resultado.
 * Requer <canvas id="gptParticleCanvas"> e as dimensões do contêiner definidas por CSS.
 * Não carregue junto com scanner-v2.js: ambos desenham no mesmo canvas.
 */
"use strict";
(() => {
    const canvas = document.getElementById("gptParticleCanvas");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const TAU = Math.PI * 2;
    const COLS = 11, ROWS = 3, TOTAL = COLS * ROWS;
    const DURATION = 7, LOCK = 5.7;
    const COLOR = "#e8b64c", BACKGROUND = "#141006";
    const RED = "#e23b4e", BLUE = "#2f6fe4", GREEN = "#25c064";
    const ONDAS = [[2.7, 3.75], [4.6, 5.1]];
    const ESCURECE = [2.15, 2.75];
    const BARRA = [[2.15, -0.5, 0], [2.6, -0.5, 0], [2.87, 1.5, 1], [3.08, 5.5, 0], [3.3, 4.5, 2], [3.5, 8.5, 1], [3.75, 10.5, 2]];
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const logoImage = new Image();
    logoImage.src = "../img/claude.webp?v=2";

    let W = 1, H = 1, frame = 0, startedAt = 0, tiles = [];
    const clamp = value => Math.min(1, Math.max(0, value));
    const ramp = (time, from, to) => clamp((time - from) / (to - from));
    const random = limit => Math.floor(Math.random() * limit);

    function resize() {
        const rect = canvas.getBoundingClientRect();
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        if (!rect.width || !rect.height) return;
        W = rect.width;
        H = rect.height;
        canvas.width = W * ratio;
        canvas.height = H * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function stroke(color, alpha, width, path) {
        ctx.globalAlpha = clamp(alpha);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        path();
        ctx.stroke();
    }

    function dot(x, y, radius, color, alpha) {
        ctx.globalAlpha = clamp(alpha);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0, radius), 0, TAU);
        ctx.fill();
    }

    function circle(x, y, radius, color, alpha, width = 1.5) {
        stroke(color, alpha, width, () => ctx.arc(x, y, Math.max(0, radius), 0, TAU));
    }

    function roundedBox(x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + width, y, x + width, y + height, radius);
        ctx.arcTo(x + width, y + height, x, y + height, radius);
        ctx.arcTo(x, y + height, x, y, radius);
        ctx.arcTo(x, y, x + width, y, radius);
        ctx.closePath();
    }

    function text(value, x, y, size, color, align = "left", weight = 700) {
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = "alphabetic";
        ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
        ctx.fillText(value, x, y);
    }

    function drawLogo(x, y, size) {
        dot(x, y, size * 0.72, "#f7f9fc", 1);
        if (logoImage.complete && logoImage.naturalWidth) {
            ctx.drawImage(logoImage, x - size / 2, y - size / 2, size, size);
        }
    }

    function shuffleTiles() {
        tiles = Array.from({ length: TOTAL }, () => ({
            color: random(2) ? RED : BLUE,
            number: 1 + random(9)
        }));
        const greens = new Set();
        const greenCount = 1 + random(4);
        while (greens.size < greenCount) greens.add(random(TOTAL));
        greens.forEach(index => { tiles[index].color = GREEN; });
    }

    function interpolateRoute(points, time) {
        let previous = points[0];
        for (const next of points) {
            if (time <= next[0]) {
                const q = ramp(time, previous[0], next[0]);
                const eased = q * q * (3 - 2 * q);
                return [
                    previous[1] + (next[1] - previous[1]) * eased,
                    previous[2] + (next[2] - previous[2]) * eased
                ];
            }
            previous = next;
        }
        return [previous[1], previous[2]];
    }

    function wave(time, position) {
        let lift = 0, lit = 0, trail = 0;
        ONDAS.forEach(([from, to], index) => {
            const front = -2 + 16.5 * ramp(time, from, to);
            if (time > from && time < to) {
                lift = Math.max(lift, clamp(1 - Math.abs(position - front) / 1.7));
            }
            if (time > from && front > position) {
                if (!index) lit = clamp((front - position) / 0.8);
                trail = Math.max(trail, clamp(1 - (front - position) / 5) * (1 - ramp(time, to, to + 0.4)));
            }
        });
        if (time >= ONDAS[0][1]) lit = 1;
        return { lift, lit, trail };
    }

    function draw(seconds) {
        const time = reducedMotion ? 6.5 : seconds;
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = BACKGROUND;
        ctx.fillRect(0, 0, W, H);

        const padding = Math.max(12, Math.min(22, W * 0.035));
        const width = Math.min(W - padding * 2, 560);
        const x = (W - width) / 2;
        const cell = width / COLS;
        const size = cell * 0.86;
        const gridHeight = cell * ROWS;
        const blockHeight = 92 + gridHeight;
        const top = Math.max(10, (H - blockHeight) / 2);

        text("ANÁLISE POR IA", x, top + 16, 11, "#93a39c");
        roundedBox(x + 108, top + 2, 76, 20, 7);
        ctx.strokeStyle = COLOR;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.5 + 0.4 * Math.abs(Math.sin(time * 3));
        ctx.stroke();
        ctx.globalAlpha = 1;
        text("LENDO", x + 146, top + 16, 10, COLOR, "center");
        drawLogo(x + 11, top + 44, 17);
        text("CLAUDE", x + 31, top + 49, 13, "#eef6f2");
        text(seconds >= LOCK ? "CONCLUÍDA" : "LENDO", x + width - 12, top + 48, 10, "#93a39c", "right");
        dot(x + width - 3, top + 44, 3, COLOR, 0.4 + 0.6 * Math.abs(Math.sin(time * 5)));
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = COLOR;
        ctx.fillRect(x, top + 66, width, 1);

        const gridY = top + 80;
        const scanning = time >= 2.9 && seconds < LOCK;
        const sweep = ((time - 2.9) / 1.6 % 1) * (width + cell) - cell / 2;
        const center = index => ({
            x: x + (index % COLS) * cell + cell / 2,
            y: gridY + Math.floor(index / COLS) * cell + cell / 2
        });

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, top + 68, W, H);
        ctx.clip();

        tiles.forEach((tile, index) => {
            const col = index % COLS;
            const row = Math.floor(index / COLS);
            const delay = 0.08 + row * 0.3 + col * 0.04 + ((col * 7 + row * 3) % 5) * 0.04;
            const fall = ramp(time, delay, delay + 0.45);
            if (!fall) return;

            const position = center(index);
            let lift = -(1 - fall) * (1 - fall) * (position.y - top - 50);
            let halo = 0;
            let alpha = 1;
            let trail = 0;

            if (scanning) halo = clamp(1 - Math.abs(position.x - x - sweep) / cell);
            const waveEffect = wave(time, col + row * 1.2);
            trail = waveEffect.trail;
            const darkness = 1 - 0.7 * ramp(time, ESCURECE[0], ESCURECE[1]);
            alpha = darkness + (1 - darkness) * Math.max(waveEffect.lit, waveEffect.lift);
            lift -= waveEffect.lift * cell * 0.38;
            halo = waveEffect.lift * 0.45;

            const tileSize = size;
            const left = position.x - tileSize / 2;
            const tileY = position.y - tileSize / 2 + lift;
            ctx.globalAlpha = Math.min(1, fall * 3) * alpha;
            ctx.shadowColor = tile.color;
            ctx.shadowBlur = 5 + halo * 14;
            roundedBox(left, tileY, tileSize, tileSize, tileSize * 0.28);
            ctx.fillStyle = tile.color;
            ctx.fill();
            ctx.shadowBlur = 0;
            circle(position.x, position.y + lift, tileSize * 0.31, "#ffffff", ctx.globalAlpha, 1.4);
            ctx.globalAlpha = Math.min(1, fall * 3) * alpha;
            ctx.textBaseline = "middle";
            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.font = `700 ${tileSize * 0.36}px Inter, system-ui, sans-serif`;
            ctx.fillText(tile.number, position.x, position.y + lift + 0.5);
            if (trail > 0) {
                ctx.globalAlpha = trail * 0.8;
                ctx.fillStyle = COLOR;
                ctx.fillRect(position.x - size * 0.38, position.y + cell * 0.48, size * 0.76, 2);
            }
        });

        ctx.restore();

        if (seconds >= 2.15 && seconds < 6.6) {
            const [column, row] = interpolateRoute(BARRA, time);
            ctx.globalAlpha = 0.95 * ramp(time, 2.15, 2.35) * (1 - ramp(time, 6, 6.6));
            ctx.fillStyle = COLOR;
            ctx.fillRect(x + column * cell + cell / 2 - 1, gridY + row * cell + cell * 0.12, 2.5, cell * 0.76);
        }

        ctx.restore();
    }

    function animate(now) {
        const seconds = Math.min(DURATION, (now - startedAt) / 1000);
        draw(seconds);
        if (seconds < DURATION) frame = requestAnimationFrame(animate);
    }

    function startClaudeScanner() {
        cancelAnimationFrame(frame);
        resize();
        shuffleTiles();
        startedAt = performance.now();
        if (reducedMotion) {
            draw(DURATION);
            return;
        }
        frame = requestAnimationFrame(animate);
    }

    new ResizeObserver(() => { resize(); }).observe(canvas);
    window.startClaudeCanvasScanner = startClaudeScanner;
    startClaudeScanner();
})();
