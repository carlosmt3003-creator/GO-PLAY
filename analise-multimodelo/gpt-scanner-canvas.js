"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  if (!grid || !canvas) return;
  const ctx = canvas.getContext("2d");
  const COLORS = ["#3288ff", "#ff536d", "#31e57b"];

  // Linha do tempo (ms)
  const T_GO = 1000, T_GO_END = 1900;     // ida: esquerda -> direita (acende)
  const T_BACK = 2000, T_BACK_END = 2900; // volta: direita -> esquerda (apaga)
  const T_WAVE = 3100;                    // onda de círculos do centro
  const T_VANISH = 4300;                  // bolinhas somem
  const T_END = 5800;
  const RING_MS = 950;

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
    const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy) || 1;
    dots = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = gx * (i + .5), y = gy * (j + .5);
      const frac = (x + 10) / (w + 20);
      dots.push({
        x, y,
        r: Math.min(gx, gy) * (.22 + Math.random() * .1),
        c: COLORS[Math.floor(Math.random() * 3)],
        appear: Math.random() * 700,
        vanish: Math.random() * 900,
        phase: Math.random() * 6.28,
        on: T_GO + frac * (T_GO_END - T_GO),            // linha passa indo
        off: T_BACK + (1 - frac) * (T_BACK_END - T_BACK), // linha passa voltando
        wave: T_WAVE + (Math.hypot(x - cx, y - cy) / maxD) * 900
      });
    }
  }

  function ring(t, start, d, strength) {
    const p = (t - start) / RING_MS;
    if (p < 0 || p > 1) return;
    const k = 1 - p;
    ctx.globalAlpha = k * k * .8 * strength;
    ctx.strokeStyle = d.c;
    ctx.lineWidth = .6 + 1.6 * k;
    ctx.shadowColor = d.c;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r * (1.3 + ease(p) * 4.2), 0, 6.2832);
    ctx.stroke();
  }

  function drawBeam(x) {
    ctx.shadowColor = "#9d75ff";
    ctx.shadowBlur = 8;
    ctx.strokeStyle = "rgba(205,185,255,.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);

    for (const d of dots) {
      const inA = ease(clamp((t - d.appear) / 500));
      const outA = 1 - ease(clamp((t - (T_VANISH + d.vanish)) / 600));
      const alpha = inA * outA;
      if (alpha <= 0) continue;

      // acende quando a linha passa indo, apaga quando passa voltando
      const up = ease(clamp((t - d.on) / 220));
      const down = ease(clamp((t - d.off) / 260));
      const lit = up * (1 - down);
      const flash = t > d.on && t < d.off ? Math.exp(-(t - d.on) / 200) : 0;

      const wv = t - d.wave;
      const waveGlow = wv > 0 && wv < 500 ? Math.sin((wv / 500) * Math.PI) : 0;
      const floatY = Math.sin(t / 420 + d.phase) * 3.2 * lit;

      ring(t, d.on, d, alpha);
      ring(t, d.on + 320, d, alpha * .6);
      ring(t, d.wave, d, alpha);
      ring(t, d.wave + 300, d, alpha * .55);

      const r = d.r * (.8 + lit * .35 + flash * .35 + waveGlow * .25)
                    * (.6 + .4 * inA) * (.7 + .3 * outA);
      ctx.globalAlpha = alpha * clamp(.3 + .7 * lit + waveGlow * .4);
      ctx.shadowColor = d.c;
      ctx.shadowBlur = 2 + lit * 14 + flash * 14 + waveGlow * 12;
      ctx.fillStyle = d.c;
      ctx.beginPath();
      ctx.arc(d.x, d.y + floatY, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;

    if (t >= T_GO && t <= T_GO_END) {
      drawBeam(-10 + clamp((t - T_GO) / (T_GO_END - T_GO)) * (w + 20));
    } else if (t >= T_BACK && t <= T_BACK_END) {
      drawBeam(w + 10 - clamp((t - T_BACK) / (T_BACK_END - T_BACK)) * (w + 20));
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
    const on = grid.classList.contains("is-running") && grid.dataset.model !== "deepseek";
    if (on && !running) start();
    if (!on && running) stop();
  }).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => { if (grid.offsetParent) resize(); }).observe(grid);
  window.addEventListener("resize", resize);
})();
