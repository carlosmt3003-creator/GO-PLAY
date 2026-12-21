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

  const TWINS = ["66, 133, 244", "178, 120, 240"];
  const ORBIT = 2400; // tempo de uma volta dos gêmeos (ms)

  // Órbita elíptica: os dois ficam sempre em lados opostos
  function twinAt(i, time) {
    const a = (time / ORBIT) * Math.PI * 2 + i * Math.PI;
    const depth = (Math.sin(a) + 1) / 2; // 0 = atrás, 1 = na frente
    return {
      x: width / 2 + Math.cos(a) * width * 0.38,
      y: height / 2 + Math.sin(a) * height * 0.32,
      scale: 0.7 + depth * 0.6
    };
  }

  function glow(x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawTwins(time) {
    const a = twinAt(0, time), b = twinAt(1, time);
    const thread = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    thread.addColorStop(0, `rgba(${TWINS[0]}, 0.45)`);
    thread.addColorStop(0.5, `rgba(${TWINS[0]}, 0.04)`);
    thread.addColorStop(1, `rgba(${TWINS[1]}, 0.45)`);
    ctx.globalAlpha = clamp(time / 350);
    ctx.strokeStyle = thread;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    TWINS.forEach((rgb, i) => {
      for (let j = 22; j >= 0; j--) { // cauda de cometa
        const p = twinAt(i, time - j * 22 * direction);
        const k = 1 - j / 23;
        glow(p.x, p.y, radius * 2.4 * p.scale * k, rgb, 0.5 * k * clamp(time / 350));
      }
      const head = twinAt(i, time);
      glow(head.x, head.y, radius * 1.3 * head.scale, "255, 255, 255", 0.95 * clamp(time / 350));
    });
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    if (!REDUCED) drawTwins(elapsed);

    const size = radius * 6;
    const near = radius * 9;
    particles.forEach((p, i) => {
      const age = REDUCED ? FALL * 2 : elapsed - p.bornAt;
      if (age < 0) return;

      // Sai do gêmeo (um de cada vez) e faz uma curva até o encaixe
      const t = clamp(age / FALL);
      const k = 1 - Math.pow(1 - t, 3);
      const from = twinAt(i % 2, p.bornAt);
      const cx = width / 2, cy = height / 2;
      const x = (1 - k) * (1 - k) * from.x + 2 * (1 - k) * k * cx + k * k * p.x;
      const y = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * cy + k * k * p.y;

      // Acende quando um gêmeo passa perto
      let boost = 0;
      if (!REDUCED && t === 1) {
        for (let n = 0; n < 2; n++) {
          const tw = twinAt(n, elapsed);
          boost = Math.max(boost, clamp(1 - Math.hypot(tw.x - p.x, tw.y - p.y) / near));
        }
      }

      const s = size * (1 + boost * 0.4);
      ctx.globalAlpha = t < 1 || REDUCED ? 0.95 : 0.5 + boost * 0.5;
      ctx.drawImage(sprites[p.color], x - s / 2, y - s / 2, s, s);

      const lock = (age - FALL) / 500;
      if (!REDUCED && lock > 0 && lock < 1) {
        ctx.globalAlpha = 1 - lock;
        ctx.strokeStyle = COLORS[p.color];
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius * (1 + lock * 2), 0, Math.PI * 2);
        ctx.stroke();
      }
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

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    if (!REPEAT && t >= FULL * 2) { // fim: limpa a tela e para
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, width, height);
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
    draw(REDUCED ? INTRO : timeline(performance.now() - startedAt));
  }).observe(grid);

  sync();
})();
