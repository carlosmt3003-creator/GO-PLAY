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

  /* ---------- som ---------- */

  const sound = new Audio("../audio/gemini-scanner.mp3");
  sound.preload = "auto";
  let unlocked = false;
  // celulares só liberam áudio depois de um toque
  document.addEventListener("pointerdown", () => {
    if (unlocked || running) return;
    sound.muted = true;
    sound.play().then(() => {
      if (!running) sound.pause();
      sound.muted = false;
      unlocked = true;
    }).catch(() => { sound.muted = false; });
  }, { capture: true, passive: true });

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
    const h = Math.min(height * 0.5, (width * 0.5) / ratio);
    size = { w: h * ratio, h, R: Math.min(height * 0.36, width * 0.34) };

    const total = width < 500 ? 600 : 960;
    parts = Array.from({ length: total }, (_, i) => {
      const pt = points[Math.floor(((i * 0.618034) % 1) * points.length)];
      return {
        hx: pt.x * size.w, hy: pt.y * size.h,
        u: (i / total) * TAU * 3, ring: i % 3, arm: i % 2,
        along: (i * 0.618034) % 1, delay: Math.random(), tone: i % 11 === 0 ? 3 : i % 3
      };
    });
  }

  function dot(x, y, r, tone, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprites[tone], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function arc(radius, alpha, from = 0, len = TAU, color = "#9b72cb") {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, radius, from, from + len);
    ctx.stroke();
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#04040d";
    ctx.fillRect(0, 0, width, height);
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(90,110,230,${0.3 * (1 - phase(t, 6900, END))})`);
    halo.addColorStop(1, "rgba(90,110,230,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  // dupla hélice 3D -> plano de varredura -> galáxia que converge no ícone
  function swarm(t) {
    if (t < 1500 || t > 6600) return;
    const cx = width / 2, cy = height / 2;
    const scan = t > 3200 && t < 5000 ? Math.sin(phase(t, 3200, 5000) * TAU) * size.R * 1.25 : 1e9;
    for (const p of parts) {
      const out = inOut(phase(t, 1500 + p.delay * 300, 2600 + p.delay * 400));
      const q = p.along * 2 - 1;
      const a = q * 7 + p.arm * Math.PI + t / 500;
      const depth = Math.sin(a);
      let x = mix(p.hx, q * width * 0.43, out);
      let y = mix(p.hy, Math.cos(a) * size.R * 0.65 + (p.delay - 0.5) * 8, out);
      let r = 0.8 + (depth + 1) * 0.6, alpha = 0.35 + (depth + 1) * 0.3, tone = p.tone;
      if (Math.abs(x - scan) < 18) { tone = 3; r *= 1.9; alpha = 1; }
      const gal = inOut(phase(t, 5000 + p.delay * 300, 5700 + p.delay * 200));
      if (gal > 0) {
        const pull = 1 - inOut(phase(t, 5800, 6600));
        const spin = p.arm * Math.PI + p.along * 4.6 + t / 320;
        const d = p.along * size.R * 1.4 * pull;
        x = mix(x, Math.cos(spin) * d, gal);
        y = mix(y, Math.sin(spin) * d * 0.55, gal);
      }
      dot(cx + x, cy + y, r, tone, alpha * (1 - phase(t, 6400, 6600)));
    }
    if (scan < 1e9) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = "#c8e1ff";
      ctx.fillRect(cx + scan - 1, cy - size.R, 2, size.R * 2);
    }
  }

  function logo(t, still) {
    const first = 1 - phase(t, 1500, 2000);
    const back = phase(t, 6450, 6750) * (1 - phase(t, 7200, END));
    const show = still ? 1 : Math.max(first, back);
    if (show <= 0) return;
    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);
    const s = mix(-0.4, 1.4, inOut(phase(t, 300, 1300))) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 70);
    band.addColorStop(0, "rgba(255,255,255,0)");
    band.addColorStop(0.5, "rgba(255,255,255,0.9)");
    band.addColorStop(1, "rgba(255,255,255,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    const k = mix(0.9, 1, outCubic(phase(t, 0, 700)));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(120,150,255,0.95)";
    ctx.shadowBlur = 34;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    background(t);
    if (t >= END) return;
    const boot = (1 - phase(t, 1500, 1800)) * 0.7;
    for (let i = 0; i < 6; i++) arc(size.h * 0.72, boot, i * TAU / 6 + t / 500, 0.7 * outCubic(phase(t, i * 100, 600 + i * 100)), ["#4285f4", "#9b72cb", "#d96570"][i % 3]);
    for (const s of [1500, 1750, 6550]) {
      const p = phase(t, s, s + 700);
      if (p > 0 && p < 1) arc(size.h * 0.4 + outCubic(p) * width * 0.5, (1 - p) * 0.6);
    }
    swarm(t);
    logo(t, false);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gemini";

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    grid.dispatchEvent(new CustomEvent("goplay:gemini-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    // o relógio do áudio comanda a animação; sem áudio, usa o do navegador
    const t = !sound.paused && !sound.ended ? sound.currentTime * 1000 : Math.max(0, now - startedAt);
    if (!sound.paused) startedAt = now - t;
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
      background(0);
      logo(0, true);
      finish();
      return;
    }
    sound.muted = false;
    sound.currentTime = 0;
    await sound.play().catch(() => {});
    if (id !== run || !running) return;
    startedAt = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    run++;
    running = false;
    cancelAnimationFrame(raf);
    sound.pause();
  }

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (running && art) build();
  }).observe(grid);

  sync();
})();
