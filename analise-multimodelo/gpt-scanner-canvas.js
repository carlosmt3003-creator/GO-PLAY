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
    const INTRO_DURATION = 1.25;
    const SCAN_DURATION = 3.0;
    const FADE_DURATION = .95;
    let particles = [];
    let rows = 1;
    let width = 1;
    let height = 1;
    let frame = 0;
    let startedAt = 0;
    let running = false;

    function colorFor(index) {
        const slot = index % 100;
        if (slot < 48) return BLUE;
        if (slot < 95) return RED;
        return GREEN;
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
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

        // A malha permanece alinhada; a primeira fase revela cada linha em ordem.
        const columns = Math.max(30, Math.min(58, Math.round(width / 7)));
        rows = Math.max(18, Math.min(32, Math.round(height / 6)));
        const gapX = width / (columns + 1);
        const gapY = height / (rows + 1);
        particles = Array.from({ length: columns * rows }, (_, index) => {
            const row = Math.floor(index / columns);
            const column = index % columns;
            return {
                baseX: gapX * (column + 1),
                baseY: gapY * (row + 1),
                row,
                phase: ((index * 41) % 360) * Math.PI / 180,
                radius: .75 + ((index * 17) % 10) * .085,
                color: colorFor(index)
            };
        });
    }

    function draw(timestamp) {
        if (!running) return;
        if (!startedAt) startedAt = timestamp;
        const elapsed = reducedMotion ? INTRO_DURATION + SCAN_DURATION : (timestamp - startedAt) / 1000;
        const building = elapsed < INTRO_DURATION;
        const buildProgress = clamp(elapsed / INTRO_DURATION, 0, 1);
        const scanElapsed = Math.max(0, elapsed - INTRO_DURATION);
        const scanProgress = clamp(scanElapsed / SCAN_DURATION, 0, 1);
        const fadeProgress = clamp((scanElapsed - SCAN_DURATION) / FADE_DURATION, 0, 1);
        const fade = 1 - fadeProgress;
        const scanX = building ? -width * .2 : width * (-.14 + scanProgress * 1.28);
        const scanY = building ? height * .5 : height * (.5 + Math.sin(scanElapsed * .85) * .4);

        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(5, 7, 9, .36)";
        ctx.fillRect(0, 0, width, height);

        if (!building && scanProgress < 1) {
            const beam = ctx.createLinearGradient(scanX - 58, 0, scanX + 58, 0);
            beam.addColorStop(0, "rgba(111,66,255,0)");
            beam.addColorStop(.5, "rgba(184,139,255,.38)");
            beam.addColorStop(1, "rgba(111,66,255,0)");
            ctx.fillStyle = beam;
            ctx.fillRect(scanX - 58, 0, 116, height);
        }

        for (const particle of particles) {
            // Revelação linha por linha, do topo para a base, antes do scanner.
            const lineProgress = buildProgress * rows - particle.row;
            const reveal = reducedMotion ? 1 : clamp(lineProgress * 2.4, 0, 1);
            if (reveal <= 0) continue;

            const waveX = building || reducedMotion
                ? 0
                : Math.sin(scanElapsed * 1.25 + particle.baseY * .04 + particle.phase) * 4;
            const waveY = building || reducedMotion
                ? 0
                : Math.cos(scanElapsed * 1.05 + particle.baseX * .03 + particle.phase) * 3;
            const x = particle.baseX + waveX;
            const y = particle.baseY + waveY;
            const focusX = building || scanProgress >= 1 ? 0 : Math.exp(-((x - scanX) ** 2) / (width * width * .006));
            const focusY = building || scanProgress >= 1 ? 0 : Math.exp(-((y - scanY) ** 2) / (height * height * .01)) * .72;
            const focus = Math.min(1, focusX + focusY);
            const pulse = reducedMotion ? .2 : .15 + Math.sin(scanElapsed * 3.6 + particle.phase) * .045;
            const alpha = reveal * fade * Math.min(1, pulse + focus * .76);
            const radius = particle.radius + focus * 1.2;

            ctx.globalAlpha = alpha * .2;
            ctx.fillStyle = particle.color;
            ctx.beginPath();
            ctx.arc(x, y, radius * 3.25, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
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
    }

    new MutationObserver(() => {
        if (grid.classList.contains("is-running")) start();
        else stop();
    }).observe(grid, { attributes: true, attributeFilter: ["class"] });

    new ResizeObserver(resize).observe(grid);
    window.addEventListener("resize", resize, { passive: true });
})();
