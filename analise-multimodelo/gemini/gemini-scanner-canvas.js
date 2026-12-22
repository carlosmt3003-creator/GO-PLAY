"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const LOGO_SRC = "../img/gemini.png"; // relativo a analise-multimodelo/index.html

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = { blue: "#2F81F7", red: "#F8494F", green: "#2EE59D" };
  const BG = "#050709";
  const COLUMNS = 5;
  const ROWS = 4;
  const TOTAL = COLUMNS * ROWS;

  // Linha do tempo (ms)
  const APPEAR = 500;       // imagem surge
  const SCAN_END = 1300;    // scanner termina de acender
  const DISSOLVE_AT = 1500; // começa a se desfazer
  const BURST_AT = 2600;    // explosão
  const FLIGHT = 900;       // voo até a grade
  const INTRO = 3700;
  const FULL = INTRO + 900; // ida + pausa
  const REPEAT = false;     // true = repete enquanto o scanner estiver ativo

  let width = 1, height = 1, radius = 4, dpr = 1;
  let particles = [], sprites = {}, dust = [];
  let raf = 0, startedAt = 0, running = false, run = 0;

  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const noise = n => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };

  const logo = new Image();
  const logoReady = new Promise(resolve => {
    logo.onload = logo.onerror = resolve;
  });
  logo.src = LOGO_SRC;
  const hasLogo = () => logo.complete && logo.naturalWidth > 0;

  const colorFor = order => {
    const d = ((order * 53) % TOTAL) / TOTAL;
    return d < 0.5 ? "blue" : d < 0.95 ? "red" : "green";
  };

  function makeSprite(color) {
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

  function logoBox(max) {
    const k = max / Math.max(logo.naturalWidth, logo.naturalHeight);
    return { w: logo.naturalWidth * k, h: logo.naturalHeight * k };
  }

  const logoSize = () => Math.min(width, height) * 0.5;

  // Transforma a imagem em partículas com as cores dela
  function buildDust() {
    dust = [];
    const N = 40;
    if (hasLogo()) {
      try {
        const off = document.createElement("canvas");
        off.width = off.height = N;
        const g = off.getContext("2d");
        const b = logoBox(N);
        g.drawImage(logo, (N - b.w) / 2, (N - b.h) / 2, b.w, b.h);
        const data = g.getImageData(0, 0, N, N).data;
        const step = logoSize() / N;
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            const i = (y * N + x) * 4;
            if (data[i + 3] < 128) continue;
            dust.push({
              x: (x - N / 2 + 0.5) * step,
              y: (y - N / 2 + 0.5) * step,
              size: step * 0.85,
              color: `rgb(${data[i]}, ${data[i + 1]}, ${data[i + 2]})`,
              delay: noise(i) * 350
            });
          }
        }
      } catch (e) {
        // o navegador bloqueia a leitura em file:// ou outro domínio
        dust = [];
      }
    }
    if (dust.length) return;
    const palette = Object.values(COLORS);
    for (let i = 0; i < 300; i++) {
      const a = noise(i) * Math.PI * 2;
      const d = Math.sqrt(noise(i + 999)) * logoSize() / 2;
      dust.push({
        x: Math.cos(a) * d,
        y: Math.sin(a) * d,
        size: 2,
        color: palette[i % palette.length],
        delay: noise(i + 500) * 350
      });
    }
  }

  function resize() {
    const rect = grid.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cw = width / COLUMNS, ch = height / ROWS;
    radius = clamp(Math.min(cw * 0.15, ch * 0.14), 2, 8);
    sprites = Object.fromEntries(
      Object.entries(COLORS).map(([name, hex]) => [name, makeSprite(hex)])
    );
    particles = Array.from({ length: TOTAL }, (_, i) => ({
      x: cw * (Math.floor(i / ROWS) + 0.5),
      y: ch * ((i % ROWS) + 0.5),
      color: colorFor(i)
    }));
    buildDust();
  }

  function glow(x, y, r, rgb, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawLogo(elapsed) {
    const fade = 1 - clamp((elapsed - DISSOLVE_AT) / 300);
    if (fade <= 0) return;
    const cx = width / 2, cy = height / 2;
    const size = logoSize();
    const inK = 1 - Math.pow(1 - clamp(elapsed / APPEAR), 3);
    const scan = clamp((elapsed - APPEAR) / (SCAN_END - APPEAR));

    glow(cx, cy, size * 1.1, "130, 180, 255", (0.15 + 0.3 * scan) * inK * fade);
    if (!hasLogo()) return;

    const b = logoBox(size * (0.8 + 0.2 * inK));
    const x = cx - b.w / 2, y = cy - b.h / 2;
    const lineY = y + b.h * scan;

    ctx.globalAlpha = 0.2 * inK * fade; // apagada
    ctx.drawImage(logo, x, y, b.w, b.h);

    ctx.save(); // parte já escaneada
    ctx.beginPath();
    ctx.rect(x, y, b.w, b.h * scan);
    ctx.clip();
    ctx.globalAlpha = fade;
    ctx.drawImage(logo, x, y, b.w, b.h);
    ctx.restore();
    ctx.globalAlpha = 1;

    if (scan > 0 && scan < 1) {
      ctx.fillStyle = "rgba(150, 200, 255, 0.25)";
      ctx.fillRect(x - 16, lineY - 4, b.w + 32, 8);
      ctx.fillStyle = "#EAF6FF";
      ctx.fillRect(x - 16, lineY - 1, b.w + 32, 2);
    }
  }

  function drawDust(elapsed) {
    if (elapsed < DISSOLVE_AT || elapsed >= BURST_AT) return;
    const cx = width / 2, cy = height / 2;
    const appear = clamp((elapsed - DISSOLVE_AT) / 200);
    const core = clamp((elapsed - DISSOLVE_AT) / (BURST_AT - DISSOLVE_AT));
    glow(cx, cy, logoSize() * (0.2 + 0.6 * core), "190, 215, 255", 0.8 * core);

    dust.forEach(p => {
      const t = clamp((elapsed - DISSOLVE_AT - p.delay) / 700);
      if (t >= 1) return;
      const e = t * t;
      const a = e * 4.5;
      const f = 1 - e;
      ctx.globalAlpha = appear * (1 - clamp((t - 0.85) / 0.15));
      ctx.fillStyle = p.color;
      ctx.fillRect(
        cx + (p.x * Math.cos(a) - p.y * Math.sin(a)) * f - p.size / 2,
        cy + (p.x * Math.sin(a) + p.y * Math.cos(a)) * f - p.size / 2,
        p.size, p.size
      );
    });
    ctx.globalAlpha = 1;
  }

  // Selo no canto com anel de carregamento
  function drawSeal(elapsed) {
    const alpha = clamp((elapsed - BURST_AT - 500) / 400);
    if (alpha <= 0 || !hasLogo()) return;
    const r = clamp(Math.min(width / COLUMNS, height / ROWS) * 0.17, 7, 18);
    const x = width - r - 3, y = r + 3;
    const b = logoBox(r * 1.2);
    ctx.globalAlpha = alpha;
    ctx.drawImage(logo, x - b.w / 2, y - b.h / 2, b.w, b.h);
    const a = REDUCED ? 0 : elapsed / 200;
    ctx.strokeStyle = "#96C8FF";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, a, a + Math.PI * 1.4);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function draw(elapsed) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, width, height);

    drawLogo(elapsed);
    drawDust(elapsed);

    ctx.globalCompositeOperation = "lighter";
    const cx = width / 2, cy = height / 2;
    const big = Math.min(width, height) * 0.32;
    const after = elapsed - BURST_AT;

    const boom = after / 700;
    if (!REDUCED && boom > 0 && boom < 1) {
      glow(cx, cy, big * (1 + boom * 2), "190, 215, 255", 0.8 * (1 - boom));
      ctx.strokeStyle = `rgba(190, 215, 255, ${1 - boom})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, boom * Math.hypot(width, height) * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    const size = radius * 6;
    particles.forEach((p, i) => {
      const age = REDUCED ? FLIGHT * 2 : after - (i % ROWS) * 40;
      if (age <= 0) return;
      const t = clamp(age / FLIGHT);
      const k = 1 - Math.pow(1 - t, 4);
      const swirl = (1 - k) * 1.8;
      const dx = p.x - cx, dy = p.y - cy;
      const at = f => ({
        x: cx + (dx * Math.cos(swirl) - dy * Math.sin(swirl)) * f,
        y: cy + (dx * Math.sin(swirl) + dy * Math.cos(swirl)) * f
      });

      if (t < 1) {
        for (let j = 1; j <= 5; j++) {
          const q = at(Math.max(0, k - j * 0.05 * (1 - t)));
          glow(q.x, q.y, radius * 1.4, "190, 215, 255", 0.3 * (1 - t) * (1 - j / 6));
        }
      }
      const q = at(k);
      ctx.globalAlpha = t < 1 || REDUCED ? 1
        : 0.75 + 0.2 * Math.sin(elapsed / 180 + i);
      ctx.drawImage(sprites[p.color], q.x - size / 2, q.y - size / 2, size, size);
      ctx.globalAlpha = 1;
    });

    ctx.globalCompositeOperation = "source-over";
    drawSeal(elapsed);
  }

  // Depois da ida, o tempo anda para trás
  function timeline(t) {
    if (REPEAT) t %= FULL * 2;
    return t < FULL ? t : Math.max(0, FULL * 2 - t);
  }

  function notifyAnimationEnded() {
    grid.dispatchEvent(new CustomEvent("goplay:gemini-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    if (!REPEAT && t >= FULL * 2) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, width, height);
      notifyAnimationEnded();
      return;
    }
    draw(timeline(t));
    raf = requestAnimationFrame(loop);
  }

  async function start() {
    cancelAnimationFrame(raf);
    running = true;
    const current = ++run;
    startedAt = performance.now();
    resize();
    draw(0);
    await logoReady;
    if (!running || current !== run) return;
    buildDust();
    startedAt = performance.now();
    if (REDUCED) {
      draw(INTRO);
      notifyAnimationEnded();
      return;
    }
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
