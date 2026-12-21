"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = ["#3288ff", "#ff536d", "#31e57b"];
  const BACK = "#232c38";          // verso das peças
  const FLIP = 420;                // duração de cada virada (ms)
  const GO = 600;                  // início do dominó
  const SPREAD = 1800;             // tempo para atravessar a grade
  const RETURN = 3500;             // início do dominó de volta
  const END = RETURN + SPREAD + FLIP; // tela limpa (~5,7 s)

  let w = 1, h = 1, dots = [], seeds = [];
  let raf = 0, t0 = 0, running = false;

  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = v => v * v * (3 - 2 * v);

  function resize() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cols = w < 340 ? 10 : 14, rows = Math.max(4, Math.round(h / 34));
    const gx = w / cols, gy = h / rows;
    dots = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const n = i * rows + j;
      seeds[n] ??= Math.floor(Math.random() * 3); // cor não muda ao redimensionar
      dots.push({
        x: gx * (i + 0.5),
        y: gy * (j + 0.5),
        r: Math.min(gx, gy) * 0.32,
        c: COLORS[seeds[n]],
        order: (i + j) / Math.max(1, cols + rows - 2) // diagonal
      });
    }
  }

  function draw(t) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);
    if (t >= END) return;

    for (const d of dots) {
      const up = REDUCED ? 1 : clamp((t - GO - d.order * SPREAD) / FLIP);
      const down = REDUCED ? 0 : clamp((t - RETURN - (1 - d.order) * SPREAD) / FLIP);
      const enter = REDUCED ? 1 : ease(clamp((t - d.order * 300) / 300));
      const alpha = enter * (1 - clamp((down - 0.6) / 0.4));
      if (alpha <= 0) continue;

      const turning = down > 0 ? down : up;
      const front = down > 0 ? down < 0.5 : up >= 0.5;
      const squash = Math.max(0.06, Math.abs(Math.cos(ease(turning) * Math.PI)));
      const lift = Math.sin(turning * Math.PI);
      const r = d.r * (0.6 + 0.4 * enter) * (1 + lift * 0.22);
      const y = d.y - lift * d.r * 0.8;

      // brilho em volta das peças viradas
      if (front) {
        ctx.fillStyle = d.c;
        ctx.globalAlpha = alpha * (0.14 + lift * 0.2);
        ctx.beginPath();
        ctx.ellipse(d.x, y, r * squash * 1.7, r * 1.7, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = front ? d.c : BACK;
      ctx.beginPath();
      ctx.ellipse(d.x, y, r * squash, r, lift * -0.5, 0, Math.PI * 2);
      ctx.fill();

      // reflexo que varre a grade completa
      const shine = (t - GO - SPREAD - FLIP - d.order * 400) / 300;
      if (!REDUCED && shine > 0 && shine < 1) {
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = alpha * Math.sin(shine * Math.PI) * 0.45;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - t0);
    draw(t);
    if (t < END) raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    t0 = performance.now();
    seeds = [];
    resize();
    draw(0);
    if (!REDUCED) raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gpt";

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!isActive()) return;
    resize();
    draw(REDUCED ? 0 : performance.now() - t0);
  }).observe(grid);

  sync();
})();
