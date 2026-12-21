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
  const STAGGER = 55;
  const FALL = 520;
  const INTRO = STAGGER * (TOTAL - 1) + FALL;
  const SWEEP = 2200; // tempo de uma passada do scanner (ms)

  let width = 1, height = 1, radius = 4;
  let particles = [], sprites = {};
  let raf = 0, startedAt = 0, running = false;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const easeOutBack = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const easeInOut = t => -(Math.cos(Math.PI * t) - 1) / 2;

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

  // Posição do feixe: vai e volta, desacelerando nas bordas
  function beamAt(elapsed) {
    // A passada vertical final é desenhada pelo CSS principal do módulo.
    if (grid.classList.contains("is-final-scanning")) return null;
    const t = (elapsed - INTRO) / SWEEP;
    if (t < 0) return null;
    const pass = Math.floor(t);
    const p = easeInOut(t - pass);
    const dir = pass % 2 === 0 ? 1 : -1;
    return { x: (dir === 1 ? p : 1 - p) * width, dir };
  }

  function drawBeam({ x, dir }) {
    const trail = width * 0.22;
    const tail = x - dir * trail;
    const grad = ctx.createLinearGradient(tail, 0, x, 0);
    grad.addColorStop(0, `rgba(${SCAN}, 0)`);
    grad.addColorStop(1, `rgba(${SCAN}, 0.16)`);
    ctx.fillStyle = grad;
    ctx.fillRect(Math.min(tail, x), 0, trail, height);

    const line = ctx.createLinearGradient(0, 0, 0, height);
    line.addColorStop(0, `rgba(${SCAN}, 0)`);
    line.addColorStop(0.5, `rgba(${SCAN}, 0.9)`);
    line.addColorStop(1, `rgba(${SCAN}, 0)`);
    ctx.fillStyle = line;
    ctx.fillRect(x - 0.75, 0, 1.5, height);
  }

  function draw(elapsed) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    // Encaixes vazios: mostram a grade antes dos pontos chegarem
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = 1;
    for (const p of particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius + 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const beam = REDUCED ? null : beamAt(elapsed);
    if (beam) drawBeam(beam);

    const size = radius * 6;
    for (const p of particles) {
      const age = elapsed - p.bornAt;
      if (age < 0) continue;
      const t = clamp(age / FALL);
      const y = -radius + (p.y + radius) * easeOutBack(t);

      // Cada ponto acende quando o feixe passa e apaga suavemente
      let glow = 0;
      if (beam) {
        const behind = (beam.x - p.x) * beam.dir;
        if (behind >= 0) glow = Math.exp(-behind / (width * 0.18));
      }
      const scale = 1 + glow * 0.18;
      const s = size * scale;
      ctx.globalAlpha = t < 1 || REDUCED ? 0.9 : 0.42 + glow * 0.58;
      ctx.drawImage(sprites[p.color], p.x - s / 2, y - s / 2, s, s);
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
    grid.classList.contains("is-running") && grid.dataset.model === "claude";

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
