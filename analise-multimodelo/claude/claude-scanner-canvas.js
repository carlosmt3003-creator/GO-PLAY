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
  const DURATION = 900;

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
    const margin = width * 0.055;
    const span = Math.max(0, width - margin * 2);
    const spacing = PARTICLE_COUNT > 1 ? span / (PARTICLE_COUNT - 1) : 0;
    const radius = Math.max(2, Math.min(8, spacing * 0.24, height * 0.12));
    const y = height / 2;

    particles = Array.from({ length: PARTICLE_COUNT }, (_, order) => ({
      x: margin + spacing * order,
      y,
      radius,
      color: particleColor(order, PARTICLE_COUNT)
    }));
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
    draw(running ? performance.now() - startedAt : DURATION);
  }

  function draw(elapsed) {
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, width, height);

    const progress = REDUCED ? 1 : easeOut(elapsed / DURATION);
    const offsetX = width * (1 - progress);

    for (const particle of particles) {
      const x = particle.x + offsetX;
      if (x < -particle.radius || x > width + particle.radius) continue;

      ctx.save();
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 3;
      ctx.beginPath();
      ctx.arc(x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function loop() {
    const elapsed = performance.now() - startedAt;
    draw(elapsed);
    if (running && elapsed < DURATION) {
      raf = requestAnimationFrame(loop);
    } else {
      running = false;
      raf = 0;
      draw(DURATION);
    }
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    startedAt = performance.now();
    resize();
    if (REDUCED) {
      running = false;
      draw(DURATION);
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
