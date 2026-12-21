"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const scannerAudio = new Audio("./audio/audios_juntos.mp3?v=2026122024");
  scannerAudio.preload = "auto";
  scannerAudio.loop = false;
  scannerAudio.volume = 0.38;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  // Cor de energia de cada IA (RGB). "all" = modo conjunto, com quatro braços
  const THEMES = {
    gpt: ["120, 200, 255"],
    claude: ["255, 150, 90"],
    gemini: ["170, 125, 255"],
    deepseek: ["70, 110, 255"],
    all: ["120, 200, 255", "255, 150, 90", "170, 125, 255", "70, 110, 255"]
  };
  const DOTS = ["#2f81f7", "#f8494f", "#2ee59d"];

  // Linha do tempo (ms)
  const T = { in: 1900, burst: 2200, grid: 3100, out: 4500, end: 5600 };

  let w = 1, h = 1, dpr = 1, dots = [], dust = [], sprites = [];
  let theme = THEMES.gpt, model = "", raf = 0, t0 = 0, running = false;

  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = v => v * v * (3 - 2 * v);
  const outQuart = v => 1 - Math.pow(1 - v, 4);
  const rand = n => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5; return s - Math.floor(s); };

  function sprite(hex) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const halo = g.createRadialGradient(32, 32, 6, 32, 32, 32);
    halo.addColorStop(0, hex + "99");
    halo.addColorStop(1, hex + "00");
    g.fillStyle = halo;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = hex;
    g.beginPath();
    g.arc(32, 32, 11, 0, Math.PI * 2);
    g.fill();
    return c;
  }
  sprites = DOTS.map(sprite);

  function resize() {
    const rect = grid.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      dots.push({
        i, j, n,
        x: gx * (i + 0.5) - w / 2,
        y: gy * (j + 0.5) - h / 2,
        r: Math.min(gx, gy) * 0.22,
        color: Math.floor(rand(n) * 3)
      });
    }
    dots.rows = rows;
    dust = Array.from({ length: 160 }, (_, n) => ({
      arm: n % 4,
      delay: rand(n) * 800,
      spread: (rand(n + 500) - 0.5) * 0.7,
      size: 0.6 + rand(n + 900) * 1.6
    }));
  }

  function glow(x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Galáxia: poeira caindo em espiral para o núcleo
  function drawVortex(t, cx, cy) {
    const reach = Math.hypot(w, h) * 0.55;
    ctx.lineCap = "round";
    for (const p of dust) {
      const k = clamp((t - p.delay) / (T.in - p.delay));
      if (k <= 0 || k >= 1) continue;
      const at = q => {
        const dist = reach * (1 - q * q);
        const a = p.arm * Math.PI / 2 + p.spread + q * 5.5;
        return [cx + Math.cos(a) * dist, cy + Math.sin(a) * dist * 0.65];
      };
      const [x1, y1] = at(Math.max(0, k - 0.06));
      const [x2, y2] = at(k);
      ctx.strokeStyle = `rgba(${theme[p.arm % theme.length]}, ${Math.min(1, k * 2.5)})`;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  function drawCore(t, cx, cy) {
    const base = Math.min(w, h) * 0.12;
    const charge = clamp(t / T.burst);
    const fade = 1 - clamp((t - T.burst) / 300);
    if (fade <= 0) return;
    const pulse = 1 + Math.sin(t * t / 90000) * 0.15 * charge; // acelera
    theme.forEach((rgb, k) => {
      const a = t / 300 + (k * Math.PI * 2) / theme.length;
      const off = theme.length > 1 ? base * 0.5 * (1 - charge) : 0;
      glow(cx + Math.cos(a) * off, cy + Math.sin(a) * off,
        base * (1 + charge * 1.6) * pulse, rgb, 0.65 * charge * fade);
    });
    glow(cx, cy, base * charge * pulse, "255, 255, 255", 0.9 * fade);
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(${theme[k % theme.length]}, ${fade * clamp(t / 400) * 0.7})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, base * (1.3 + k * 0.45) * pulse, base * (0.5 + k * 0.2),
        t / (500 + k * 200) * (k % 2 ? -1 : 1), 0, Math.PI * 1.6);
      ctx.stroke();
    }
  }

  // Grade em 3D: rotação leve e perspectiva
  function project(x, y, z, yaw) {
    const rx = x * Math.cos(yaw) + z * Math.sin(yaw);
    const rz = z * Math.cos(yaw) - x * Math.sin(yaw);
    const s = 700 / (700 + rz);
    return { x: w / 2 + rx * s, y: h / 2 + y * s, s };
  }

  function drawGrid(t) {
    const scan = clamp((t - T.grid) / (T.out - T.grid));
    const yaw = REDUCED ? 0 : Math.sin(scan * Math.PI * 2) * 0.22;
    const beam = scan * w * 1.3 - w * 0.65;
    const points = dots.map(d => {
      const fly = REDUCED ? 1 : outQuart(clamp((t - T.burst - rand(d.n + 7) * 200) / 700));
      const back = REDUCED ? 0 : ease(clamp((t - T.out - rand(d.n + 3) * 300) / 700));
      const k = fly * (1 - back);
      const swirl = (1 - fly) * 2.5 + back * 3;
      const c = Math.cos(swirl), s = Math.sin(swirl);
      const lit = scan > 0 && d.x < beam ? Math.exp(-(beam - d.x) / (w * 0.16)) : 0;
      const p = project((d.x * c - d.y * s) * k, (d.x * s + d.y * c) * k,
        (1 - k) * -200 - lit * 45, yaw);
      return { ...p, d, lit, k };
    });

    // Fios de luz entre vizinhas, por onde o scanner acabou de passar
    ctx.lineWidth = 1;
    const rows = dots.rows;
    points.forEach((a, n) => {
      if (a.lit < 0.08) return;
      [points[n + rows], a.d.j < rows - 1 ? points[n + 1] : null].forEach(b => {
        if (!b) return;
        ctx.strokeStyle = `rgba(${theme[a.d.i % theme.length]}, ${a.lit * 0.55})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });
    });

    for (const p of points) {
      const size = p.d.r * 5.8 * p.s * (1 + p.lit * 0.45) * (0.4 + 0.6 * p.k);
      ctx.globalAlpha = clamp(p.k * 4) * (REDUCED ? 1 : 0.65 + p.lit * 0.35);
      ctx.drawImage(sprites[p.d.color], p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;

    if (!REDUCED && scan > 0 && scan < 1) {
      const top = project(beam, -h / 2, -45, yaw), bottom = project(beam, h / 2, -45, yaw);
      [[9, 0.12], [3, 0.35], [1, 1]].forEach(([width, a]) => {
        ctx.strokeStyle = `rgba(${theme[0]}, ${a})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bottom.x, bottom.y);
        ctx.stroke();
      });
    }
  }

  function draw(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);
    if (t >= T.end) return;
    ctx.globalCompositeOperation = "lighter";

    if (REDUCED) return drawGrid(T.grid);

    const cx = w / 2, cy = h / 2;
    if (t < T.in) drawVortex(t, cx, cy);
    drawCore(t, cx, cy);

    // Onda de choque
    const boom = (t - T.burst) / 700;
    if (boom > 0 && boom < 1) {
      glow(cx, cy, Math.max(w, h) * 0.6, "255, 255, 255", 0.45 * Math.pow(1 - boom, 3));
      theme.forEach((rgb, k) => {
        ctx.strokeStyle = `rgba(${rgb}, ${1 - boom})`;
        ctx.lineWidth = 3 * (1 - boom);
        ctx.beginPath();
        ctx.arc(cx, cy, boom * (1 - k * 0.12) * Math.hypot(w, h) * 0.6, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    if (t >= T.burst) drawGrid(t);

    // Ponto final que se apaga
    const last = clamp((t - (T.end - 400)) / 400);
    if (last > 0) glow(cx, cy, 40 * (1 - last), theme[0], 0.9);
  }

  function playAudio() {
    try {
      scannerAudio.pause();
      scannerAudio.currentTime = 0;
      const promise = scannerAudio.play();
      if (promise?.catch) promise.catch(() => {});
    } catch (_) { /* Falha de áudio não interrompe a animação. */ }
  }

  function stopAudio() {
    try {
      scannerAudio.pause();
      scannerAudio.currentTime = 0;
    } catch (_) { /* O áudio pode ainda não estar carregado. */ }
  }

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    stopAudio();
    grid.dispatchEvent(new CustomEvent("goplay:all-ias-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - t0);
    draw(t);
    if (t < T.end) raf = requestAnimationFrame(loop);
    else finish();
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    t0 = performance.now();
    theme = THEMES[model];
    resize();
    draw(0);
    if (REDUCED) {
      finish();
      return;
    }
    playAudio();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    stopAudio();
  }

  function sync() {
    const next = grid.dataset.model;
    const active = grid.classList.contains("is-running") && next === "all";
    if (!active) { if (running) stop(); return; }
    if (running && next === model) return;
    model = next;
    start();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!running) return;
    resize();
    draw(REDUCED ? 0 : performance.now() - t0);
  }).observe(grid);

  grid.addEventListener("goplay:shared-scanner-stop-audio", stopAudio);

  sync();
})();
