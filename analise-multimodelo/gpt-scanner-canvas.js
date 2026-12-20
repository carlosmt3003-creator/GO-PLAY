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
    let particles = [];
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

        // Mais partículas em telas grandes, com limite seguro para celulares.
        const columns = Math.max(30, Math.min(58, Math.round(width / 7)));
        const rows = Math.max(18, Math.min(32, Math.round(height / 6)));
        const gapX = width / (columns + 1);
        const gapY = height / (rows + 1);
        particles = Array.from({ length: columns * rows }, (_, index) => {
            const row = Math.floor(index / columns);
            const column = index % columns;
            return {
                baseX: gapX * (column + 1),
                baseY: gapY * (row + 1),
                phase: ((index * 41) % 360) * Math.PI / 180,
                radius: .75 + ((index * 17) % 10) * .085,
                color: colorFor(index)
            };
        });
    }

    function draw(timestamp) {
        if (!running) return;
        if (!startedAt) startedAt = timestamp;
        const elapsed = reducedMotion ? 0 : (timestamp - startedAt) / 1000;
        const cycle = (elapsed % 5.2) / 5.2;
        const scanX = width * (-.15 + cycle * 1.3);
        const scanY = height * (.5 + Math.sin(elapsed * .85) * .4);

        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(5, 7, 9, .36)";
        ctx.fillRect(0, 0, width, height);

        const beam = ctx.createLinearGradient(scanX - 58, 0, scanX + 58, 0);
        beam.addColorStop(0, "rgba(22,119,255,0)");
        beam.addColorStop(.5, "rgba(34,232,90,.14)");
        beam.addColorStop(1, "rgba(255,38,61,0)");
        ctx.fillStyle = beam;
        ctx.fillRect(scanX - 58, 0, 116, height);

        for (const particle of particles) {
            const waveX = reducedMotion ? 0 : Math.sin(elapsed * 1.25 + particle.baseY * .04 + particle.phase) * 4;
            const waveY = reducedMotion ? 0 : Math.cos(elapsed * 1.05 + particle.baseX * .03 + particle.phase) * 3;
            const x = particle.baseX + waveX;
            const y = particle.baseY + waveY;
            const focusX = Math.exp(-((x - scanX) ** 2) / (width * width * .006));
            const focusY = Math.exp(-((y - scanY) ** 2) / (height * height * .01)) * .72;
            const focus = Math.min(1, focusX + focusY);
            const pulse = reducedMotion ? .2 : .15 + Math.sin(elapsed * 3.6 + particle.phase) * .045;
            const alpha = Math.min(1, pulse + focus * .76);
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
