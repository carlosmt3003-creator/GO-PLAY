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

  // Ligações entre vizinhos da grade (vertical e horizontal)
  const LINKS = [];
  for (let i = 0; i < TOTAL; i++) {
    if (i % ROWS < ROWS - 1) LINKS.push([i, i + 1]);
    if (i + ROWS < TOTAL) LINKS.push([i, i + ROWS]);
  }

  // Trajetória em espiral: do núcleo até o encaixe
  function position(p, t) {
    const k = 1 - Math.pow(1 - clamp(t), 3);
    const cx = width / 2, cy = height / 2;
    const dx = p.x - cx, dy = p.y - cy;
    const turn = (1 - k) * Math.PI * 1.6;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    return { x: cx + (dx * cos - dy * sin) * k, y: cy + (dx * sin + dy * cos) * k };
  }

  function glowDot(x, y, r, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${SCAN}, ${alpha})`);
    g.addColorStop(1, `rgba(${SCAN}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Núcleo com dois arcos girando em sentidos opostos
  function drawCore(elapsed, alpha) {
    const cx = width / 2, cy = height / 2;
    const base = Math.min(width, height) * 0.14;
    glowDot(cx, cy, base * 2.2, 0.45 * alpha);
    ctx.lineWidth = 1.5;
    [1, -1].forEach((dir, i) => {
      const a = (elapsed / 260) * dir;
      ctx.strokeStyle = `rgba(${SCAN}, ${0.8 * alpha})`;
      ctx.beginPath();
      ctx.arc(cx, cy, base * (1 + i * 0.45), a, a + Math.PI * 1.2);
      ctx.stroke();
    });
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    const ready = clamp((elapsed - INTRO) / 500);
    if (!REDUCED && ready < 1) drawCore(elapsed, 1 - ready);

    // Rede e pulsos de dados
    ctx.lineWidth = 1;
    LINKS.forEach(([a, b], i) => {
      const from = particles[a], to = particles[b];
      ctx.strokeStyle = `rgba(${SCAN}, ${0.12 * ready})`;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      if (REDUCED || !ready) return;
      const t = (elapsed / 900 + i * 0.37) % 3; // só parte das linhas pulsa por vez
      if (t < 1) glowDot(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t,
        radius * 1.4, 0.8 * Math.sin(t * Math.PI));
    });

    // Onda que sai do centro e acende os pontos
    const reach = Math.hypot(width, height) / 2;
    const wave = !REDUCED && ready ? (((elapsed - INTRO) / 1800) % 1) * reach * 1.5 : -999;
    if (wave > 0) {
      ctx.strokeStyle = `rgba(${SCAN}, ${0.35 * clamp(1 - wave / reach)})`;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, wave, 0, Math.PI * 2);
      ctx.stroke();
    }

    const size = radius * 6;
    for (const p of particles) {
      const age = elapsed - p.bornAt;
      if (age < 0) continue;
      const t = REDUCED ? 1 : clamp(age / FALL);
      const sprite = sprites[p.color];

      if (t < 1) { // rastro
        for (let j = 6; j >= 1; j--) {
          const q = position(p, t - j * 0.035);
          const s = size * (1 - j * 0.11);
          ctx.globalAlpha = 0.35 * (1 - j / 7);
          ctx.drawImage(sprite, q.x - s / 2, q.y - s / 2, s, s);
        }
      }

      const dist = Math.hypot(p.x - width / 2, p.y - height / 2);
      const glow = wave > dist ? Math.exp(-(wave - dist) / (reach * 0.25)) : 0;
      const q = position(p, t);
      const s = size * (1 + glow * 0.35);
      ctx.globalAlpha = t < 1 || REDUCED ? 0.95 : 0.55 + glow * 0.45;
      ctx.drawImage(sprite, q.x - s / 2, q.y - s / 2, s, s);

      const lock = (age - FALL) / 450; // anel de impacto ao encaixar
      if (!REDUCED && lock > 0 && lock < 1) {
        ctx.globalAlpha = 1 - lock;
        ctx.strokeStyle = COLORS[p.color];
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * (1 + lock * 2), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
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
