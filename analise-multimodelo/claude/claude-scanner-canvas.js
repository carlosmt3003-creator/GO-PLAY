"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_SRC = "../img/claude.png";
  const SETTLED = 6800;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, parts = [];
  let raf = 0, startedAt = 0, running = false, run = 0;
  let art = null, points = [], size = { w: 1, h: 1, R: 1 };

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const makeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  const sprites = ["217,119,87", "245,158,66", "244,233,220"].map(rgb => {
    const c = makeCanvas(48, 48), g = c.getContext("2d");
    const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(255,250,244,1)");
    grad.addColorStop(0.17, `rgba(${rgb},1)`);
    grad.addColorStop(0.45, `rgba(${rgb},0.2)`);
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
    g.fillStyle = "#f4e9dc";
    g.font = "600 150px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Claude", 300, 115);
    return c;
  }

  // remove fundo sólido e clareia logos escuras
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
    let light = 0, count = 0;

    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (solid && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 60) d[i + 3] = 0;
        if (d[i + 3] > 120) {
          light += 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2];
          count++;
          if (x % 3 === 0 && y % 3 === 0) found.push({ x: x / c.width - 0.5, y: y / c.height - 0.5 });
        }
      }
    }
    g.putImageData(data, 0, 0);
    if (count && light / count < 70) {
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#f4e9dc";
      g.fillRect(0, 0, c.width, c.height);
    }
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
    size = { w: h * ratio, h, R: Math.min(height * 0.3, width * 0.26) };

    const total = width < 500 ? 600 : 1000;
    parts = Array.from({ length: total }, (_, i) => {
      const pt = points[Math.floor(((i * 0.618034) % 1) * points.length)];
      return {
        hx: pt.x * size.w, hy: pt.y * size.h,
        u: (i / total) * TAU,
        v: (i * 0.618034 % 1) * TAU,
        band: i % 5,
        along: Math.random(), delay: Math.random(),
        tone: i % 9 === 0 ? 2 : i % 2
      };
    });
  }

  function dot(x, y, r, tone, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprites[tone], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0b0705";
    ctx.fillRect(0, 0, width, height);
    const breath = 0.26 + Math.sin(t / 700) * 0.04;
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(217,119,87,${breath * phase(t, 0, 900)})`);
    halo.addColorStop(1, "rgba(217,119,87,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  // anel de luz em 3D
  function torus(p, t) {
    const spin = t / 1600, tilt = 1.02;
    const u = p.u + spin;
    const tube = 0.34 + 0.09 * Math.sin(p.u * 5 - t / 300);
    const ring = 1 + tube * Math.cos(p.v + t / 700);
    const x = Math.cos(u) * ring;
    const z = Math.sin(u) * ring;
    const y = tube * Math.sin(p.v + t / 700);
    const sy = y * Math.cos(tilt) - z * Math.sin(tilt);
    const depth = y * Math.sin(tilt) + z * Math.cos(tilt);
    const scale = 4 / (4 - depth);
    return { x: x * size.R * scale * 1.25, y: sy * size.R * scale, d: clamp((depth + 1.3) / 2.6) };
  }

  // órbitas finais, que ficam girando em volta da logo
  function orbit(p, t) {
    const lane = p.band % 3;
    const turn = (lane * Math.PI) / 3;
    const a = p.u * 3 + t / (1400 + lane * 300) * (lane === 1 ? -1 : 1);
    const x = Math.cos(a) * size.R * 1.55;
    const y = Math.sin(a) * size.R * 0.45;
    return {
      x: x * Math.cos(turn) - y * Math.sin(turn),
      y: x * Math.sin(turn) + y * Math.cos(turn),
      d: (Math.sin(a) + 1) / 2
    };
  }

  function swarm(t) {
    const hidden = phase(t, 1400, 2000) * (1 - phase(t, 2900, 3150));
    const scan = t > 4200 && t < 5700 ? mix(-1.3, 1.3, phase(t, 4200, 5700)) * size.R : 1e9;
    const idle = t > SETTLED ? ((t - SETTLED) % 2600) / 2600 : -1;
    const reach = size.R * 2;
    const cx = width / 2, cy = height / 2;

    for (const p of parts) {
      const gather = outCubic(phase(t, p.delay * 350, 1000 + p.delay * 500));
      const morph = inOut(phase(t, 3000 + p.delay * 400, 4000 + p.delay * 400));
      const rest = inOut(phase(t, 5600 + p.delay * 500, 6500 + p.delay * 300));

      // entrada em fitas de luz, pelos dois lados
      const side = p.band % 2 ? 1 : -1;
      const fx = side * width * (0.55 + p.along * 0.5);
      const fy = (p.band - 2) * height * 0.18 + Math.sin(p.along * 9 + p.band) * height * 0.12;
      let x = mix(fx, p.hx, gather);
      let y = mix(fy, p.hy, gather) + Math.sin(gather * Math.PI) * Math.sin(p.along * 9) * height * 0.16;

      let r = 1.3, alpha = 0.9 * gather * (1 - hidden * 0.92), tone = p.tone;

      if (morph > 0) {
        const a = torus(p, t);
        const burst = 1 + Math.sin(morph * Math.PI) * 0.5;
        x = mix(x, a.x, morph) * burst;
        y = mix(y, a.y, morph) * burst;
        r = mix(r, 0.5 + a.d * 1.4, morph);
        alpha = mix(alpha, 0.18 + a.d * 0.75, morph);
        if (Math.abs(x - scan) < 14) { tone = 2; r *= 1.8; alpha = 1; }
      }
      if (rest > 0) {
        if (p.u * 1000 % 3 > 1.4) alpha *= 1 - rest;   // deixa as órbitas limpas
        const o = orbit(p, t);
        x = mix(x, o.x, rest);
        y = mix(y, o.y, rest);
        r = mix(r, 0.4 + o.d * 0.9, rest);
        alpha *= mix(1, 0.35 + o.d * 0.6, rest);
        if (idle >= 0 && Math.abs(Math.hypot(x, y) - idle * reach) < 10) { tone = 2; r *= 1.7; }
      }
      dot(cx + x, cy + y, r, tone, alpha);
    }
  }

  function rings(t) {
    const list = [1600, 1950, 2300].map(s => phase(t, s, s + 1300));
    if (t > SETTLED) list.push(((t - SETTLED) % 2600) / 2600);
    for (const p of list) {
      if (p <= 0 || p >= 1) continue;
      ctx.globalAlpha = (1 - p) * 0.4;
      ctx.strokeStyle = "#e8a07f";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, size.h * 0.3 + outCubic(p) * size.R * 2.4, 0, TAU);
      ctx.stroke();
    }
  }

  function logo(t, still) {
    const first = phase(t, 1100, 1900) * (1 - phase(t, 3000, 3400));
    const back = phase(t, 6000, SETTLED);
    const show = still ? 1 : Math.max(first, back);
    if (show <= 0) return;

    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);
    const sweep = t > SETTLED ? phase((t - SETTLED) % 2600, 0, 1100) : inOut(phase(t, 1900, 2900));
    const s = mix(-0.4, 1.4, sweep) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 70);
    band.addColorStop(0, "rgba(255,248,238,0)");
    band.addColorStop(0.5, "rgba(255,248,238,0.85)");
    band.addColorStop(1, "rgba(255,248,238,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    let k = mix(0.86, 1, outCubic(phase(t, 1100, 2200))) + 0.15 * phase(t, 3000, 3400);
    if (still || back > 0) k = 0.62 + Math.sin(t / 700) * 0.02;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(217,119,87,0.95)";
    ctx.shadowBlur = 34;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    background(t);
    rings(t);
    swarm(t);
    logo(t, false);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function still() {
    background(SETTLED);
    logo(SETTLED, true);
    ctx.globalAlpha = 1;
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "claude";

  function loop(now) {
    if (!running) return;
    draw(Math.max(0, now - startedAt));
    raf = requestAnimationFrame(loop);
  }

  async function start() {
    const id = ++run;
    running = true;
    startedAt = 0;
    const img = await loadLogo;
    if (id !== run || !running) return;
    if (!art) prepare(img);
    build();
    if (REDUCED) return still();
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
  }).observe(grid);

  sync();
})();
