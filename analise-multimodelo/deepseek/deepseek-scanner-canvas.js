/*
 * GO PLAY — Scanner DeepSeek em canvas, recriado quadro a quadro do vídeo, com som sincronizado.
 * Requer <canvas id="gptParticleCanvas"> com largura definida no CSS (a altura se ajusta).
 * Não carregue junto com scanner-v2.js: ambos desenham no mesmo canvas.
 *
 * window.startDeepseekCanvasScanner({ numbers, sound })
 *   numbers: 36 números (0-9), linha por linha. Par = verde. Sem isso, sorteia.
 *   sound:   false para rodar mudo. O navegador só libera som após um toque/clique.
 */
"use strict";
(() => {
    const canvas = document.getElementById("gptParticleCanvas");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Medidas do vídeo, numa base de 952 x 470
    const W = 952, H = 470, COLS = 12, ROWS = 3, TILE = 60, STEP = 74.4;
    const GX = 67, GY = [216, 299, 382], CX = GX + 5.5 * STEP, CY = GY[1];
    const END = 6.83, TAU = Math.PI * 2;
    const WAVE1 = [[2.48, -1], [2.82, 4], [3.08, 6.5], [3.25, 8.5], [3.6, 14.5], [3.75, 16.5]];
    const WAVE2 = [[4.08, 16.5], [4.21, 13], [4.33, 9.5], [4.46, 5.5], [4.58, 3], [4.71, 0], [4.86, -2]];
    const FONT = '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const logo = new Image();
    logo.src = "../img/deepseek.webp?v=2";

    let frame = 0, startedAt = 0, numbers = [], last = 0, audio = null, run = 0;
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

    function fit() {
        const w = canvas.getBoundingClientRect().width;
        if (!w) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 3), s = w / W;
        const pw = Math.round(w * ratio), ph = Math.round(H * s * ratio);
        if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw; canvas.height = ph;
            canvas.style.height = `${H * s}px`;
        }
        ctx.setTransform(ratio * s, 0, 0, ratio * s, 0, 0);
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

    function tile(n, x, y, alpha, scaleX) {
        const green = n % 2 === 0;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(Math.max(.08, scaleX), 1);
        // Escurece misturando com o fundo, para o número continuar legível
        const mix = rgb => `rgb(${rgb.map((v, i) => Math.round([4, 7, 24][i] + (v - [4, 7, 24][i]) * alpha))})`;
        const fill = mix(green ? [62, 220, 70] : [27, 32, 48]);
        ctx.globalAlpha = Math.min(1, alpha * 4);
        if (green) { ctx.shadowColor = fill; ctx.shadowBlur = 8 * alpha; }
        box(-TILE / 2, -TILE / 2, TILE, TILE, 16, fill);
        ctx.shadowBlur = 0;
        const ink = mix(green ? [5, 24, 8] : [238, 241, 248]);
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

    function draw(t) {
        last = t;
        fit();
        ctx.clearRect(0, 0, W, H);
        box(1, 1, W - 2, H - 2, 28, "#040718", "#171d36");
        header(t);
        mesh(t);
        grid(t);
        network(t);
    }

    /* ---------- Som (sintetizado; mesmos tempos da animação) ---------- */
    function scheduleSound(ac, t0) {
        const master = ac.createGain();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4;
        master.gain.value = 1.7;
        comp.connect(master).connect(ac.destination);

        // Ruído e reverberação gerados com semente fixa: o som sai sempre igual
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
        const buffer = (seconds, decay) => {
            const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
            const d = b.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = rnd() * (1 - i / d.length) ** decay;
            return b;
        };
        const reverb = ac.createConvolver(), wet = ac.createGain();
        reverb.buffer = buffer(.9, 3); wet.gain.value = .22;
        reverb.connect(wet).connect(comp);
        const noiseData = buffer(2, 0);

        const out = (at, dur, vol, attack, send) => {
            const g = ac.createGain();
            g.gain.setValueAtTime(.0001, t0 + at);
            g.gain.exponentialRampToValueAtTime(vol, t0 + at + attack);
            g.gain.exponentialRampToValueAtTime(.0001, t0 + at + dur);
            g.connect(comp);
            if (send) g.connect(reverb);
            return g;
        };
        const tone = (at, dur, f1, f2, vol, { type = "sine", attack = .008, send = true } = {}) => {
            const osc = ac.createOscillator();
            osc.type = type;
            osc.frequency.setValueAtTime(f1, t0 + at);
            osc.frequency.exponentialRampToValueAtTime(f2, t0 + at + dur);
            osc.connect(out(at, dur, vol, attack, send));
            osc.start(t0 + at); osc.stop(t0 + at + dur + .02);
        };
        const whoosh = (at, dur, f1, f2, vol, peak = .5) => {
            const src = ac.createBufferSource(), filter = ac.createBiquadFilter();
            src.buffer = noiseData;
            filter.type = "bandpass"; filter.Q.value = 1.6;
            filter.frequency.setValueAtTime(f1, t0 + at);
            filter.frequency.exponentialRampToValueAtTime(f2, t0 + at + dur);
            src.connect(filter).connect(out(at, dur, vol, dur * peak, true));
            src.start(t0 + at); src.stop(t0 + at + dur + .02);
        };

        // Cama de fundo grave do primeiro ao último quadro
        for (const [f, v] of [[55, .1], [82.4, .05], [110.4, .04]]) tone(0, END, f, f, v, { attack: .4, send: false });
        // Abertura do cartão
        whoosh(0, .45, 300, 4000, .22);
        // Cada bloco que cai faz um toque curto quando assenta
        const scale = [523.25, 587.33, 659.25, 783.99, 880];
        for (let col = 0; col < COLS; col++)
            for (let row = 0; row < ROWS; row++) {
                const at = delayOf(col, row) + .34, f = scale[(col + row * 2) % 5] * (row === 2 ? .5 : 1);
                tone(at, .11, f * 2, f * 1.9, .075, { type: "triangle" });
            }
        // A grade apaga
        tone(1.9, .5, 330, 55, .22);
        whoosh(1.9, .5, 3000, 200, .25, .2);
        // Viradas: ida (notas sobem) e volta (notas descem)
        const flips = (from, to, up) => {
            whoosh(from, to - from, up ? 500 : 5000, up ? 5000 : 500, .3);
            for (let i = 0; i < 12; i++) {
                const n = up ? i : 11 - i;
                const f = scale[n % 5] * 2 ** Math.floor(n / 5);
                tone(from + .07 + i * (to - from - .12) / 12, .14, f, f, .11);
                tone(from + .07 + i * (to - from - .12) / 12, .025, 3200, 1800, .06, { type: "square", send: false });
            }
        };
        flips(2.5, 3.72, true);
        flips(4.1, 4.84, false);
        // Pulsos no centro e pontos se juntando
        for (const at of [4.95, 5.35, 5.7]) {
            tone(at, .38, 140, 55, .3, { send: false });
            tone(at, .3, 1174.7, 1174.7, .06);
        }
        for (let i = 0, at = 5.0; i < 16; i++, at += .085 - i * .0035)
            tone(at, .04, 1500 + i * 130, 1500 + i * 130, .05, { type: "triangle" });
        tone(5.0, 1.0, 220, 990, .1, { attack: .8 });
        // Anéis se fecham
        whoosh(5.95, .42, 6000, 250, .34, .7);
        // Ponto azul: acorde de sino
        for (const [f, v] of [[880, .2], [1318.5, .13], [1760, .08], [2637, .04]]) tone(6.38, .45, f, f, v);
        return master;
    }

    function silence() {
        audio?.master.disconnect();
        if (audio) audio.master = null;
    }

    function animate(now) {
        const t = Math.min(END, Math.max(0, (now - startedAt) / 1000));
        draw(t);
        if (t < END) frame = requestAnimationFrame(animate);
    }

    async function start(options = {}) {
        const id = ++run;
        cancelAnimationFrame(frame);
        silence();
        numbers = options.numbers?.length === COLS * ROWS
            ? [...options.numbers]
            : Array.from({ length: COLS * ROWS }, () => Math.floor(Math.random() * 10));
        if (reduced) return draw(2);
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (options.sound !== false && Audio) {
            audio ||= { ac: new Audio(), master: null };
            // Se o navegador bloquear o som, a animação roda muda
            await Promise.race([audio.ac.resume().catch(() => {}), new Promise(r => setTimeout(r, 150))]);
            if (id !== run) return;
            if (audio.ac.state === "running") audio.master = scheduleSound(audio.ac, audio.ac.currentTime + .03);
        }
        startedAt = performance.now() + 30;
        frame = requestAnimationFrame(animate);
    }

    new ResizeObserver(() => { if (numbers.length) draw(last); }).observe(canvas);
    window.startDeepseekCanvasScanner = start;
    window.stopDeepseekCanvasScanner = () => { run++; cancelAnimationFrame(frame); silence(); };
    // Usados para gerar o WAV e a prévia
    window.deepseekScannerTools = { scheduleSound, duration: END, renderAt: draw };
    start({ sound: false });
})();
