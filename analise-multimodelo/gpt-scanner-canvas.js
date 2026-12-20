"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  if (!grid || !canvas) return;
  const ctx = canvas.getContext("2d");
  const COLORS = ["#3288ff", "#ff536d", "#31e57b"];
  const T_APPEAR = 1300, T_SCAN_END = 3800, T_END = 5800;
  let dots = [], w = 0, h = 0, raf = 0, t0 = 0, running = false;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = v => v * v * (3 - 2 * v);

  function resize() {
    const r = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    draw(running ? performance.now() - t0 : 0);
  }

  function build() {
    const cols = w < 340 ? 10 : 14, rows = Math.max(4, Math.round(h / 34));
    const gx = w / cols, gy = h / rows;
    dots = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = gx * (i + .5);
      dots.push({
        x, y: gy * (j + .5),
        r: Math.min(gx, gy) * (.22 + Math.random() * .1),
        c: COLORS[Math.floor(Math.random() * 3)],
        appear: Math.random() * 800,
        vanish: Math.random() * 1300,
        phase: Math.random() * 6.28,
        pass: T_APPEAR + ((x + 10) / (w + 20)) * (T_SCAN_END - T_APPEAR)
      });
    }
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);
    const scanP = clamp((t - T_APPEAR) / (T_SCAN_END - T_APPEAR));
    // Uma passagem rápida até a direita e retorno imediato até a esquerda.
    const travelP = scanP < .5 ? scanP * 2 : 1 - (scanP - .5) * 2;
    const beamX = -10 + travelP * (w + 20);
    const scanning = t >= T_APPEAR && t <= T_SCAN_END;

    for (const d of dots) {
      const inA = ease(clamp((t - d.appear) / 500));
      const outA = 1 - ease(clamp((t - (T_SCAN_END + d.vanish)) / 700));
      const alpha = inA * outA;
      if (alpha <= 0) continue;

      const since = t - d.pass;
      const lit = since > 0 ? ease(clamp(since / 250)) : 0;
      const flash = since > 0 ? Math.exp(-since / 220) : 0;
      const floatY = Math.sin(t / 450 + d.phase) * 3 * lit;
      const r = d.r * (.8 + lit * .35 + flash * .3) * (.6 + .4 * inA) * (.7 + .3 * outA);

      ctx.globalAlpha = alpha * (.3 + .7 * lit);
      ctx.shadowColor = d.c;
      ctx.shadowBlur = 2 + lit * 14 + flash * 14;
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y + floatY, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    if (scanning) {
      ctx.shadowColor = "#9d75ff";
      ctx.shadowBlur = 8;
      ctx.strokeStyle = "rgba(205,185,255,.95)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(beamX, 0);
      ctx.lineTo(beamX, h);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  function loop() {
    const t = performance.now() - t0;
    draw(t);
    if (running && t < T_END + 400) raf = requestAnimationFrame(loop);
  }

  function start() {
    cancelAnimationFrame(raf);
    resize();
    running = true; t0 = performance.now();
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  new MutationObserver(() => {
    const on = grid.classList.contains("is-running");
    if (on && !running) start();
    if (!on && running) stop();
  }).observe(grid, { attributes: true, attributeFilter: ["class"] });

  new ResizeObserver(() => { if (grid.offsetParent) resize(); }).observe(grid);
  window.addEventListener("resize", resize);
})();
