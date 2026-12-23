"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_SRC = "../img/gpt.png";
  const END = 7236;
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

  /* ---------- som ---------- */

  const sound = new Audio("../audio/gpt-scanner.mp3");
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
        u: (i / total) * TAU * 3, ring: i % 3, arm: i % 6,
        along: (i * 0.618034) % 1, delay: Math.random(), tone: i % 7 === 0 ? 2 : i % 2
      };
    });
  }

  function dot(x, y, r, tone, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprites[tone], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function arc(radius, alpha, from = 0, len = TAU) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = "#6ee7b7";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, radius, from, from + len);
    ctx.stroke();
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#020807";
    ctx.fillRect(0, 0, width, height);
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(16,163,127,${0.3 * (1 - phase(t, 6900, END))})`);
    halo.addColorStop(1, "rgba(16,163,127,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  // giroscópio em 3D -> varredura radial -> vórtice que volta ao centro
  function swarm(t) {
    if (t < 1400 || t > 6500) return;
    const cx = width / 2, cy = height / 2;
    const beam = t > 2800 && t < 4800 ? (phase(t, 2800, 4800) * 2 * TAU) % TAU : -9;
    for (const p of parts) {
      const out = inOut(phase(t, 1400 + p.delay * 300, 2400 + p.delay * 400));
      const a = p.u + t / 900 * (p.ring === 1 ? -1 : 1);
      const turn = p.ring * TAU / 3 + t / 2600;
      const ex = Math.cos(a) * size.R * 1.15, ey = Math.sin(a) * size.R * 0.38;
      let x = mix(p.hx, ex * Math.cos(turn) - ey * Math.sin(turn), out);
      let y = mix(p.hy, ex * Math.sin(turn) + ey * Math.cos(turn), out);
      let r = 0.8 + (Math.sin(a) + 1) * 0.5, alpha = 0.4 + (Math.sin(a) + 1) * 0.3, tone = p.tone;

      if (beam > -9) {
        const behind = (beam - Math.atan2(y, x) + TAU * 2) % TAU;
        if (behind < 0.6) { tone = 2; r *= 1 + (0.6 - behind) * 1.5; alpha = 1; }
      }
      const vortex = inOut(phase(t, 4800 + p.delay * 300, 5600 + p.delay * 200));
      if (vortex > 0) {
        const pull = 1 - inOut(phase(t, 5600, 6500));
        const va = p.arm * TAU / 6 + p.along * 2.6 + t / 260;
        const vr = p.along * size.R * 1.4 * pull;
        x = mix(x, Math.cos(va) * vr, vortex);
        y = mix(y, Math.sin(va) * vr, vortex);
      }
      dot(cx + x, cy + y, r, tone, alpha * (1 - phase(t, 6300, 6500)));
    }
    if (beam > -9) {
      for (let i = 0; i < 8; i++) arc(size.R * 1.3, 0.5 - i * 0.06, beam - i * 0.09, 0.09);
      arc(size.R * 1.3, 0.18);
      arc(size.R * 0.65, 0.12);
    }
  }

  function logo(t, still) {
    const first = 1 - phase(t, 1400, 1900);
    const back = phase(t, 6400, 6650) * (1 - phase(t, 7000, END));
    const show = still ? 1 : Math.max(first, back);
    if (show <= 0) return;
    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);
    const s = mix(-0.4, 1.4, inOut(phase(t, 300, 1300))) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 70);
    band.addColorStop(0, "rgba(52,211,153,0)");
    band.addColorStop(0.5, "rgba(52,211,153,0.9)");
    band.addColorStop(1, "rgba(52,211,153,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    const k = mix(0.9, 1, outCubic(phase(t, 0, 700)));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(16,185,129,0.95)";
    ctx.shadowBlur = 34;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    background(t);
    if (t >= END) return;
    const boot = (1 - phase(t, 1400, 1800)) * 0.7;
    for (let i = 0; i < 6; i++) arc(size.h * 0.72, boot, i * TAU / 6 + t / 500, 0.7 * outCubic(phase(t, i * 100, 600 + i * 100)));
    for (const s of [1400, 1700, 6500]) {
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
