"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const LOGO_SRC = "../img/claude.png";
  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = { blue: "#2F81F7", red: "#F8494F", green: "#2EE59D" };
  const CREAM = "#F4E9DC";
  const WARM = "217, 119, 87";   // terracota
  const LIGHT = "244, 233, 220"; // creme
  const BG = "#050709";
  const COLUMNS = 5;
  const ROWS = 4;
  const TOTAL = COLUMNS * ROWS;

  // Linha do tempo (ms)
  const APPEAR = 700;    // logo surge
  const CONNECT = 1100;  // pontos saem da logo
  const ANALYZE = 2300;  // pulsos de análise
  const ORGANIZE = 3900; // pontos vão para a grade
  const SETTLED = 5300;  // tudo encaixado

  let width = 1, height = 1, radius = 4;
  let nodes = [], links = [], sprites = {};
  let raf = 0, startedAt = 0, running = false;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
  const easeInOut = t => {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  const logo = new Image();
  logo.onload = () => { if (running && REDUCED) draw(SETTLED); };
  logo.src = LOGO_SRC;

  const colorFor = order => {
    const d = ((order * 53) % TOTAL) / TOTAL;
    return d < 0.5 ? "blue" : d < 0.95 ? "red" : "green";
  };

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
      Object.entries({ ...COLORS, cream: CREAM })
        .map(([name, hex]) => [name, makeSprite(hex, dpr)])
    );

    nodes = Array.from({ length: TOTAL }, (_, i) => {
      const a = i * 2.39996; // ângulo áureo: espalha bem os pontos
      const d = Math.sqrt((i + 4) / (TOTAL + 3));
      return {
        sx: width / 2 + Math.cos(a) * d * width * 0.45,
        sy: height / 2 + Math.sin(a) * d * height * 0.43,
        gx: cw * (Math.floor(i / ROWS) + 0.5),
        gy: ch * ((i % ROWS) + 0.5),
        color: colorFor(i)
      };
    });

    // Liga cada ponto aos 2 vizinhos mais próximos
    const seen = new Set();
    links = [];
    nodes.forEach((n, i) => {
      nodes
        .map((m, j) => ({ j, d: Math.hypot(m.sx - n.sx, m.sy - n.sy) }))
        .filter(o => o.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .forEach(({ j }) => {
          const a = Math.min(i, j), b = Math.max(i, j);
          if (seen.has(a + "-" + b)) return;
          seen.add(a + "-" + b);
          links.push([a, b]);
        });
    });
  }

  function glow(x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function arc(x, y, r, from, length, rgb, alpha) {
    ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, from, from + length);
    ctx.stroke();
  }

  function position(i, elapsed) {
    const n = nodes[i];
    const out = easeOut((elapsed - CONNECT - i * 30) / 700);
    const move = easeInOut((elapsed - ORGANIZE - i * 25) / 900);
    const drift = (1 - move) * out * 3;
    const x = lerp(width / 2, n.sx, out) + Math.sin(elapsed / 500 + i) * drift;
    const y = lerp(height / 2, n.sy, out) + Math.cos(elapsed / 600 + i * 2) * drift;
    return { x: lerp(x, n.gx, move), y: lerp(y, n.gy, move), out, move };
  }

  function drawNetwork(elapsed, points) {
    const fade = 1 - clamp((elapsed - ORGANIZE) / 600);
    if (fade <= 0) return;
    ctx.lineWidth = 1;
    links.forEach(([a, b], i) => {
      const grow = easeOut((elapsed - CONNECT - 400 - i * 25) / 450);
      if (!grow) return;
      const p = points[a], q = points[b];
      ctx.strokeStyle = `rgba(${WARM}, ${0.45 * fade})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(lerp(p.x, q.x, grow), lerp(p.y, q.y, grow));
      ctx.stroke();

      if (elapsed < ANALYZE) return;
      const t = (elapsed / 600 + i * 0.41) % 2;
      if (t < 1) {
        glow(lerp(p.x, q.x, t), lerp(p.y, q.y, t), radius * 1.6,
          LIGHT, 0.9 * Math.sin(t * Math.PI) * fade);
      }
    });
  }

  function drawNodes(elapsed, points) {
    const size = radius * 6;
    const reach = Math.hypot(width, height) / 2;
    const idle = elapsed > SETTLED && !REDUCED;
    const wave = idle ? (((elapsed - SETTLED) / 2000) % 1) * reach * 1.5 : -1;

    points.forEach((p, i) => {
      if (!p.out) return;
      const n = nodes[i];
      const analyzing = elapsed > ANALYZE && elapsed < ORGANIZE;
      const flash = analyzing
        ? Math.pow(Math.max(0, Math.sin(elapsed / 220 + i * 2.1)), 10) : 0;
      const dist = Math.hypot(p.x - width / 2, p.y - height / 2);
      const hit = wave > dist ? Math.exp(-(wave - dist) / (reach * 0.25)) : 0;
      const s = size * (1 + flash * 0.6 + hit * 0.3);
      const alpha = idle ? 0.65 + hit * 0.35 : 0.95;

      // creme durante a análise, depois a cor do resultado
      ctx.globalAlpha = alpha * p.out * (1 - p.move);
      ctx.drawImage(sprites.cream, p.x - s / 2, p.y - s / 2, s, s);
      ctx.globalAlpha = alpha * p.move;
      ctx.drawImage(sprites[n.color], p.x - s / 2, p.y - s / 2, s, s);
      ctx.globalAlpha = 1;

      if (flash > 0.3) {
        ctx.lineWidth = 1;
        arc(p.x, p.y, radius * (1.6 + flash), 0, Math.PI * 2, WARM, flash);
      }

      const lock = (elapsed - ORGANIZE - i * 25 - 900) / 450;
      if (!REDUCED && lock > 0 && lock < 1) {
        ctx.globalAlpha = 1 - lock;
        ctx.strokeStyle = COLORS[n.color];
        ctx.beginPath();
        ctx.arc(n.gx, n.gy, radius * (1 + lock * 2), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });
  }

  // Logo no centro que depois vira selo no canto
  function drawLogo(elapsed) {
    const big = Math.min(width, height) * 0.32;
    const sealR = clamp(Math.min(width / COLUMNS, height / ROWS) * 0.17, 7, 18);
    const move = easeInOut((elapsed - ORGANIZE) / 900);
    const appear = easeOut(elapsed / APPEAR);
    const breath = REDUCED ? 1 : 1 + Math.sin(elapsed / 320) * 0.05 * (1 - move);
    const x = lerp(width / 2, width - sealR - 3, move);
    const y = lerp(height / 2, sealR + 3, move);
    const size = lerp(big * (0.7 + 0.3 * appear) * breath, sealR * 1.2, move);

    ctx.globalCompositeOperation = "lighter";
    glow(x, y, size * 1.3, WARM, 0.45 * appear * (1 - move * 0.6));

    // Radar: dois anéis girando em sentidos opostos
    const a = REDUCED ? 0 : elapsed / 300;
    ctx.lineWidth = 1.5;
    arc(x, y, lerp(big * 0.75, sealR, move), a, Math.PI * 1.3, WARM, 0.9 * appear);
    arc(x, y, big * 0.98, -a * 0.8, Math.PI * 0.8, LIGHT, 0.5 * appear * (1 - move));

    ctx.globalCompositeOperation = "source-over";
    if (!logo.complete || !logo.naturalWidth) return;
    const k = size / Math.max(logo.naturalWidth, logo.naturalHeight);
    const w = logo.naturalWidth * k, h = logo.naturalHeight * k;
    ctx.globalAlpha = appear;
    ctx.drawImage(logo, x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 1;
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    const points = nodes.map((_, i) => position(i, elapsed));
    drawNetwork(elapsed, points);
    drawNodes(elapsed, points);
    drawLogo(elapsed);
  }

  function loop(now) {
    if (!running) return;
    draw(Math.max(0, now - startedAt));
    raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    startedAt = performance.now();
    resize();
    if (REDUCED) return draw(SETTLED);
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
    draw(REDUCED ? SETTLED : performance.now() - startedAt);
  }).observe(grid);

  sync();
})();
