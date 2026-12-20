(() => {
    "use strict";

    const grid = document.getElementById("historyGrid");
    const canvas = document.getElementById("gptParticleCanvas");
    if (!grid || !canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const BLUE = "#1677FF";
    const RED = "#FF263D";
    const GREEN = "#20E85A";
    const PURPLE = "#9B72FF";

    // A entrada permanece igual: linhas ordenadas antes do scanner.
    const INTRO_DURATION = 1.3;
    const SCAN_DURATION = 2.5;
    const FADE_DURATION = 2.0;
    const SCAN_START = INTRO_DURATION;
    const SCAN_END = SCAN_START + SCAN_DURATION;
    const FADE_END = SCAN_END + FADE_DURATION;

    let particles = [];
    let rows = 1;
    let width = 1;
    let height = 1;
    let frame = 0;
    let startedAt = 0;
    let running = false;

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function easeOut(value) {
        const t = clamp(value, 0, 1);
        return 1 - ((1 - t) ** 3);
    }

    function colorFor(index) {
        const slot = index % 100;
        if (slot < 48) return BLUE;
        if (slot < 95) return RED;
        return GREEN;
    }

    // Jitter determinístico: muda a sequência entre partículas sem perder a repetibilidade.
    function noise(index, salt = 0) {
        const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
        return value - Math.floor(value);
    }

    function resize() {
        const rect = grid.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const columns = Math.max(30, Math.min(58, Math.round(width / 7)));
        rows = Math.max(18, Math.min(32, Math.round(height / 6)));
        const gapX = width / (columns + 1);
        const gapY = height / (rows + 1);

        particles = Array.from({ length: columns * rows }, (_, index) => {
            const row = Math.floor(index / columns);
            const column = index % columns;
            const entryJitter = noise(index, 1) * .075;
            const exitJitter = noise(index, 2);
            return {
                baseX: gapX * (column + 1),
                baseY: gapY * (row + 1),
                row,
                phase: noise(index, 3) * Math.PI * 2,
                radius: .75 + noise(index, 4) * .77,
                color: colorFor(index),
                entryAt: row / rows * .92 + entryJitter,
                fadeAt: SCAN_END + exitJitter * 1.35,
                fadeDuration: .48 + noise(index, 5) * .25
            };
        });
    }

    function drawScannerBeam(scanX) {
        // Halo contínuo de aproximadamente 90px, roxo e sem alterar o fundo.
        const halo = ctx.createLinearGradient(scanX - 45, 0, scanX + 45, 0);
        halo.addColorStop(0, "rgba(111,66,255,0)");
        halo.addColorStop(.42, "rgba(145,100,255,.14)");
        halo.addColorStop(.5, "rgba(196,161,255,.42)");
        halo.addColorStop(.58, "rgba(145,100,255,.14)");
        halo.addColorStop(1, "rgba(111,66,255,0)");
        ctx.fillStyle = halo;
        ctx.fillRect(scanX - 45, 0, 90, height);

        // Núcleo fino e brilhante da linha, com 2px de largura.
        ctx.save();
        ctx.shadowColor = "rgba(173,126,255,.95)";
        ctx.shadowBlur = 13;
        ctx.fillStyle = PURPLE;
        ctx.fillRect(scanX - 1, 0, 2, height);
        ctx.shadowBlur = 4;
        ctx.fillStyle = "rgba(238,225,255,.98)";
        ctx.fillRect(scanX, 0, 1, height);
        ctx.restore();
    }

    function draw(timestamp) {
        if (!running) return;
        if (!startedAt) startedAt = timestamp;

        const elapsed = reducedMotion
            ? FADE_END + .05
            : (timestamp - startedAt) / 1000;
        const building = elapsed < INTRO_DURATION;
        const buildProgress = clamp(elapsed / INTRO_DURATION, 0, 1);
        const scanProgress = clamp((elapsed - SCAN_START) / SCAN_DURATION, 0, 1);
        const fading = elapsed >= SCAN_END;
        const scanX = -45 + scanProgress * (width + 90);

        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(5, 7, 9, .36)";
        ctx.fillRect(0, 0, width, height);

        if (!building && !fading) drawScannerBeam(scanX);

        for (const particle of particles) {
            const lineProgress = buildProgress * rows - particle.row;
            const reveal = reducedMotion ? 1 : easeOut(clamp(lineProgress, 0, 1));
            if (reveal <= 0) continue;

            const waveX = building || reducedMotion
                ? 0
                : Math.sin(elapsed * 5.2 + particle.baseY * .04 + particle.phase) * 2.2;
            const waveY = building || reducedMotion
                ? 0
                : Math.cos(elapsed * 4.4 + particle.baseX * .03 + particle.phase) * 1.8;
            const x = particle.baseX + waveX;
            const y = particle.baseY + waveY;
            const passed = !building && x <= scanX;
            const distance = Math.abs(x - scanX);
            const proximity = !building && !fading
                ? Math.exp(-((distance ** 2) / (2 * 24 ** 2)))
                : 0;
            const pulse = reducedMotion
                ? 0
                : (Math.sin(elapsed * 8 + particle.phase) + 1) * .5;
            const passedGlow = passed && !fading ? .22 + pulse * .1 : 0;
            const focus = Math.max(proximity, passedGlow);

            let fade = 1;
            if (elapsed >= particle.fadeAt) {
                fade = 1 - easeOut((elapsed - particle.fadeAt) / particle.fadeDuration);
            }
            if (elapsed >= FADE_END) fade = 0;
            if (fade <= 0) continue;

            const alpha = reveal * fade * (.22 + focus * .78);
            const radius = particle.radius * (1 + focus * .28) * (1 - (1 - fade) * .16);
            const glowRadius = radius * (3.1 + focus * 2.2);

            ctx.save();
            ctx.globalAlpha = alpha * (.18 + focus * .28);
            ctx.fillStyle = particle.color;
            ctx.shadowColor = particle.color;
            ctx.shadowBlur = 4 + focus * 17;
            ctx.beginPath();
            ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            ctx.shadowBlur = focus > .05 ? 5 + focus * 13 : 0;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        ctx.globalAlpha = 1;
        frame = requestAnimationFrame(draw);
    }

    function start() {
        if (running) return;
        running = true;
        startedAt = 0;
        resize();
        frame = requestAnimationFrame(draw);
    }

    function stop() {
        running = false;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        ctx.clearRect(0, 0, width, height);
        ctx.globalAlpha = 1;
    }

    new MutationObserver(() => {
        if (grid.classList.contains("is-running")) start();
        else stop();
    }).observe(grid, { attributes: true, attributeFilter: ["class"] });

    new ResizeObserver(resize).observe(grid);
    window.addEventListener("resize", resize, { passive: true });
})();
