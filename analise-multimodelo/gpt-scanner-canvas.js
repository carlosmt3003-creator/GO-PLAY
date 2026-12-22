"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_SRC = "../img/gpt.png";
  const END = 7200;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, parts = [], links = [];
  let raf = 0, startedAt = 0, running = false, run = 0;
  let art = null, points = [], size = { w: 1, h: 1, R: 1 };

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const makeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  const sprites = ["16,163,127", "52,211,153", "167,243,208"].map(rgb => {
    const c = makeCanvas(48, 48), g = c.getContext("2d");
    const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, `rgba(${rgb},1)`);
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
    const c = makeCanvas(600, 300), g = c.getContext("2d");
    g.fillStyle = "#ffffff";
    g.font = "700 180px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("GPT", 300, 160);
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

    if (count && light / count < 90) {
      const grad = g.createLinearGradient(0, 0, c.width, c.height);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(1, "#a7f3d0");
      g.globalCompositeOperation = "source-in";
      g.fillStyle = grad;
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
    const h = Math.min(height * 0.62, (width * 0.6) / ratio);
    size = { w: h * ratio, h, R: Math.min(height * 0.4, width * 0.36) };

    const total = width < 500 ? 550 : 900;
    parts = Array.from({ length: total }, (_, i) => {
      const pt = points[Math.floor(((i * 0.618034) % 1) * points.length)];
      const sy = 1 - (2 * (i + 0.5)) / total;          // esfera uniforme
      const ring = Math.sqrt(1 - sy * sy);
      const a = i * 2.399963;
      return {
        hx: pt.x * size.w, hy: pt.y * size.h,
        sx: Math.cos(a) * ring, sy, sz: Math.sin(a) * ring,
        arm: i % 6, along: Math.random(), delay: Math.random(),
        tone: i % 7 === 0 ? 2 : i % 2
      };
    });

    // conexões "neurais" entre pontos vizinhos da esfera
    links = [];
    const nodes = parts.filter((_, i) => i % 7 === 0);
    nodes.forEach((a, i) => {
      nodes
        .map((b, j) => ({ b, j, d: Math.hypot(a.sx - b.sx, a.sy - b.sy, a.sz - b.sz) }))
        .filter(n => n.j > i)
        .sort((m, n) => m.d - n.d)
        .slice(0, 2)
        .forEach(n => { if (n.d < 0.65) links.push([a, n.b]); });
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
    ctx.fillStyle = "#020807";
    ctx.fillRect(0, 0, width, height);

    const life = phase(t, 0, 900) * (1 - phase(t, 6400, END));
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(16,163,127,${0.3 * life})`);
    halo.addColorStop(1, "rgba(16,163,127,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  // hexágonos que se expandem, ecoando as seis voltas da logo
  function hexagons(t) {
    for (let k = 0; k < 3; k++) {
      const p = phase(t, 1600 + k * 300, 3100 + k * 300);
      if (p <= 0 || p >= 1) continue;
      const r = size.h * 0.45 + outCubic(p) * width * 0.45;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + p * 0.7;
        ctx.lineTo(width / 2 + Math.cos(a) * r, height / 2 + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.globalAlpha = (1 - p) * 0.4;
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function project(p, t) {
    const spin = t / 1300, tilt = 0.38;
    const x = p.sx * Math.cos(spin) + p.sz * Math.sin(spin);
    const z = -p.sx * Math.sin(spin) + p.sz * Math.cos(spin);
    const y = p.sy * Math.cos(tilt) - z * Math.sin(tilt);
    const depth = p.sy * Math.sin(tilt) + z * Math.cos(tilt);
    const scale = 2.8 / (2.8 - depth);
    return { x: x * size.R * scale, y: y * size.R * scale, depth: (depth + 1) / 2 };
  }

  function swarm(t) {
    const collapse = inOut(phase(t, 5900, 6600));
    const hidden = phase(t, 1400, 2000) * (1 - phase(t, 2900, 3150));
    const cx = width / 2, cy = height / 2;

    for (const p of parts) {
      const gather = outCubic(phase(t, p.delay * 350, 1000 + p.delay * 500));
      const morph = inOut(phase(t, 3000 + p.delay * 400, 4000 + p.delay * 400));

      // entrada em seis braços espirais
      const angle = (p.arm / 6) * TAU + (1 - p.along) * 1.8 + (1 - gather) * 2.5;
      const far = Math.max(width, height) * (0.25 + p.along * 0.45);
      let x = mix(Math.cos(angle) * far, p.hx, gather);
      let y = mix(Math.sin(angle) * far, p.hy, gather);

      const s = project(p, t);
      const burst = 1 + Math.sin(morph * Math.PI) * 0.45;
      x = mix(x, s.x, morph) * burst * (1 - collapse);
      y = mix(y, s.y, morph) * burst * (1 - collapse);

      const r = mix(1.3, 0.5 + s.depth * 1.3, morph);
      const alpha = gather * (1 - hidden * 0.92) * mix(0.9, 0.15 + s.depth * 0.8, morph) * (1 - phase(t, 6450, 6700));
      dot(cx + x, cy + y, r, p.tone, alpha);
    }

    const net = phase(t, 4200, 4800) * (1 - phase(t, 5800, 6200));
    if (net <= 0) return;
    links.forEach(([a, b], i) => {
      const m = project(a, t), n = project(b, t);
      ctx.globalAlpha = net * (0.08 + m.depth * 0.3);
      ctx.strokeStyle = "#6ee7b7";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(cx + m.x, cy + m.y);
      ctx.lineTo(cx + n.x, cy + n.y);
      ctx.stroke();
      if (i % 4 === 0) { // impulso correndo pela conexão
        const q = (t / 600 + i * 0.137) % 1;
        dot(cx + mix(m.x, n.x, q), cy + mix(m.y, n.y, q), 2.2, 2, net * m.depth);
      }
    });
  }

  function logo(t, still) {
    const show = still ? 1 : phase(t, 1100, 1900) * (1 - phase(t, 3000, 3400));
    if (show <= 0) return;
    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);

    const s = mix(-0.4, 1.4, inOut(phase(t, 1900, 2900))) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 70);
    band.addColorStop(0, "rgba(52,211,153,0)");
    band.addColorStop(0.5, "rgba(52,211,153,0.9)");
    band.addColorStop(1, "rgba(52,211,153,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    const k = still ? 1 : mix(0.88, 1, outCubic(phase(t, 1100, 2200))) + 0.15 * phase(t, 3000, 3400);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(still ? 0 : -(1 - outCubic(phase(t, 1100, 2400))) * (TAU / 6));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(16,185,129,0.95)";
    ctx.shadowBlur = 34;
    ctx.drawImage(shine, (-size.w * k) / 2, (-size.h * k) / 2, size.w * k, size.h * k);
    ctx.restore();
  }

  function flash(t) {
    const p = phase(t, 6450, END);
    if (p <= 0 || p >= 1) return;
    dot(width / 2, height / 2, 4 + Math.sin(p * Math.PI) * 14, 2, 1 - p);
    ctx.globalAlpha = (1 - p) * 0.6;
    ctx.strokeStyle = "#a7f3d0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, outCubic(p) * width * 0.55, 0, TAU);
    ctx.stroke();
  }

  function draw(t) {
    background(t);
    if (t >= END) return;
    hexagons(t);
    swarm(t);
    logo(t, false);
    ctx.globalCompositeOperation = "lighter";
    flash(t);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gpt";

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    grid.dispatchEvent(new CustomEvent("goplay:gpt-animation-ended"));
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
    startedAt = 0;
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
    if (!running || !art) return;
    build();
    if (REDUCED) { background(1000); logo(1000, true); }
    else draw(performance.now() - startedAt);
  }).observe(grid);

  sync();
})();
