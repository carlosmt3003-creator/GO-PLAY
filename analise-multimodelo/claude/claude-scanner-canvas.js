"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  if (!grid || !canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = {
    blue: "#1677FF",
    red: "#FF3030",
    green: "#00E676"
  };
  const PARTICLE_COUNT = 20;
  const COLUMNS = 5;
  const ROWS = 4;
  const STAGGER_MS = 90;
  const FALL_DURATION = 560;
  const PULSE_DURATION = 1450;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let raf = 0;
  let startedAt = 0;
  let running = false;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const easeOut = value => 1 - Math.pow(1 - clamp(value), 3);

  const particleColor = (order, total) => {
    const distribution = ((order * 53) % total) / total;
    if (distribution < 0.50) return COLORS.blue;
    if (distribution < 0.95) return COLORS.red;
    return COLORS.green;
  };

  function buildParticles() {
    const cellWidth = width / COLUMNS;
    const cellHeight = height / ROWS;
    const radius = Math.max(2, Math.min(8, cellWidth * 0.16, cellHeight * 0.14));

    particles = Array.from({ length: PARTICLE_COUNT }, (_, order) => {
      const column = Math.floor(order / ROWS);
      const row = order % ROWS;
      return {
        x: cellWidth * (column + 0.5),
        targetY: cellHeight * (row + 0.5),
        radius,
        color: particleColor(order, PARTICLE_COUNT),
        bornAt: order * STAGGER_MS,
        fallDuration: FALL_DURATION + row * 32,
        phase: order * 0.71
      };
    });
  }

  function resize() {
    const rect = grid.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildParticles();
    draw(running ? performance.now() - startedAt : 0);
  }

  function draw(elapsed) {
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, width, height);

    for (const particle of particles) {
      if (elapsed < particle.bornAt) continue;

      const fallElapsed = elapsed - particle.bornAt;
      const fallProgress = easeOut(fallElapsed / particle.fallDuration);
      const y = -particle.radius + (particle.targetY + particle.radius) * fallProgress;
      const landed = fallElapsed >= particle.fallDuration;
      const pulseProgress = landed && !REDUCED
        ? Math.sin(((fallElapsed - particle.fallDuration) / PULSE_DURATION) * Math.PI * 2 + particle.phase)
        : 1;
      const opacity = landed ? 0.08 + (pulseProgress + 1) * 0.46 : 0.68 + fallProgress * 0.32;

      ctx.save();
      ctx.globalAlpha = clamp(opacity);
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 1.5 + clamp(opacity) * 3.5;
      ctx.beginPath();
      ctx.arc(particle.x, y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function loop() {
    if (!running) return;
    draw(performance.now() - startedAt);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    startedAt = performance.now();
    resize();
    if (REDUCED) {
      running = false;
      draw(STAGGER_MS * (PARTICLE_COUNT - 1) + FALL_DURATION + (ROWS - 1) * 32);
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function isClaudeRunning() {
    return grid.classList.contains("is-running") && grid.dataset.model === "claude";
  }

  new MutationObserver(() => {
    const active = isClaudeRunning();
    if (active && !running) start();
    if (!active && running) stop();
  }).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (isClaudeRunning()) resize();
  }).observe(grid);

  window.addEventListener("resize", () => {
    if (isClaudeRunning()) resize();
  });
})();
