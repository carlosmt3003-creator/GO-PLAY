"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_BASE = "../img/deepseek";
  const LOGO_EXTS = [".webp", ".png", ".svg", ".jpg", ".jpeg"];
  const END = 7236;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, particles = [], plankton = [];
  let raf = 0, startedAt = 0, running = false, run = 0, audioMuted = false, elapsed = 0;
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

  let parts = [], size = { w: 1, h: 1, R: 1 };

  /* ---------- som ---------- */

  const sound = new Audio("./audio/deepseek-scanner.mp3");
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
        hx: (pt.x - 0.5) * size.w, hy: (pt.y - 0.5) * size.h,
        u: (i / total) * TAU * 3, ring: i % 3, arm: i % 6,
        along: (i * 0.618034) % 1, delay: Math.random(), tone: i % 7 === 0 ? 2 : i % 2, col: (i * 7) % 40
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
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, radius, from, from + len);
    ctx.stroke();
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#030a1c";
    ctx.fillRect(0, 0, width, height);
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(77,107,254,${0.3 * (1 - phase(t, 6900, END))})`);
    halo.addColorStop(1, "rgba(77,107,254,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  // mar de dados em perspectiva com sonar -> redemoinho que volta ao ícone
  function swarm(t) {
    if (t < 1500 || t > 6600) return;
    const cx = width / 2, cy = height / 2;
    const beam = t > 3000 && t < 5000 ? mix(-0.2, 1.2, inOut((phase(t, 3000, 5000) * 2) % 1)) : -9;
    for (const p of parts) {
      const out = inOut(phase(t, 1500 + p.delay * 300, 2500 + p.delay * 400));
      const u = p.col / 39, v = p.along;
      const swell = Math.sin(u * 8 - t / 300 + v * 5) + 0.5 * Math.sin(u * 17 + t / 250);
      let x = mix(p.hx, (u - 0.5) * width * (0.75 + 0.6 * v), out);
      let y = mix(p.hy, height * (Math.pow(v, 1.4) * 0.6 - 0.18) + swell * height * 0.06 * (0.4 + v), out);
      let r = mix(1.2, 0.5 + v * 1.6, out), alpha = 0.3 + v * 0.6, tone = p.tone;
      const scan = Math.exp(-Math.pow((u - beam) / 0.06, 2));
      if (scan > 0.3) { tone = 2; r *= 1 + scan * 0.8; alpha = 1; y -= scan * 18; }
      const pool = inOut(phase(t, 5000 + p.delay * 300, 5700 + p.delay * 200));
      if (pool > 0) {
        const pull = 1 - inOut(phase(t, 5700, 6600));
        const a = p.delay * TAU + p.along * 5 + t / 240;
        const d = p.along * size.R * 1.4 * pull;
        x = mix(x, Math.cos(a) * d, pool);
        y = mix(y, Math.sin(a) * d * 0.6, pool);
      }
      dot(cx + x, cy + y, r, tone, alpha * (1 - phase(t, 6400, 6600)));
    }
  }

  function logo(t, still) {
    const first = 1 - phase(t, 1500, 2000);
    const back = phase(t, 6450, 6700) * (1 - phase(t, 7000, END));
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
    ctx.shadowColor = "rgba(77,107,254,0.95)";
    ctx.shadowBlur = 34;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    background(t);
    if (t >= END) return;
    const boot = (1 - phase(t, 1500, 1800)) * 0.7;
    for (let i = 0; i < 6; i++) arc(size.h * 0.72, boot, i * TAU / 6 + t / 500, 0.7 * outCubic(phase(t, i * 100, 600 + i * 100)));
    for (const s of [300, 1000, 1500, 6500]) {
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
    grid.classList.contains("is-running") && grid.dataset.model === "deepseek";

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    grid.dispatchEvent(new CustomEvent("goplay:deepseek-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    // O relógio do áudio comanda a animação; ao silenciar, o relógio visual continua.
    const audioPlaying = !audioMuted && !sound.paused && !sound.ended;
    const t = audioPlaying ? sound.currentTime * 1000 : Math.max(elapsed, now - startedAt);
    elapsed = t;
    if (audioPlaying) startedAt = now - t;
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
    audioMuted = grid.dataset.audioMuted === "true";
    elapsed = 0;
    sound.muted = false;
    sound.currentTime = 0;
    if (!audioMuted) await sound.play().catch(() => {});
    if (id !== run || !running) return;
    startedAt = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function pauseAudio() {
    if (!running) return;
    if (!sound.paused) elapsed = sound.currentTime * 1000;
    audioMuted = true;
    sound.pause();
    startedAt = performance.now() - elapsed;
  }

  function resumeAudio() {
    if (!running || !isActive() || REDUCED || elapsed >= END) return;
    audioMuted = false;
    sound.currentTime = Math.min(elapsed / 1000, Number.isFinite(sound.duration) ? sound.duration : END / 1000);
    startedAt = performance.now() - elapsed;
    sound.play().catch(() => { audioMuted = true; });
  }

  function stop() {
    run++;
    running = false;
    cancelAnimationFrame(raf);
    sound.pause();
    sound.currentTime = 0;
    audioMuted = false;
    elapsed = 0;
  }

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  grid.addEventListener("goplay:shared-scanner-stop-audio", pauseAudio);
  grid.addEventListener("goplay:deepseek-scanner-resume-audio", resumeAudio);

  new ResizeObserver(() => {
    if (running && art) build();
  }).observe(grid);

  sync();
})();
