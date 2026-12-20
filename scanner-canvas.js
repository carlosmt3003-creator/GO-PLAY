(() => {
    "use strict";

    const scanner = document.getElementById("colorScanner");
    const canvas = document.getElementById("scannerCanvas");
    if (!scanner || !canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const colors = {
        blue: "#1677FF",
        red: "#FF263D",
        green: "#20E85A"
    };

    let particles = [];
    let width = 0;
    let height = 0;
    let animationFrame = 0;
    let startedAt = 0;
    let running = false;

    function colorFor(index) {
        const slot = index % 100;
        if (slot < 48) return colors.blue;
        if (slot < 95) return colors.red;
        return colors.green;
    }

    function resizeCanvas() {
        const rect = scanner.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(1, rect.width);
        height = Math.max(1, rect.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Grade densa, mas limitada para preservar CPU/GPU em celulares.
        const columns = Math.max(20, Math.min(38, Math.floor(width / 13)));
        const rows = Math.max(12, Math.min(24, Math.floor(height / 10)));
        const gapX = width / (columns + 1);
        const gapY = height / (rows + 1);
        particles = [];

        for (let row = 0; row < rows; row += 1) {
            for (let column = 0; column < columns; column += 1) {
                const index = row * columns + column;
                const phase = ((index * 37) % 100) / 100;
                particles.push({
                    x: gapX * (column + 1),
                    y: gapY * (row + 1),
                    radius: 1.15 + ((index * 17) % 10) / 10,
                    phase,
                    color: colorFor(index)
                });
            }
        }
    }

    function draw(timestamp) {
        if (!running) return;
        if (!startedAt) startedAt = timestamp;

        const elapsed = reducedMotion ? 0 : (timestamp - startedAt) / 1000;
        const cycle = (elapsed % 2.4) / 2.4;
        const scanProgress = cycle <= 0.5 ? cycle * 2 : 2 - cycle * 2;
        const scanY = height * (0.08 + scanProgress * 0.84);

        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(5, 7, 9, .28)";
        ctx.fillRect(0, 0, width, height);

        const beam = ctx.createLinearGradient(0, scanY - 22, 0, scanY + 22);
        beam.addColorStop(0, "rgba(22, 119, 255, 0)");
        beam.addColorStop(.5, "rgba(32, 232, 90, .16)");
        beam.addColorStop(1, "rgba(255, 38, 61, 0)");
        ctx.fillStyle = beam;
        ctx.fillRect(0, scanY - 22, width, 44);

        for (const particle of particles) {
            const distance = Math.abs(particle.y - scanY);
            const highlight = Math.exp(-(distance * distance) / (height * height * .004));
            const pulse = reducedMotion ? .18 : .12 + Math.sin(elapsed * 5 + particle.phase * 6.28) * .04;
            const alpha = Math.min(1, pulse + highlight * .82);
            const radius = particle.radius + highlight * 1.25;

            ctx.globalAlpha = alpha * .22;
            ctx.fillStyle = particle.color;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, radius * 3.1, 0, Math.PI * 2);
            ctx.fill();

            ctx.globalAlpha = alpha;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalAlpha = 1;
        animationFrame = window.requestAnimationFrame(draw);
    }

    function start() {
        if (running) return;
        running = true;
        startedAt = 0;
        resizeCanvas();
        animationFrame = window.requestAnimationFrame(draw);
    }

    function stop() {
        running = false;
        if (animationFrame) window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
        ctx.clearRect(0, 0, width, height);
    }

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(scanner);
    window.addEventListener("resize", resizeCanvas, { passive: true });

    new MutationObserver(() => {
        if (scanner.hidden) stop();
        else start();
    }).observe(scanner, { attributes: true, attributeFilter: ["hidden"] });

    if (!scanner.hidden) start();
})();
