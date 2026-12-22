"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_BASE = "../img/deepseek";
  const LOGO_EXTS = [".png", ".webp", ".svg", ".jpg", ".jpeg"];
  const END = 7200;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, particles = [], plankton = [];
  let raf = 0, startedAt = 0, running = false, run = 0;
  let art = null, points = [], box = { x: 0, y: 0, w: 1, h: 1 };

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);

  const makeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  // brilhos pré-desenhados (muito mais leve que shadowBlur)
  const sprites = ["77,107,254", "56,189,248", "186,230,253"].map(rgb => {
    const c = makeCanvas(48, 48), g = c.getContext("2d");
    const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, `rgba(${rgb},1)`);
    grad.addColorStop(0.45, `rgba(${rgb},0.25)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 48, 48);
    return c;
  });
  const shine = makeCanvas(1, 1);

  /* ---------- imagem ---------- */

  const loadLogo = new Promise(resolve => {
    let i = 0;
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (++i < LOGO_EXTS.length) img.src = LOGO_BASE + LOGO_EXTS[i];
      else resolve(null);
    };
    img.src = LOGO_BASE + LOGO_EXTS[0];
  });

  function textArt() {
    const c = makeCanvas(600, 160), g = c.getContext("2d");
    g.fillStyle = "#4d6bfe";
    g.font = "700 108px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("DeepSeek", 300, 84);
    return c;
  }

  // lê os pixels da imagem; remove fundo sólido, se houver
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
        if (solid && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 40) d[i + 3] = 0;
        if (d[i + 3] > 120 && x % 3 === 0 && y % 3 === 0) found.push({ x: x / c.width, y: y / c.height });
      }
    }
    g.putImageData(data, 0, 0);
    return { canvas: c, found };
  }

  function prepare(img) {
    let result;
    try { result = sample(img || textArt()); }
    catch { result = sample(textArt()); } // imagem bloqueada (ex.: file://)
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
    const h = Math.min(height * 0.55, (width * 0.62) / ratio);
    box = { w: h * ratio, h, x: (width - h * ratio) / 2, y: (height - h) / 2 };

    const cols = width < 500 ? 36 : 56;
    const rows = 20;
    const total = cols * rows;
    const chosen = Array.from({ length: total }, (_, i) =>
      points[Math.floor(((i * 0.618034) % 1) * points.length)]
    ).sort((a, b) => a.x - b.x);

    particles = [];
    for (let c = 0; c < cols; c++) {
      chosen.slice(c * rows, (c + 1) * rows)
        .sort((a, b) => a.y - b.y)
        .forEach((pt, r) => {
          const angle = Math.random() * TAU;
          const dist = Math.max(width, height) * (0.45 + Math.random() * 0.5);
          particles.push({
            hx: box.x + pt.x * box.w,
            hy: box.y + pt.y * box.h,
            sx: width / 2 + Math.cos(angle) * dist,
            sy: height / 2 + Math.sin(angle) * dist,
            u: c / (cols - 1),
            v: r / (rows - 1),
            delay: Math.random(),
            tone: Math.random() < 0.6 ? 0 : Math.random() < 0.75 ? 1 : 2
          });
        });
    }

    plankton = Array.from({ length: 45 }, () => ({
      x: Math.random() * width, y: Math.random() * height,
      r: 0.5 + Math.random() * 1.5, s: 4 + Math.random() * 12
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
    const sea = ctx.createLinearGradient(0, 0, 0, height);
    sea.addColorStop(0, "#02040c");
    sea.addColorStop(1, "#061433");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, width, height);

    const life = phase(t, 0, 900) * (1 - phase(t, 6200, END));
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * 0.55);
    halo.addColorStop(0, `rgba(77,107,254,${0.28 * life})`);
    halo.addColorStop(1, "rgba(77,107,254,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = "lighter";
    for (const p of plankton) {
      const y = (((p.y - (t / 1000) * p.s) % height) + height) % height;
      dot(p.x + Math.sin(t / 900 + p.y) * 4, y, p.r, 1, 0.35 * life);
    }
  }

  function rings(t) {
    for (let k = 0; k < 3; k++) {
      const p = phase(t, 1500 + k * 350, 2900 + k * 350);
      if (p <= 0 || p >= 1) continue;
      ctx.globalAlpha = (1 - p) * 0.45;
      ctx.strokeStyle = "#60a5fa";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, box.h * 0.4 + outCubic(p) * width * 0.5, 0, TAU);
      ctx.stroke();
    }
  }

  function logo(t, still) {
    const show = still ? 1 : phase(t, 1100, 1900) * (1 - phase(t, 3000, 3450));
    if (show <= 0) return;
    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);

    const s = mix(-0.4, 1.4, inOut(phase(t, 1900, 2900))) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 60);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, "rgba(255,255,255,0.85)");
    band.addColorStop(1, "rgba(255,255,255,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    const k = 1 + 0.03 * phase(t, 1100, 3000) + 0.12 * phase(t, 3000, 3450);
    const w = box.w * k, h = box.h * k;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(77,107,254,0.95)";
    ctx.shadowBlur = 32;
    ctx.drawImage(shine, (width - w) / 2, (height - h) / 2, w, h);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "lighter";
  }

  function swarm(t) {
    const beam = mix(-0.2, 1.2, phase(t, 4400, 5900));
    const hidden = phase(t, 1300, 2000) * (1 - phase(t, 2900, 3200));

    for (const p of particles) {
      const gather = outCubic(phase(t, p.delay * 500, 900 + p.delay * 600));
      const morph = inOut(phase(t, 3000 + p.u * 350, 4100 + p.u * 350 + p.delay * 250));
      const sink = inOut(phase(t, 5900 + p.delay * 300 + (1 - p.v) * 200, END - 100));

      // entrada em espiral até formar a imagem
      const twist = (1 - gather) * 2.2;
      const dx = mix(p.sx, p.hx, gather) - width / 2;
      const dy = mix(p.sy, p.hy, gather) - height / 2;
      let x = width / 2 + dx * Math.cos(twist) - dy * Math.sin(twist);
      let y = height / 2 + dx * Math.sin(twist) + dy * Math.cos(twist);

      // oceano em perspectiva
      const swell = Math.sin(p.u * 8 - t / 380 + p.v * 4) + 0.5 * Math.sin(p.u * 17 + t / 290);
      const ox = width / 2 + (p.u - 0.5) * width * (0.8 + 0.7 * p.v);
      const oy = height * (0.36 + 0.54 * Math.pow(p.v, 1.4)) + swell * height * 0.045 * (0.4 + p.v);

      const scan = Math.exp(-Math.pow((p.u - beam) / 0.07, 2)) * morph;
      const burst = Math.sin(morph * Math.PI);
      x = mix(x, ox, morph) + Math.cos(p.delay * TAU) * burst * 55;
      y = mix(y, oy, morph) + Math.sin(p.delay * TAU) * burst * 55 - scan * 14 + sink * height * 0.6;

      const r = mix(1.3, 0.6 + p.v * 1.7, morph) * (1 + scan * 0.8);
      const alpha = gather * (1 - sink) * (1 - hidden * 0.9) * mix(0.9, 0.35 + p.v * 0.55, morph) + scan * 0.6 * (1 - sink);
      dot(x, y, r, scan > 0.35 ? 2 : p.tone, alpha);
    }
  }

  function draw(t) {
    background(t);
    if (t >= END) return;
    rings(t);
    swarm(t);
    logo(t, false);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "deepseek";

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    grid.dispatchEvent(new CustomEvent("goplay:deepseek-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    draw(t);
    if (t < END) raf = requestAnimationFrame(loop);
    else finish();
  }

  async function start() {
    const id = ++run;
    running = true;
    const img = await loadLogo;
    if (id !== run || !running) return;
    if (!art) prepare(img);
    build();
    if (REDUCED) {
      background(1000);
      logo(1000, true);
      finish();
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
    if (running && art && startedAt) build();
  }).observe(grid);

  sync();
})();