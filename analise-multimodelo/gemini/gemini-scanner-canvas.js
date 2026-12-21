"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = { blue: "#2F81F7", red: "#F8494F", green: "#2EE59D" };
  const BG = "#050709";
  const SCAN = "150, 200, 255";
  const COLUMNS = 5;
  const ROWS = 4;
  const TOTAL = COLUMNS * ROWS;
  const STAGGER = 70;
  const FALL = 900;
  const INTRO = STAGGER * (TOTAL - 1) + FALL;

  let width = 1, height = 1, radius = 4;
  let particles = [], sprites = {};
  let raf = 0, startedAt = 0, running = false;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

  const colorFor = order => {
    const d = ((order * 53) % TOTAL) / TOTAL;
    return d < 0.5 ? "blue" : d < 0.95 ? "red" : "green";
  };

  // Brilho desenhado uma vez só (bem mais leve que shadowBlur a cada quadro)
  function makeSprite(color, dpr) {
    const size = radius * 6;
    const c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const mid = size / 2;
    const halo = g.createRadialGradient(mid, mid, radius * 0.6, mid, mid, mid);
    halo.addColorStop(0, color + "66");
    halo.addColorStop(1, color + "00");
    g.fillStyle = halo;
    g.fillRect(0, 0, size, size);
    g.fillStyle = color;
    g.beginPath();
    g.arc(mid, mid, radius, 0, Math.PI * 2);
    g.fill();
    return c;
  }

  function resize() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cw = width / COLUMNS, ch = height / ROWS;
    radius = clamp(Math.min(cw * 0.15, ch * 0.14), 2, 8);
    sprites = Object.fromEntries(
      Object.entries(COLORS).map(([name, hex]) => [name, makeSprite(hex, dpr)])
    );
    particles = Array.from({ length: TOTAL }, (_, i) => ({
      x: cw * (Math.floor(i / ROWS) + 0.5),
      y: ch * ((i % ROWS) + 0.5),
      color: colorFor(i),
      bornAt: i * STAGGER
    }));
  }

  const AURORA = ["66, 133, 244", "155, 114, 242", "217, 101, 160"];
  const CROSS = 1600; // tempo da primeira travessia da onda (ms)
  const CYCLE = 3200; // intervalo das ondas seguintes (ms)

  // Posição horizontal da frente da aurora
  function front(elapsed) {
    const t = elapsed < CROSS ? elapsed / CROSS : ((elapsed - CROSS) % CYCLE) / CROSS;
    return -width * 0.3 + t * width * 1.6;
  }

  // Faixas onduladas com degradê, somando luz onde se cruzam
  function drawAurora(x, time) {
    AURORA.forEach((rgb, i) => {
      const band = width * 0.24;
      const center = y => x - i * width * 0.09
        + Math.sin((y / height) * 5 + time / 420 + i * 2) * width * 0.06;
      for (let y = 0; y < height; y += 3) {
        const c = center(y);
        const g = ctx.createLinearGradient(c - band, 0, c + band * 0.5, 0);
        g.addColorStop(0, `rgba(${rgb}, 0)`);
        g.addColorStop(0.65, `rgba(${rgb}, 0.3)`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(c - band, y, band * 1.5, 3);
      }
    });
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    const x = front(elapsed);
    if (!REDUCED) drawAurora(x, elapsed);

    const size = radius * 6;
    for (const p of particles) {
      // momento em que a onda passa por este ponto, com leve atraso por linha
      const bornAt = CROSS * (p.x + width * 0.3) / (width * 1.6) + (p.y / height) * 180;
      const age = REDUCED ? 5000 : elapsed - bornAt;
      if (age < 0) continue;

      const t = clamp(age / 700);
      // gota: cai, passa um pouco e balança até parar
      const bounce = 1 - Math.exp(-5 * t) * Math.cos(t * 11);
      const y = p.y - radius * 4 * (1 - bounce);
      const wobble = REDUCED ? 0 : Math.sin(t * 18) * (1 - t) * 0.45;
      const near = REDUCED ? 0 : Math.exp(-Math.pow((x - p.x) / (width * 0.14), 2));
      const w = size * (1 - wobble) * (1 + near * 0.25);
      const h = size * (1 + wobble) * (1 + near * 0.25);

      ctx.globalAlpha = REDUCED ? 0.95 : clamp(t * 3) * (0.6 + near * 0.4);
      ctx.drawImage(sprites[p.color], p.x - w / 2, y - h / 2, w, h);

      const ripple = (age - 180) / 600;
      if (!REDUCED && ripple > 0 && ripple < 1) {
        ctx.globalAlpha = 0.7 * (1 - ripple);
        ctx.strokeStyle = COLORS[p.color];
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, radius * (1 + ripple * 2.5), radius * (0.6 + ripple * 1.4), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!running) return;
    draw(now - startedAt);
    raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    startedAt = performance.now();
    resize();
    if (REDUCED) return draw(INTRO);
    draw(0);
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gemini";

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!isActive()) return;
    resize();
    draw(REDUCED ? INTRO : performance.now() - startedAt);
  }).observe(grid);

  sync();
})();
