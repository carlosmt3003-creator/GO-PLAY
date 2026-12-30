/* GO PLAY — animações dos vídeos (Claude e DeepSeek), usadas pelo scanner-v2.js.
   Só desenham: tempo, áudio, voz e resultado continuam no site. */
"use strict";
(() => {
  // Centraliza o cartão (base W x H) dentro do canvas do site
  function place(ctx, cw, ch, w, h) {
    const s = Math.min(cw / w, ch / h);
    ctx.clearRect(0, 0, cw, ch);
    ctx.translate((cw - w * s) / 2, (ch - h * s) / 2);
    ctx.scale(s, s);
  }

  function claude(ctx, logo) {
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
    let numbers = [];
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

    function tile(item, x, y, lit, lift, alpha) {
        const { n, color } = item;
        const yy = y - lift * 21;
        const a = alpha * (.34 + .66 * Math.max(lit, lift * .4));
        ctx.globalAlpha = a;
        if (lift > .1) { ctx.shadowColor = color; ctx.shadowBlur = 18 * lift; }
        box(x - TILE / 2, yy - TILE / 2, TILE, TILE, 14, color);
        ctx.shadowBlur = 0;
        const ink = "#ffffff";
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

    return (t, data, cw, ch) => {
        numbers = data;
        ctx.save();
        place(ctx, cw, ch, BASE, H_GRID);
        box(1, 1, BASE - 2, H_GRID - 2, 24, "#0e0b05", "#29270f", 2);
        header(t, false);
        grid(t);
        ctx.restore();
    };
  }

  function deepseek(ctx, logo) {
    // Medidas do vídeo, numa base de 952 x 470
    const W = 952, H = 470, COLS = 12, ROWS = 3, TILE = 60, STEP = 74.4;
    const GX = 67, GY = [216, 299, 382], CX = GX + 5.5 * STEP, CY = GY[1];
    const END = 6.83, TAU = Math.PI * 2;
    const WAVE1 = [[2.48, -1], [2.82, 4], [3.08, 6.5], [3.25, 8.5], [3.6, 14.5], [3.75, 16.5]];
    const WAVE2 = [[4.08, 16.5], [4.21, 13], [4.33, 9.5], [4.46, 5.5], [4.58, 3], [4.71, 0], [4.86, -2]];
    const FONT = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
    let numbers = [];
    const clamp = v => Math.min(1, Math.max(0, v));
    const ramp = (t, a, b) => clamp((t - a) / (b - a));
    const smooth = q => q * q * (3 - 2 * q);
    const delayOf = (col, row) => .18 + row * .2 + col * .033 + ((col * 7 + row * 3) % 5) * .035;

    function route(points, t) {
        let p = points[0];
        for (const n of points) {
            if (t <= n[0]) return p[1] + (n[1] - p[1]) * ramp(t, p[0], n[0]);
            p = n;
        }
        return p[1];
    }

    function box(x, y, w, h, r, fill, line) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1.5; ctx.stroke(); }
    }

    function circle(x, y, r, fill, line, width = 2) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0, r), 0, TAU);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
    }

    function text(value, x, y, size, color, align = "left", weight = 800, space = 0) {
        ctx.font = `${weight} ${size}px ${FONT}`;
        ctx.fillStyle = color; ctx.textBaseline = "middle"; ctx.textAlign = "left";
        const chars = space ? [...value] : [value];
        const widths = chars.map(c => ctx.measureText(c).width + space);
        const total = widths.reduce((a, b) => a + b, 0) - space;
        let cx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
        chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i]; });
    }

    function header(t) {
        const pulse = .5 + .5 * Math.cos(t * TAU / 1.9);
        text("ANÁLISE POR IA", 26, 50, 22, "#9aa3b5");
        ctx.globalAlpha = .6 + .4 * pulse;
        box(230, 28, 126, 44, 14, "#0a1430", "#2c4a8a");
        text("LENDO", 293, 51, 21, "#9db9f0", "center", 800, 1.5);
        ctx.globalAlpha = 1;
        circle(895, 50, 15, null, "#9aa3b5", 2.5);
        text("?", 895, 51, 19, "#9aa3b5", "center");
        circle(52, 115, 26, "#f7f9fc");
        if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 33, 96, 38, 38);
        text("DEEPSEEK", 96, 116, 25, "#e8ecf6", "left", 800, 1);
        text("LEITURA ATIVA", 898, 115, 19, "#636b80", "right", 700, 2);
        ctx.globalAlpha = .55 + .45 * pulse;
        circle(920, 115, 7, "#4d9bff");
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#10172c";
        ctx.fillRect(26, 160, W - 52, 1.5);
    }

    // Malha diagonal de fundo durante a leitura
    function mesh(t) {
        const a = ramp(t, 2.05, 2.4) * (1 - ramp(t, 5.9, 6.2));
        if (!a) return;
        ctx.save();
        ctx.beginPath(); ctx.rect(30, 180, W - 60, 238); ctx.clip();
        ctx.globalAlpha = .24 * a; ctx.strokeStyle = "#4d7dff"; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = -300; x < W + 300; x += 44) {
            const d = t * 18 % 44;
            ctx.moveTo(x + d, 420); ctx.lineTo(x + 300 + d, 175);
            ctx.moveTo(x - d, 175); ctx.lineTo(x + 300 - d, 420);
        }
        ctx.stroke();
        ctx.restore();
    }

    function tile(item, x, y, alpha, scaleX) {
        const { n, color } = item;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(Math.max(.08, scaleX), 1);
        // Escurece misturando com o fundo, para o número continuar legível
        const mix = rgb => `rgb(${rgb.map((v, i) => Math.round([4, 7, 24][i] + (v - [4, 7, 24][i]) * alpha))})`;
        const fill = mix([1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)));
        ctx.globalAlpha = Math.min(1, alpha * 4);
        ctx.shadowColor = fill; ctx.shadowBlur = 8 * alpha;
        box(-TILE / 2, -TILE / 2, TILE, TILE, 16, fill);
        ctx.shadowBlur = 0;
        const ink = mix([255, 255, 255]);
        circle(0, 0, 17, null, ink, 3.5);
        text(String(n), 0, 1, 21, ink, "center");
        ctx.restore();
    }

    function grid(t) {
        const gather = smooth(ramp(t, 5.98, 6.3));
        const rings = [];
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 162, W, H - 162); ctx.clip();
        numbers.forEach((n, i) => {
            const col = i % COLS, row = Math.floor(i / COLS);
            const fall = ramp(t, delayOf(col, row), delayOf(col, row) + .42);
            if (!fall) return;
            const x = GX + col * STEP, y = GY[row], pos = col + row * 2;
            const front1 = route(WAVE1, t), front2 = route(WAVE2, t);
            const passed1 = t >= WAVE1[0][0] ? front1 - pos : -9;
            const passed2 = t >= WAVE2[0][0] ? pos - front2 : -9;
            let alpha = 1 - .68 * ramp(t, 1.9, 2.33), scaleX = 1, ring = 0;
            // Cada onda vira o bloco (como uma carta) e deixa um anel
            if (passed1 > -1) {
                const q = clamp((passed1 + 1) / 2);
                scaleX = Math.abs(Math.cos(q * Math.PI));
                if (q > .5) { alpha = 1; ring = ramp(q, .5, 1) * (1 - ramp(t, 3.96, 4.1)); }
            }
            if (passed2 > -1) {
                const q = clamp((passed2 + 1) / 2);
                scaleX = Math.abs(Math.cos(q * Math.PI));
                if (q < .5) alpha = 1 - q;
                ring = ramp(q, .4, 1);
            }
            const drop = (1 - fall) * (1 - fall) * (y - 130);
            tile(n, x, y - drop, Math.min(1, fall * 3) * alpha, scaleX);
            const ghost = .2 * ramp(t, 1.95, 2.3);
            if (Math.max(ring, ghost)) rings.push([x, y, Math.max(ring, ghost)]);
        });
        // No fim os anéis encolhem para um bloco compacto no centro
        rings.forEach(([x, y, a]) => {
            ctx.globalAlpha = a * .76 * (1 - .5 * gather) * (1 - ramp(t, 6.2, 6.4));
            circle(x + (CX - x) * gather * .82, y + (CY - y) * gather * .82,
                37 * (1 - .72 * gather), null, "#bcc5dd", 3.8 - 1.8 * gather);
        });
        ctx.restore();
        ctx.globalAlpha = 1;
    }

    function link(a, b, alpha) {
        ctx.globalAlpha = alpha; ctx.strokeStyle = "#8fb0ff"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    }

    function network(t) {
        // Linha de pontos que acompanha cada onda
        for (const [points, dir] of [[WAVE1, 1], [WAVE2, -1]]) {
            const from = points[0][0], to = points[points.length - 1][0];
            if (t < from + .1 || t > to + .25) continue;
            const front = route(points, t), a = 1 - ramp(t, to, to + .25);
            let prev = null;
            for (let k = 0; k < 7; k++) {
                const row = k / 3;
                const col = front - row * 2 - dir * (k % 2 ? 1.7 : .7);
                if (col < -.3 || col > 11.3) { prev = null; continue; }
                const p = [GX + col * STEP, GY[0] + row * 83 + (k % 2 ? 14 : 30)];
                if (prev) link(prev, p, .6 * a);
                ctx.globalAlpha = a; circle(p[0], p[1], 3.8, "#ffffff");
                prev = p;
            }
        }
        // Pontos que se juntam no centro
        const fade = ramp(t, 4.85, 5.0) * (1 - ramp(t, 5.9, 6.05));
        if (fade) {
            const pull = smooth(ramp(t, 5.05, 5.85));
            const pts = Array.from({ length: 14 }, (_, i) => {
                const x = GX + (i * 5 % 12 + .5) * STEP * .96, y = GY[i % 3] + 36;
                return [x + (CX - x) * pull, y + (CY - y) * pull];
            });
            pts.forEach((p, i) => {
                if (i) link(pts[i - 1], p, .2 * fade);
                ctx.globalAlpha = fade; circle(p[0], p[1], 3, "#ffffff");
            });
        }
        // Pulsos azuis no centro
        for (const start of [4.95, 5.35, 5.7]) {
            const age = (t - start) / .6;
            if (age <= 0 || age >= 1) continue;
            ctx.globalAlpha = .4 * (1 - age);
            ctx.beginPath();
            ctx.ellipse(CX, CY, 30 + age * 210, 12 + age * 55, 0, 0, TAU);
            ctx.strokeStyle = "#4d7dff"; ctx.lineWidth = 5; ctx.stroke();
        }
        // Ponto final
        const dot = ramp(t, 6.38, 6.5) * (1 - ramp(t, 6.62, END));
        if (dot) {
            ctx.globalAlpha = dot; ctx.shadowColor = "#4d9bff"; ctx.shadowBlur = 26;
            circle(CX, CY - 11, 9, "#5b9dff");
            ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1;
    }

    return (t, data, cw, ch) => {
        numbers = data;
        const time = Math.min(t, END);
        ctx.save();
        place(ctx, cw, ch, W, H);
        box(1, 1, W - 2, H - 2, 28, "#040718", "#171d36");
        header(time);
        mesh(time);
        grid(time);
        network(time);
        ctx.restore();
    };
  }

  window.GoPlayScanVideo = {
    claude: { create: claude, total: 33 },
    deepseek: { create: deepseek, total: 36 }
  };
})();
