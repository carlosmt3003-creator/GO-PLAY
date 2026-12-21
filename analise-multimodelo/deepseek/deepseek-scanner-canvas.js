"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  if (!grid || !canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = {
    blue: "#2563eb",
    red: "#ef3340",
    green: "#4ade80"
  };
  const T_FILL = 3000;
  const T_PAUSE = 500;
  const T_CLEAN = 1700;
  const T_END = 5200;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let path = [];
  let raf = 0;
  let startedAt = 0;
  let running = false;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const easeOut = value => 1 - Math.pow(1 - clamp(value), 3);
  const smooth = value => value * value * (3 - 2 * value);
  const particleColor = (order, total) => {
    // Usa a quantidade real de partículas para garantir a proporção também em telas menores.
    const distribution = ((order * 53) % total) / total;
    if (distribution < 0.48) return COLORS.blue;
    if (distribution < 0.95) return COLORS.red;
    return COLORS.green;
  };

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

  function buildParticles() {
    const cols = width < 360 ? 10 : 13;
    const rows = Math.max(5, Math.round(height / 28));
    const cellW = width / cols;
    const cellH = height / rows;
    particles = [];
    path = [];

    for (let col = 0; col < cols; col += 1) {
      const descending = col % 2 === 1;
      for (let step = 0; step < rows; step += 1) {
        const row = descending ? step : rows - 1 - step;
        const x = cellW * (col + 0.5) + (Math.random() - 0.5) * cellW * 0.16;
        const y = cellH * (row + 0.5) + (Math.random() - 0.5) * cellH * 0.16;
        const order = col * rows + step;
        const radius = Math.max(2, Math.min(cellW, cellH) * (0.16 + Math.random() * 0.055));
        const bornAt = (order / Math.max(1, cols * rows - 1)) * (T_FILL - 250);
        particles.push({
          x, y, radius, bornAt,
          color: particleColor(order, cols * rows),
          phase: Math.random() * Math.PI * 2,
          drift: Math.random() * Math.PI * 2,
          cleanDelay: Math.random() * 90,
          burstAt: 0
        });
        path.push(particles[particles.length - 1]);
      }
    }
  }

  function drawBackground() {
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, width, height);
  }

  function drawPath(t) {
    if (t >= T_FILL || path.length < 2) return;
    const visible = Math.floor(clamp(t / (T_FILL - 250)) * path.length);
    if (visible < 2) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < visible; i += 1) ctx.lineTo(path[i].x, path[i].y);
    ctx.strokeStyle = "rgba(116, 143, 255, .28)";
    ctx.lineWidth = 0.65;
    ctx.shadowColor = "rgba(77, 107, 254, .45)";
    ctx.shadowBlur = 4;
    ctx.stroke();
    ctx.restore();
  }

  function drawBurst(p, elapsed) {
    if (!p.burstAt) return;
    const progress = (elapsed - p.burstAt) / 420;
    if (progress <= 0 || progress >= 1) return;
    ctx.save();
    ctx.globalAlpha = (1 - progress) * 0.72;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.2 * (1 - progress) + 0.3;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (1.5 + progress * 4.4), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawScanner(elapsed) {
    const cleanStart = T_FILL + T_PAUSE;
    if (elapsed < cleanStart || elapsed > cleanStart + T_CLEAN) return;
    const progress = clamp((elapsed - cleanStart) / T_CLEAN);
    const x = width + 10 - progress * (width + 20);
    ctx.save();
    ctx.strokeStyle = "rgba(190, 224, 255, .95)";
    ctx.lineWidth = 1.5;
    ctx.shadowColor = "#5ca8ff";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
    ctx.restore();
  }

  function draw(elapsed) {
    drawBackground();
    const cleanStart = T_FILL + T_PAUSE;
    const cleanProgress = elapsed < cleanStart ? 0 : clamp((elapsed - cleanStart) / T_CLEAN);
    const scannerX = width + 10 - cleanProgress * (width + 20);

    drawPath(elapsed);

    for (const particle of particles) {
      const birth = REDUCED ? 1 : easeOut((elapsed - particle.bornAt) / 300);
      if (birth <= 0) continue;

      const ahead = cleanProgress > 0 ? clamp((particle.x - scannerX) / 34) : 0;
      const passed = cleanProgress > 0 && particle.x > scannerX;
      if (passed && !particle.burstAt) particle.burstAt = elapsed;
      const vanish = passed ? 0 : 1;
      const pause = elapsed >= T_FILL && elapsed < cleanStart ? 1 + Math.sin(elapsed / 360 + particle.phase) * 0.08 : 1;
      const anticipation = ahead * ahead;
      const radius = particle.radius * (0.72 + birth * 0.28 + anticipation * 0.18) * pause;
      const alpha = birth * vanish;
      if (alpha <= 0) {
        drawBurst(particle, elapsed);
        continue;
      }

      const floatY = elapsed >= T_FILL && elapsed < cleanStart
        ? Math.sin(elapsed / 500 + particle.drift) * 1.5
        : 0;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 4 + anticipation * 13 + (elapsed >= T_FILL && elapsed < cleanStart ? 3 : 0);
      ctx.beginPath();
      ctx.arc(particle.x, particle.y + floatY, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawBurst(particle, elapsed);
    }

    drawScanner(elapsed);
  }

  function loop() {
    const elapsed = performance.now() - startedAt;
    draw(elapsed);
    if (running && elapsed < T_END) raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    resize();
    particles.forEach(particle => { particle.burstAt = 0; });
    running = true;
    startedAt = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
  }

  function isDeepSeekRunning() {
    return grid.classList.contains("is-running") && grid.dataset.model === "deepseek";
  }

  new MutationObserver(() => {
    const active = isDeepSeekRunning();
    if (active && !running) start();
    if (!active && running) stop();
  }).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (grid.offsetParent) resize();
  }).observe(grid);
  window.addEventListener("resize", resize);
  resize();
})();
