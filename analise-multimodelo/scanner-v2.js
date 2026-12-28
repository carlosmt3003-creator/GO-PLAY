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
        img.src = `../img/${id}.webp`;
        return [id, img];
    }));
    const audios = Object.fromEntries(Object.entries(SCANS).map(([id, s]) => {
        const audio = new Audio(`./audio/v2/${s.file}.mp3?v=1`);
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

    const DRAW = {
        /* rede neural girando em 3D */
        gpt(t, x, y, R, s) {
            const points = Array.from({ length: 24 }, (_, i) => {
                const h = 1 - (i + 0.5) / 12, r = Math.sqrt(1 - h * h), a = i * 2.4 + t * 0.7;
                const z = Math.sin(a) * r;
                return { x: x + Math.cos(a) * r * R * 1.35, y: y + h * R * 1.2, z, on: ramp(t, 0.7 + i * 0.18, 0.85 + i * 0.18), flash: Math.exp(-Math.max(0, t - 0.7 - i * 0.18) * 5) };
            });
            points.forEach((p, i) => points.slice(i + 1).forEach(q => {
                if (Math.hypot(p.x - q.x, p.y - q.y) < R * 0.9) stroke(s.c1, 0.55 * p.on * q.on, 1, () => { ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
            }));
            points.forEach(p => dot(p.x, p.y, 2.5 + p.z + p.on * p.flash * 6, p.on ? s.c2 : s.c1, 0.35 + p.on * 0.65));
            logo("gpt", x, y, R * 0.55);
        },
        /* raios solares que acendem um a um */
        claude(t, x, y, R, s) {
            for (let i = 0; i < 48; i++) {
                const a = i / 48 * TAU - TAU / 4, on = ramp(t, 0.6 + Math.floor(i / 4) * 0.38, 0.9 + Math.floor(i / 4) * 0.38);
                const len = R * (0.75 + 0.2 * Math.sin(t * 5 + i * 1.7) * on + 0.45 * on);
                stroke(on ? s.c1 : "#6b3a25", 0.35 + on * 0.6, 3, () => { ctx.moveTo(x + Math.cos(a) * R * 0.65, y + Math.sin(a) * R * 0.65); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); });
            }
            const beam = t * 2.2;
            for (let k = 0; k < 14; k++) stroke(s.c2, 0.4 * (1 - k / 14), 3, () => ctx.arc(x, y, R * 1.45, beam - (k + 1) * 0.07, beam - k * 0.07));
            logo("claude", x, y, R * 0.6);
        },
        /* fitas de luz entrelaçadas e cristais */
        gemini(t, x, y, R, s) {
            ["#7aa2ff", s.c1, "#ff8fd0"].forEach((color, n) => stroke(color, 0.85, 2.5, () => {
                for (let px = 0; px <= W; px += 6) {
                    const env = Math.sin(px / W * Math.PI);
                    const py = y + Math.sin(px / W * 10 + t * (2 + n * 0.6) + n * 2.1) * R * (0.45 + 0.35 * ramp(t, 0, 4)) * env;
                    ctx[px ? "lineTo" : "moveTo"](px, py);
                }
            }));
            for (let i = 0; i < 8; i++) {
                const p = ramp(t, 0.5 + i * 0.62, 1.7 + i * 0.62);
                if (p > 0 && p < 1) stroke(s.c2, 1 - p, 1.5, () => {
                    const r = R * (0.5 + p * 1.3);
                    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
                    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
                });
            }
            logo("gemini", x, y, R * 0.6);
        },
        /* sonar no fundo do mar */
        deepseek(t, x, y, R, s) {
            for (let k = 1; k <= 3; k++) circle(x, y, R * k * 0.45, s.c1, 0.25, 1);
            [0.3, 1.3, 2.3, 3.3, 4.3].forEach(at => {
                const p = ramp(t, at, at + 1.5);
                if (p > 0 && p < 1) circle(x, y, R * 1.7 * p, s.c2, 1 - p, 2.5);
            });
            const beam = t * TAU / 2;
            for (let k = 0; k < 24; k++) {
                ctx.globalAlpha = 0.3 * (1 - k / 24); ctx.fillStyle = s.c1;
                ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R * 1.35, beam - (k + 1) * 0.05, beam - k * 0.05); ctx.fill();
            }
            for (let i = 0; i < 10; i++) {
                const a = i * 2.4, d = R * (0.55 + (i % 4) * 0.25);
                dot(x + Math.cos(a) * d, y + Math.sin(a) * d, 3, s.c2, ramp(t, 0.8 + i * 0.4, 1 + i * 0.4) * (0.6 + 0.4 * Math.sin(t * 6 + i)));
            }
            for (let i = 0; i < 16; i++) dot((i * 73) % W, H - ((t * (18 + i % 5 * 7) + i * 41) % H), 1.5 + i % 3, s.c2, 0.25);
            logo("deepseek", x, y, R * 0.55);
        },
        /* as quatro IAs entram em órbita e se fundem */
        all(t, x, y, R, s) {
            const merge = ramp(t, 5.4, 7.4) ** 2, colors = ["#19d3a2", "#ff8a4c", "#b58cff", "#4f8cff"];
            for (let i = 0; i < 40; i++) {
                const p = (t * (0.35 + merge) + i * 0.137) % 1, a = i * 2.4;
                dot(x + Math.cos(a) * R * 2 * (1 - p), y + Math.sin(a) * R * 2 * (1 - p), 1.8, colors[i % 4], p);
            }
            IDS.forEach((key, i) => {
                const at = 1 + i * 1.2, on = ramp(t, at - 0.35, at), a = i * TAU / 4 + t * 0.35 + merge * 4;
                const d = R * 1.15 * (1 - merge);
                const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
                stroke(colors[i], on * 0.9, 2 + 2 * Math.abs(Math.sin(t * 8 + i)), () => { ctx.moveTo(x, y); ctx.lineTo(px, py); });
                if (on) logo(key, px, py, R * 0.36 * (1.6 - 0.6 * on), on);
            });
            circle(x, y, R * (0.22 + 0.25 * merge + 0.03 * Math.sin(t * 9)), s.c1, 1, 3);
            dot(x, y, R * (0.08 + 0.22 * merge), s.c2, 0.9);
        }
    };

    function draw(t) {
        const s = SCANS[id], x = W / 2, y = H / 2 - 12, R = Math.min(W, H - 60) * 0.3;
        ctx.globalAlpha = 1; ctx.fillStyle = "#08100d"; ctx.fillRect(0, 0, W, H);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * 0.75);
        glow.addColorStop(0, s.bg); glow.addColorStop(1, "#08100d");
        ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
        ctx.save();
        DRAW[id](calm ? Math.min(2, t) : t, x, y, R, s);
        if (t >= s.lock) {
            const p = ramp(t, s.lock, s.dur);
            circle(x, y, R * (0.6 + p * 1.6), s.c2, 1 - p, 4);
            ctx.globalAlpha = 0.3 * (1 - ramp(t, s.lock, s.lock + 0.4)); ctx.fillStyle = s.c1; ctx.fillRect(0, 0, W, H);
        }
        const width = Math.min(W - 48, 320), left = x - width / 2, base = H - 20;
        const label = t >= s.lock ? "Análise concluída" : t < s.lock * 0.3 ? "Lendo dados" : t < s.lock * 0.75 ? "Analisando" : "Consolidando";
        ctx.globalAlpha = 1; ctx.fillStyle = "#f2f8f4"; ctx.font = "600 13px Inter, system-ui, sans-serif";
        ctx.textAlign = "left"; ctx.fillText(label, left, base - 10);
        ctx.textAlign = "right"; ctx.fillText(`${Math.round(ramp(t, 0, s.lock) * 100)}%`, left + width, base - 10);
        ctx.globalAlpha = 0.18; ctx.fillRect(left, base, width, 4);
        ctx.globalAlpha = 1; ctx.fillStyle = s.c1; ctx.fillRect(left, base, width * ramp(t, 0, s.lock), 4);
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
