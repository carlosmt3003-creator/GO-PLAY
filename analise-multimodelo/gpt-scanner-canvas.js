"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = ["#3288ff", "#ff536d", "#31e57b"];
  const BACK = "#232c38";          // verso das peças
  const LOGO_COLOR = "#f4f7fb";    // cor das peças que formam a logo
  const FLIP = 420;                // duração de cada virada (ms)
  const GO = 600;                  // início do dominó
  const SPREAD = 1800;             // tempo para atravessar a grade
  const RETURN = 3500;             // início do dominó de volta
  const END = RETURN + SPREAD + FLIP; // fim da cena principal (~5,7 s)

  // Logo: o script lê a imagem e vira só as peças que ficam em cima dela.
  // Se a imagem não carregar, a animação roda normalmente, sem a abertura.
  const LOGO_SRC = "../img/gpt.png";
  const PRELUDE = 2400;            // duração da abertura com a logo (ms)
  const LOGO_UP = 250;             // início da formação da logo
  const LOGO_UP_SPREAD = 700;      // tempo da onda em diagonal
  const LOGO_BACK = 1700;          // início do desmanche
  const LOGO_BACK_SPREAD = 280;

  let w = 1, h = 1, dots = [], seeds = [];
  let raf = 0, t0 = 0, running = false, lead = 0;
  let maskOk = false, logoOpaque = false, logoCorner = 0;

  const logo = new Image();
  let logoReady = false;
  logo.onload = () => {
    try { // descobre se a imagem tem fundo transparente ou fundo sólido
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(logo, 0, 0, 32, 32);
      const px = g.getImageData(0, 0, 32, 32).data;
      logoOpaque = true;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 240) { logoOpaque = false; break; }
      logoCorner = lum(px[0], px[1], px[2]);
      logoReady = true;
    } catch { logoReady = false; }
  };
  logo.src = LOGO_SRC;

  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = v => v * v * (3 - 2 * v);
  const rnd = n => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5; return x - Math.floor(x); };

  // Quais peças ficam em cima da logo
  function buildMask(cols, rows, gx, gy) {
    maskOk = false;
    if (!logoReady) return;
    try {
      const S = 0.5;
      const cw = Math.max(1, Math.round(w * S)), ch = Math.max(1, Math.round(h * S));
      const off = document.createElement("canvas");
      off.width = cw; off.height = ch;
      const g = off.getContext("2d", { willReadFrequently: true });
      if (logoOpaque) { // fundo sólido: pinta com a cor do canto para comparar
        g.fillStyle = `rgb(${logoCorner},${logoCorner},${logoCorner})`;
        g.fillRect(0, 0, cw, ch);
      }
      const ratio = logo.naturalWidth / logo.naturalHeight || 1;
      let bh = h * 0.9, bw = bh * ratio;
      if (bw > w * 0.7) { bw = w * 0.7; bh = bw / ratio; }
      g.drawImage(logo, ((w - bw) / 2) * S, ((h - bh) / 2) * S, bw * S, bh * S);
      const data = g.getImageData(0, 0, cw, ch).data;

      let any = 0;
      for (const d of dots) {
        const x0 = Math.floor(gx * d.i * S), x1 = Math.min(cw, Math.ceil(gx * (d.i + 1) * S));
        const y0 = Math.floor(gy * d.j * S), y1 = Math.min(ch, Math.ceil(gy * (d.j + 1) * S));
        let hit = 0, total = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const k = (y * cw + x) * 4;
          const on = logoOpaque
            ? Math.abs(lum(data[k], data[k + 1], data[k + 2]) - logoCorner) > 60
            : data[k + 3] > 100;
          hit += on ? 1 : 0;
          total++;
        }
        d.logo = total > 0 && hit / total > 0.3;
        if (d.logo) any++;
      }
      maskOk = any >= 6; // precisa de peças suficientes para formar a imagem
    } catch { maskOk = false; }
  }

  function resize() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
      seeds[n] ??= Math.floor(Math.random() * 3); // cor não muda ao redimensionar
      dots.push({
        i, j, n,
        x: gx * (i + 0.5),
        y: gy * (j + 0.5),
        r: Math.min(gx, gy) * 0.32,
        c: COLORS[seeds[n]],
        logo: false,
        order: (i + j) / Math.max(1, cols + rows - 2) // diagonal
      });
    }
    buildMask(cols, rows, gx, gy);
  }

  // Desenha uma peça virando (moeda), com brilho opcional quando está de frente
  function piece(d, o) {
    const squash = Math.max(0.06, Math.abs(Math.cos(ease(o.turn) * Math.PI)));
    const lift = Math.sin(o.turn * Math.PI);
    const r = d.r * o.grow * (1 + lift * 0.22);
    const y = d.y - lift * d.r * 0.8;

    if (o.front) {
      ctx.fillStyle = o.color;
      ctx.globalAlpha = o.alpha * (0.14 + lift * 0.2 + (o.glow || 0));
      ctx.beginPath();
      ctx.ellipse(d.x, y, r * squash * 1.7, r * 1.7, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = o.alpha;
    ctx.fillStyle = o.front ? o.color : BACK;
    ctx.beginPath();
    ctx.ellipse(d.x, y, r * squash, r, lift * -0.5, 0, Math.PI * 2);
    ctx.fill();

    if (o.shine > 0) {
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = o.alpha * o.shine;
      ctx.fill();
    }
  }

  // Abertura: a onda em diagonal vira as peças da logo, que depois se desfazem
  function drawPrelude(e) {
    const hold = clamp((e - (LOGO_UP + LOGO_UP_SPREAD + FLIP)) / 330);
    for (const d of dots) {
      const enter = ease(clamp((e - d.order * 350) / 300));
      if (enter <= 0) continue;
      let turn = 0, front = false, glow = 0;

      if (d.logo) {
        const up = clamp((e - LOGO_UP - d.order * LOGO_UP_SPREAD) / FLIP);
        const down = clamp((e - LOGO_BACK - rnd(d.n) * LOGO_BACK_SPREAD) / FLIP);
        turn = down > 0 ? down : up;
        front = down > 0 ? down < 0.5 : up >= 0.5;
        if (down === 0) glow = 0.22 * hold * (0.5 + 0.5 * Math.sin(e / 90));
      }
      piece(d, {
        turn, front, glow, color: LOGO_COLOR, alpha: enter,
        grow: 0.6 + 0.4 * enter, shine: 0
      });
    }
    ctx.globalAlpha = 1;
  }

  function drawScene(t) {
    for (const d of dots) {
      const up = REDUCED ? 1 : clamp((t - GO - d.order * SPREAD) / FLIP);
      const down = REDUCED ? 0 : clamp((t - RETURN - (1 - d.order) * SPREAD) / FLIP);
      const enter = REDUCED || lead ? 1 : ease(clamp((t - d.order * 300) / 300));
      const alpha = enter * (1 - clamp((down - 0.6) / 0.4));
      if (alpha <= 0) continue;

      // reflexo que varre a grade completa
      const shine = (t - GO - SPREAD - FLIP - d.order * 400) / 300;
      piece(d, {
        turn: down > 0 ? down : up,
        front: down > 0 ? down < 0.5 : up >= 0.5,
        color: d.c, alpha, grow: 0.6 + 0.4 * enter,
        shine: !REDUCED && shine > 0 && shine < 1 ? Math.sin(shine * Math.PI) * 0.45 : 0
      });
    }

    // no final, a logo volta a acender fraquinha antes de apagar
    const p = clamp((t - (END - 750)) / 750);
    if (lead && p > 0) {
      ctx.fillStyle = LOGO_COLOR;
      ctx.globalAlpha = 0.22 * Math.sin(p * Math.PI);
      for (const d of dots) {
        if (!d.logo) continue;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(raw) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);
    const t = raw - lead; // tempo da cena, depois da abertura
    if (t >= END) return;
    if (t < 0) drawPrelude(raw);
    else drawScene(t);
  }

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - t0);
    draw(t);
    if (t < lead + END) raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    t0 = performance.now();
    seeds = [];
    resize();
    lead = maskOk && !REDUCED ? PRELUDE : 0;
    draw(0);
    if (!REDUCED) raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "gpt";

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!isActive()) return;
    resize();
    draw(REDUCED ? 0 : performance.now() - t0);
  }).observe(grid);

  sync();
})();
