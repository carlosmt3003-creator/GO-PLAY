"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_SRC = "../img/gemini.png";
  const END = 7400;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, parts = [], stars = [];
  let raf = 0, startedAt = 0, running = false, run = 0;
  let art = null, points = [], size = { w: 1, h: 1, R: 1 };

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const makeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  // azul, violeta, rosa e branco
  const sprites = ["66,133,244", "155,114,203", "217,101,112", "200,225,255"].map(rgb => {
    const c = makeCanvas(48, 48), g = c.getContext("2d");
    const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.17, `rgba(${rgb},1)`);
    grad.addColorStop(0.45, `rgba(${rgb},0.22)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 48, 48);
    return c;
  });
  const shine = makeCanvas(1, 1);

  /* ---------- imagem ---------- */

  const loadLogo = new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = LOGO_SRC;
  });

  function textArt() {
    const c = makeCanvas(600, 220), g = c.getContext("2d");
    g.fillStyle = "#c8e1ff";
    g.font = "600 150px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Gemini", 300, 115);
    return c;
  }

  // remove fundo sólido e lê os pixels da imagem
  function sample(source) {
    const sw = source.naturalWidth || source.width || 300;
    const sh = source.naturalHeight || source.height || 300;
    const k = 600 / Math.max(sw, sh);
    const c = makeCanvas(Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k)));
    const g = c.getContext("2d");
    g.drawImage(source, 0, 0, c.width, c.height);
    const data = g.getImageData(0, 0, c.width, c.height);
    const d = data.data;
    const bg = [d[0], d[1], d[2]], solid = d[3] > 200;
    const found = [];
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (solid && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 50) d[i + 3] = 0;
        if (d[i + 3] > 120 && x % 3 === 0 && y % 3 === 0) found.push({ x: x / c.width - 0.5, y: y / c.height - 0.5 });
      }
    }
    g.putImageData(data, 0, 0);
    return { canvas: c, found };
  }

  function prepare(img) {
    let result;
    try { result = sample(img || textArt()); }
    catch { result = sample(textArt()); }
    if (!result.found.length) result = sample(textArt());
    art = result.canvas;
    points = result.found;
    shine.width = art.width;
    shine.height = art.height;
  }

  /* ---------- cena ---------- */

  function build() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const ratio = art.width / art.height;
    const h = Math.min(height * 0.6, (width * 0.6) / ratio);
    size = { w: h * ratio, h, R: Math.min(width * 0.44, height * 0.85) };

    const total = width < 500 ? 650 : 1100;
    parts = Array.from({ length: total }, (_, i) => {
      const pt = points[Math.floor(((i * 0.618034) % 1) * points.length)];
      const radius = Math.pow(Math.random(), 0.7);
      return {
        hx: pt.x * size.w, hy: pt.y * size.h,
        radius,
        // dois braços de galáxia, como gêmeos
        angle: (i % 2) * Math.PI + radius * 4.6 + (Math.random() - 0.5) * 0.7,
        lift: (Math.random() - 0.5) * 0.12 * (1 - radius),
        orbit: Math.random() * TAU,
        delay: Math.random(),
        tone: i % 11 === 0 ? 3 : radius < 0.33 ? 0 : radius < 0.66 ? 1 : 2
      };
    });

    stars = Array.from({ length: 70 }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      r: 0.4 + Math.random() * 0.9, p: Math.random() * TAU
    }));
  }

  function dot(x, y, r, tone, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprites[tone], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#04040d";
    ctx.fillRect(0, 0, width, height);
    const life = phase(t, 0, 900) * (1 - phase(t, 6500, END));
    ctx.globalCompositeOperation = "lighter";

    // nebulosas
    [["66,133,244", -1], ["217,101,112", 1]].forEach(([rgb, side]) => {
      const x = width / 2 + side * Math.cos(t / 1800) * width * 0.22;
      const y = height / 2 + side * Math.sin(t / 1300) * height * 0.2;
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, width * 0.45);
      cloud.addColorStop(0, `rgba(${rgb},${0.2 * life})`);
      cloud.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, width, height);
    });

    for (const s of stars) dot(s.x, s.y, s.r, 3, (0.35 + 0.3 * Math.sin(t / 400 + s.p)) * life);
  }

  function swarm(t) {
    const hidden = phase(t, 1400, 2000) * (1 - phase(t, 2900, 3150));
    const collapse = inOut(phase(t, 6000, 6800));
    const wave = t > 4300 && t < 5900 ? phase(t, 4300, 5900) * 1.15 : -1;
    const cx = width / 2, cy = height / 2;

    for (const p of parts) {
      const gather = outCubic(phase(t, p.delay * 350, 1000 + p.delay * 500));
      const morph = inOut(phase(t, 3000 + p.delay * 300, 4100 + p.delay * 300));

      // entrada em órbitas que se fecham
      const a = p.orbit + (1 - gather) * 3;
      const far = Math.max(width, height) * 0.6 * (1 - gather);
      let x = p.hx * gather + Math.cos(a) * far;
      let y = p.hy * gather + Math.sin(a) * far;
      let r = 1.3, tone = p.tone;
      let alpha = 0.9 * gather * (1 - hidden * 0.92);

      if (morph > 0) {
        const spin = p.angle + t / 1700 + (1 - p.radius) * t / 2600 + collapse * 4;
        const d = p.radius * size.R * (1 - collapse);
        const gx = Math.cos(spin) * d;
        const gy = Math.sin(spin) * d * 0.42 + p.lift * size.R;
        const tilt = -0.18;
        const burst = 1 + Math.sin(morph * Math.PI) * 0.5;
        x = mix(x, gx * Math.cos(tilt) - gy * Math.sin(tilt), morph) * burst;
        y = mix(y, gx * Math.sin(tilt) + gy * Math.cos(tilt), morph) * burst;
        const front = (Math.sin(spin) + 1) / 2;
        r = mix(r, 0.5 + front * 1.1, morph);
        alpha = mix(alpha, 0.35 + front * 0.55, morph);
        if (wave > 0 && Math.abs(p.radius - wave) < 0.05) { tone = 3; r *= 1.9; alpha = 1; }
      }
      dot(cx + x, cy + y, r, tone, alpha * (1 - phase(t, 6700, 6950)));
    }

    // núcleo brilhante da galáxia
    const core = phase(t, 3600, 4400) * (1 - phase(t, 6700, 7000));
    dot(cx, cy, size.R * 0.09 * (1 + Math.sin(t / 250) * 0.08), 3, core * 0.8);
  }

  function rings(t) {
    const list = [1600, 1950, 2300].map((s, i) => [phase(t, s, s + 1300), i]);
    list.push([phase(t, 6700, END), 0]);
    for (const [p, i] of list) {
      if (p <= 0 || p >= 1) continue;
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.strokeStyle = ["#4285f4", "#9b72cb", "#d96570"][i];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, size.h * 0.2 + outCubic(p) * width * 0.5, 0, TAU);
      ctx.stroke();
    }
  }

  function logo(t, still) {
    const show = still ? 1 : phase(t, 1100, 1900) * (1 - phase(t, 3000, 3400));
    if (show <= 0) return;
    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);

    const s = mix(-0.4, 1.4, inOut(phase(t, 1900, 2900))) * shine.width;
    const band = g.createLinearGradient(s - 100, 0, s + 100, 70);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, "rgba(255,255,255,0.85)");
    band.addColorStop(1, "rgba(255,255,255,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    const k = still ? 1 : mix(0.8, 1, outCubic(phase(t, 1100, 2300))) + 0.18 * phase(t, 3000, 3400);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(120,150,255,0.95)";
    ctx.shadowBlur = 36;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "lighter";
  }

  function draw(t) {
    background(t);
    if (t < END) {
      rings(t);
      swarm(t);
      logo(t, false);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gemini";

  const notifyEnded = () =>
    grid.dispatchEvent(new CustomEvent("goplay:gemini-animation-ended"));

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    draw(t);
    if (t < END) raf = requestAnimationFrame(loop);
    else notifyEnded();
  }

  function still() {
    background(1000);
    logo(1000, true);
    ctx.globalAlpha = 1;
  }

  async function start() {
    const id = ++run;
    running = true;
    startedAt = 0;
    const img = await loadLogo;
    if (id !== run || !running) return;
    if (!art) prepare(img);
    build();
    if (REDUCED) {
      still();
      notifyEnded();
      return;
    }
    startedAt = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    run++;
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!running || !art) return;
    build();
    if (REDUCED) still();
    else draw(performance.now() - startedAt);
  }).observe(grid);

  sync();
})();
