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
  const STAGGER = 110;
  const FALL = 900;
  const INTRO = 2200; // carga + explosão + voo (ms)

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

  const CHARGE = 1100;  // estrela brilhando e girando antes de explodir (ms)
  const FLIGHT = 900;   // voo das partículas até a grade (ms)

  function glow(x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Estrela de quatro pontas finas
  function drawStar(r, angle, alpha) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#EAF6FF";
    ctx.beginPath();
    ctx.moveTo(0, -r);
    for (let i = 1; i <= 4; i++) {
      const tip = (i * Math.PI) / 2 - Math.PI / 2;
      const mid = tip - Math.PI / 4;
      ctx.quadraticCurveTo(Math.cos(mid) * r * 0.12, Math.sin(mid) * r * 0.12,
        Math.cos(tip) * r, Math.sin(tip) * r);
    }
    ctx.fill();
    ctx.restore();
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    const cx = width / 2, cy = height / 2;
    const big = Math.min(width, height) * 0.32;
    const after = elapsed - CHARGE;

    if (!REDUCED && after < 350) {
      const c = clamp(elapsed / CHARGE);
      const burst = clamp(after / 350);
      const fade = clamp(elapsed / 250) * (1 - burst);
      glow(cx, cy, big * (0.8 + c * 0.8), "130, 180, 255", 0.55 * fade);
      drawStar(big * (0.25 + 0.75 * c + burst), c * c * Math.PI * 2, fade);
    }

    // Clarão e anel da explosão
    const boom = after / 700;
    if (!REDUCED && boom > 0 && boom < 1) {
      glow(cx, cy, big * (1 + boom * 2), "190, 215, 255", 0.7 * (1 - boom));
      ctx.strokeStyle = `rgba(190, 215, 255, ${1 - boom})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, boom * Math.hypot(width, height) * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    const size = radius * 6;
    particles.forEach((p, i) => {
      const age = REDUCED ? FLIGHT * 2 : after - (i % ROWS) * 40;
      if (age <= 0) return;
      const t = clamp(age / FLIGHT);
      const k = 1 - Math.pow(1 - t, 4);
      const swirl = (1 - k) * 1.8;
      const dx = p.x - cx, dy = p.y - cy;
      const at = f => ({
        x: cx + (dx * Math.cos(swirl) - dy * Math.sin(swirl)) * f,
        y: cy + (dx * Math.sin(swirl) + dy * Math.cos(swirl)) * f
      });

      if (t < 1) { // faíscas atrás de cada bolinha
        for (let j = 1; j <= 5; j++) {
          const q = at(Math.max(0, k - j * 0.05 * (1 - t)));
          glow(q.x, q.y, radius * 1.4, "190, 215, 255", 0.3 * (1 - t) * (1 - j / 6));
        }
      }
      const q = at(k);
      ctx.globalAlpha = t < 1 || REDUCED ? 1
        : 0.75 + 0.2 * Math.sin(elapsed / 180 + i);
      ctx.drawImage(sprites[p.color], q.x - size / 2, q.y - size / 2, size, size);
      ctx.globalAlpha = 1;
    });
  }

  const FULL = INTRO + 900;   // ida: grade completa + pequena pausa
  const REPEAT = false;       // true = repete o ciclo enquanto o scanner estiver ativo

  // Depois da ida, o tempo anda para trás: gêmeos invertem e as bolinhas voltam
  function timeline(t) {
    if (REPEAT) t %= FULL * 2;
    return t < FULL ? t : Math.max(0, FULL * 2 - t);
  }

  let direction = 1; // 1 = ida, -1 = volta (a cauda acompanha)

  function notifyAnimationEnded() {
    grid.dispatchEvent(new CustomEvent("goplay:gemini-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    if (!REPEAT && t >= FULL * 2) { // fim: limpa a tela e para
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, width, height);
      notifyAnimationEnded();
      return;
    }
    direction = (REPEAT ? t % (FULL * 2) : t) < FULL ? 1 : -1;
    draw(timeline(t));
    raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    direction = 1;
    startedAt = performance.now();
    resize();
    if (REDUCED) {
      draw(INTRO);
      notifyAnimationEnded();
      return;
    }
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
    draw(REDUCED ? INTRO : timeline(performance.now() - startedAt));
  }).observe(grid);

  sync();
})();
