"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const COLORS = { blue: "#2563eb", red: "#ef3340", green: "#4ade80" };
  const RISE = 900;       // tempo de subida de cada bolha
  const SONAR = 2600;     // início do sonar principal
  const SONAR_TIME = 1300;
  const SINK = 3900;      // início do afundamento
  const END = 5200;       // tela totalmente limpa

  // Logo: pasta img, arquivo "deepSeek" (o script testa as extensões abaixo, nesta ordem).
  // Se nenhuma carregar, a animação roda normalmente, sem a abertura.
  const LOGO_BASE = "img/deepseek.png";
  const LOGO_EXTS = [".png", ".webp", ".svg", ".jpg", ".jpeg"];
  const PRELUDE = 1700;   // duração da abertura com a logo (ms)

  let width = 1, height = 1, particles = [];
  let raf = 0, startedAt = 0, running = false, lead = 0;

  const logo = new Image();
  let logoReady = false;
  let logoTry = 0;
  logo.onload = () => { logoReady = true; };
  logo.onerror = () => {
    logoTry += 1;
    if (logoTry < LOGO_EXTS.length) logo.src = LOGO_BASE + LOGO_EXTS[logoTry];
  };
  logo.src = LOGO_BASE + LOGO_EXTS[0];

  const rnd = n => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5; return x - Math.floor(x); };

  const clamp = v => Math.min(1, Math.max(0, v));

  const colorFor = (order, total) => {
    const d = ((order * 53) % total) / total;
    return d < 0.5 ? COLORS.blue : d < 0.95 ? COLORS.red : COLORS.green;
  };

  function resize() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cols = width < 360 ? 10 : 13;
    const rows = Math.max(5, Math.round(height / 28));
    const cw = width / cols, ch = height / rows;
    particles = [];
    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const i = col * rows + row;
        particles.push({
          x: cw * (col + 0.5),
          y: ch * (row + 0.5),
          r: Math.max(2, Math.min(cw, ch) * 0.19),
          color: colorFor(i, cols * rows),
          bornAt: row * 140 + ((i * 37) % 17) * 30, // topo primeiro, com variação
          phase: i * 1.7
        });
      }
    }
  }

  function circle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  // Ondas de sonar saindo do fundo, no centro
  function sonar(t, duration, strength) {
    const p = t / duration;
    if (p <= 0 || p >= 1) return -1;
    const reach = Math.hypot(width / 2, height) * 1.05;
    for (let k = 0; k < 3; k++) {
      const r = p * reach - k * 16;
      if (r <= 0) continue;
      ctx.strokeStyle = `rgba(90, 170, 255, ${strength * (1 - p) * (1 - k * 0.3)})`;
      ctx.lineWidth = 2 - k * 0.5;
      circle(width / 2, height, r);
      ctx.stroke();
    }
    return p * reach;
  }

  // Logo revelada pelos pulsos de sonar, que se desfaz em bolhas
  function logoBox() {
    const ratio = logo.naturalWidth / logo.naturalHeight || 1;
    const hh = Math.min(height * 0.6, (width * 0.5) / ratio);
    return { w: hh * ratio, h: hh, cx: width / 2, cy: height / 2 };
  }

  function drawLogo(e) {
    const b = logoBox();
    const d = clamp((e - (lead - 300)) / 700); // dissolução
    [250, 750, 1250].forEach(start => sonar(e - start, 900, 0.8));

    let alpha = 0.1 + 0.25 * clamp((e - 250) / 350) + 0.25 * clamp((e - 750) / 350)
      + 0.25 * clamp((e - 1250) / 350) + 0.15 * clamp((e - (lead - 450)) / 300);
    alpha = clamp(alpha) * (1 - d);
    if (alpha > 0) {
      const k = 1 - d * 0.1;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = "rgba(80, 150, 255, 0.9)";
      ctx.shadowBlur = 18 * alpha;
      ctx.drawImage(logo, b.cx - (b.w * k) / 2, b.cy - (b.h * k) / 2 + d * b.h * 0.15, b.w * k, b.h * k);
      ctx.shadowBlur = 0;
    }

    if (d > 0) { // a logo vira bolhas
      for (let n = 0; n < 28; n++) {
        const dd = clamp(d * 1.6 - rnd(n) * 0.6);
        if (dd <= 0 || dd >= 1) continue;
        const x = b.cx + (rnd(n + 50) - 0.5) * b.w + Math.sin(dd * 7 + n) * 6;
        const y = b.cy + (rnd(n + 90) - 0.5) * b.h - dd * b.h * (0.4 + rnd(n + 20));
        ctx.globalAlpha = (1 - dd) * 0.8;
        ctx.fillStyle = "#5aa8ff";
        circle(x, y, 2 + rnd(n + 70) * 4);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Logo fraquinha que volta no centro quando as bolinhas afundam
  function drawGhost(s) {
    const p = clamp((s - SINK - 700) / (END - SINK - 700));
    if (p <= 0) return;
    const b = logoBox();
    ctx.globalAlpha = 0.16 * Math.sin(p * Math.PI);
    ctx.drawImage(logo, b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h);
    ctx.globalAlpha = 1;
  }

  function draw(raw) {
    const elapsed = raw - lead; // tempo da cena, depois da abertura
    const water = ctx.createLinearGradient(0, 0, 0, height);
    water.addColorStop(0, "#050709");
    water.addColorStop(1, "#06111f");
    ctx.globalAlpha = 1;
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, width, height);
    if (elapsed >= END) return;
    if (lead && raw < lead + 500) drawLogo(raw);

    if (!REDUCED) sonar(elapsed, 1100, 0.6);
    const wave = REDUCED ? -1 : sonar(elapsed - SONAR, SONAR_TIME, 0.95);

    for (const p of particles) {
      let x = p.x, y = p.y, r = p.r, alpha = 1, glow = 0;

      if (!REDUCED) {
        const t = clamp((elapsed - p.bornAt) / RISE);
        if (t <= 0) continue;
        const ease = 1 - Math.pow(1 - t, 3);
        y = height + r * 3 + (p.y - height - r * 3) * ease;
        x += Math.sin(t * 9 + p.phase) * 9 * (1 - t);
        alpha = clamp(t * 3);

        // resposta ao sonar
        const passed = wave - Math.hypot(p.x - width / 2, p.y - height);
        if (wave > 0 && passed > 0) glow = Math.exp(-passed / 45);

        // afunda e apaga, as de baixo primeiro
        const s = clamp((elapsed - SINK - (1 - p.y / height) * 300) / 850);
        y += s * s * (height - p.y + r * 4);
        x += Math.sin(s * 8 + p.phase) * 5 * s;
        alpha *= 1 - s;
        if (t === 1 && s === 0) y += Math.sin(elapsed / 300 + p.phase) * 1.2;
      }

      if (alpha <= 0) continue;
      r *= 1 + glow * 0.35;

      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha * (0.18 + glow * 0.35);
      circle(x, y, r * 2);
      ctx.fill();

      ctx.globalAlpha = alpha * (0.8 + glow * 0.2);
      circle(x, y, r);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.7; // reflexo de bolha
      ctx.fillStyle = "#ffffff";
      circle(x - r * 0.35, y - r * 0.35, r * 0.22);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (lead) drawGhost(elapsed);
  }

  function finishAnimation() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    raf = 0;
    grid.dispatchEvent(new CustomEvent("goplay:deepseek-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    const elapsed = Math.max(0, now - startedAt);
    draw(elapsed);
    if (elapsed < lead + END) raf = requestAnimationFrame(loop);
    else finishAnimation();
  }

  function start() {
    cancelAnimationFrame(raf);
    running = true;
    startedAt = performance.now();
    lead = logoReady && !REDUCED ? PRELUDE : 0;
    resize();
    if (REDUCED) {
      draw(0);
      finishAnimation();
      return;
    }
    draw(0);
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "deepseek";

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!isActive()) return;
    resize();
    draw(REDUCED ? 0 : performance.now() - startedAt);
  }).observe(grid);

  sync();
})();
