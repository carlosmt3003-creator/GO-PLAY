
"use strict";

(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");

  if (!grid || !ctx) return;

  // Áudio cinematográfico sincronizado com a animação.
  const scannerAudio = new Audio("./audio/ai-scanner-cinematic.mp3?v=20261223");
  scannerAudio.preload = "auto";
  scannerAudio.loop = false;
  scannerAudio.volume = 0.52;
  scannerAudio.playsInline = true;

  const REDUCED =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const IAS = [
    { name: "gpt", rgb: "120, 200, 255" },
    { name: "claude", rgb: "255, 150, 90" },
    { name: "gemini", rgb: "170, 125, 255" },
    { name: "deepseek", rgb: "70, 110, 255" }
  ];

  IAS.forEach(ia => {
    ia.img = new Image();
    ia.img.src = `../img/${ia.name}.png`;
  });

  const DOTS = ["#2f81f7", "#f8494f", "#2ee59d"];

  const T = {
    arrive: 900,
    analyze: 2200,
    debate: 3100,
    fuse: 3700,
    wave: 4700,
    seal: 5200,
    end: 5900
  };

  let w = 1, h = 1, dpr = 1, dots = [];
  let model = "", raf = 0, t0 = 0, running = false;

  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = v => v * v * (3 - 2 * v);
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const mix = (a, b, k) => a + (b - a) * k;

  const rand = n => {
    const s = Math.sin(n * 91.7 + 13.1) * 43758.5;
    return s - Math.floor(s);
  };

  function resize() {
    const rect = grid.getBoundingClientRect();

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cols = w < 340 ? 10 : 14;
    const rows = Math.max(4, Math.round(h / 34));

    const gx = w / cols;
    const gy = h / rows;

    dots = [];

    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = gx * (i + 0.5);
        const y = gy * (j + 0.5);
        const n = i * rows + j;

        dots.push({
          x,
          y,
          r: Math.min(gx, gy) * 0.22,
          dist: Math.hypot(x - w / 2, y - h / 2),
          color: DOTS[Math.floor(rand(n) * 3)]
        });
      }
    }
  }

  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.fill();
  }

  function glow(x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;

    const g = ctx.createRadialGradient(x, y, 0, x, y, r);

    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);

    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function logo(ia, x, y, r, a) {
    if (a <= 0 || r <= 0) return;

    ctx.save();
    ctx.globalAlpha = a;

    glow(x, y, r * 2, ia.rgb, 0.4);
    circle(x, y, r, "#0d1117");

    ctx.save();
    ctx.clip();

    const img = ia.img;

    if (img.complete && img.naturalWidth) {
      const s = (r * 1.45) /
        Math.max(img.naturalWidth, img.naturalHeight);

      const iw = img.naturalWidth * s;
      const ih = img.naturalHeight * s;

      ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
    }

    ctx.restore();

    ctx.strokeStyle = `rgb(${ia.rgb})`;
    ctx.lineWidth = Math.max(1.5, r * 0.1);

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function place(k, t, size) {
    const cx = w / 2;
    const cy = h / 2;

    const right = k % 2 ? 1 : -1;
    const down = k > 1 ? 1 : -1;

    const hx = cx + right * (w / 2 - size * 1.5);
    const hy = cy + down * (h / 2 - size * 1.5);

    const orbit = ease(span(t, T.analyze, T.analyze + 400));
    const fuse = span(t, T.debate, T.fuse);

    const spin = Math.max(0, t - T.analyze) / 420 + fuse * fuse * 7;
    const angle = [1.25, 1.75, 0.75, 0.25][k] * Math.PI + spin;

    const radius = Math.min(w, h) * 0.32 * (1 - fuse * fuse);

    return {
      x: mix(hx, cx + Math.cos(angle) * radius, orbit),
      y: mix(hy, cy + Math.sin(angle) * radius, orbit)
    };
  }

  function beam(ia, k, p, t, cx, cy) {
    const grow = span(t, T.arrive, T.arrive + 350);

    const at = q => [
      mix(p.x, cx, q),
      mix(p.y, cy, q)
    ];

    const color = a => `rgba(${ia.rgb}, ${a})`;

    line(p.x, p.y, ...at(grow), color(0.2));

    const len = Math.hypot(cx - p.x, cy - p.y) || 1;

    const nx = -(cy - p.y) / len;
    const ny = (cx - p.x) / len;

    let prev = [p.x, p.y];

    for (let n = 0; n < 12; n++) {
      const flow = (n / 12 + t / 900) % 1;

      if (ia.name === "gemini") {
        const q = flow * grow;
        const [x, y] = at(q);
        const o = (rand(n + 40) - 0.5) * 22 * (1 - q);

        circle(
          x + nx * o,
          y + ny * o,
          1 + rand(n) * 2,
          color(0.9)
        );

      } else if (ia.name === "claude") {
        const q = ((n + 1) / 12) * grow;
        const [x, y] = at(q);
        const o = (rand(n + 80) - 0.5) * 26 * (1 - q);
        const next = [x + nx * o, y + ny * o];

        line(...prev, ...next, color(0.6));

        circle(
          ...next,
          1.4 + Math.max(0, Math.sin(t / 120 + n)) * 1.6,
          color(1)
        );

        prev = next;

      } else if (ia.name === "gpt") {
        if (n % 3 === 0) {
          line(
            ...at(flow * grow),
            ...at(Math.min(1, flow + 0.09) * grow),
            color(0.95),
            3
          );
        }

      } else {
        const q = (n / 11) * grow;
        const [x, y] = at(q);
        const o = Math.sin(q * 18 - t / 90) * 8 * (1 - q);
        const next = [x + nx * o, y + ny * o];

        line(...prev, ...next, color(0.9), 2);
        prev = next;
      }
    }
  }

  function meter(t, cx, cy, r, a) {
    if (a <= 0) return;

    ctx.lineCap = "round";

    IAS.forEach((ia, k) => {
      const done = ease(span(t, 1400 + k * 400, 1800 + k * 400));

      const from = -Math.PI / 2 + k * Math.PI / 2 + 0.09;
      const size = Math.PI / 2 - 0.18;

      [[1, 0.18], [done, 1]].forEach(([part, alpha]) => {
        if (part <= 0) return;

        ctx.strokeStyle = `rgba(${ia.rgb}, ${alpha * a})`;
        ctx.lineWidth = 5;

        ctx.beginPath();
        ctx.arc(cx, cy, r, from, from + size * part);
        ctx.stroke();
      });
    });
  }

  function draw(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050709";
    ctx.fillRect(0, 0, w, h);

    if (t >= T.end) return;

    const cx = w / 2;
    const cy = h / 2;

    const size = Math.max(14, Math.min(w, h) * 0.09);

    const charge = span(t, T.arrive, T.fuse);
    const after = span(t, T.fuse, T.fuse + 500);

    const reach = ease(span(t, T.fuse, T.wave)) *
      (Math.hypot(w, h) / 2 + 30);

    for (const d of dots) {
      const k = clamp((reach - d.dist) / 24);

      if (k <= 0) continue;

      glow(
        d.x,
        d.y,
        d.r * 3 * k,
        "255, 255, 255",
        0.35 * (1 - clamp((reach - d.dist) / 80))
      );

      circle(
        d.x,
        d.y,
        d.r * k * (1 + Math.sin(k * Math.PI) * 0.5),
        d.color
      );
    }

    if (t > T.fuse && t < T.wave) {
      ctx.strokeStyle =
        `rgba(255, 255, 255, ${1 - span(t, T.fuse, T.wave)})`;

      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, reach, 0, Math.PI * 2);
      ctx.stroke();
    }

    const flash = Math.sin(
      span(t, T.debate + 300, T.fuse + 500) * Math.PI
    );

    glow(
      cx,
      cy,
      size * (1 + charge) * (1 - after * 0.5),
      "255, 255, 255",
      0.8 * charge * (1 - after)
    );

    glow(
      cx,
      cy,
      Math.max(w, h) * 0.55,
      "255, 255, 255",
      flash * 0.6
    );

    meter(
      t,
      cx,
      cy,
      size * 1.35,
      span(t, T.arrive, T.arrive + 300) * (1 - after)
    );

    const pos = IAS.map((_, k) => place(k, t, size));

    if (t > T.arrive && t < T.analyze + 200) {
      IAS.forEach((ia, k) => {
        beam(ia, k, pos[k], t, cx, cy);
      });
    }

    if (t > T.analyze + 200 && t < T.debate) {
      IAS.forEach((ia, k) => {
        const a = pos[k];
        const b = pos[(k + 1 + Math.floor(t / 300) % 3) % 4];
        const q = (t % 300) / 300;

        line(
          a.x,
          a.y,
          b.x,
          b.y,
          `rgba(${ia.rgb}, 0.25)`
        );

        glow(
          mix(a.x, b.x, q),
          mix(a.y, b.y, q),
          10,
          ia.rgb,
          1
        );
      });
    }

    IAS.forEach((ia, k) => {
      const enter = ease(span(t, k * 120, k * 120 + 500));
      const gone = span(t, T.fuse - 150, T.fuse);

      logo(
        ia,
        pos[k].x,
        pos[k].y,
        size * (1.5 - enter * 0.5) * (1 - gone * 0.6),
        enter * (1 - gone)
      );
    });

    const seal = ease(span(t, T.wave, T.seal));

    if (seal > 0) {
      const r = Math.max(9, size * 0.5);

      IAS.forEach((ia, k) => {
        const x = w - r * 1.6 - (3 - k) * r * 2.4;
        const y = h - r * 1.6;

        logo(
          ia,
          mix(cx, x, seal),
          mix(cy, y, seal),
          r,
          seal
        );
      });
    }

    // HUD holográfico sincronizado com a animação.
    const hudIn = ease(span(t, 180, 720));
    const hudOut = 1 - span(t, T.end - 420, T.end);

    ctx.save();
    ctx.globalAlpha = 0.22 * hudIn * hudOut;
    ctx.strokeStyle = "rgba(105, 190, 255, 0.75)";
    ctx.lineWidth = 1;

    const margin = Math.max(12, Math.min(w, h) * 0.045);
    const corner = Math.min(18, w * 0.06, h * 0.12);

    [
      [margin, margin, 1, 1],
      [w - margin, margin, -1, 1],
      [margin, h - margin, 1, -1],
      [w - margin, h - margin, -1, -1]
    ].forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * corner, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * corner);
      ctx.stroke();
    });

    ctx.setLineDash([3, 7]);
    ctx.beginPath();

    ctx.arc(
      cx,
      cy,
      size * (1.85 + 0.08 * Math.sin(t / 180)),
      0,
      Math.PI * 2
    );

    ctx.stroke();
    ctx.setLineDash([]);

    const sweepX =
      margin + ((t * 0.19) % Math.max(1, w - margin * 2));

    const grad = ctx.createLinearGradient(
      sweepX - 22,
      0,
      sweepX + 22,
      0
    );

    grad.addColorStop(0, "rgba(70, 170, 255, 0)");
    grad.addColorStop(0.5, "rgba(105, 205, 255, 0.55)");
    grad.addColorStop(1, "rgba(70, 170, 255, 0)");

    ctx.fillStyle = grad;
    ctx.fillRect(sweepX - 22, margin, 44, h - margin * 2);

    ctx.restore();

    // Escurecimento final.
    ctx.fillStyle =
      `rgba(5, 7, 9, ${span(t, T.end - 300, T.end)})`;

    ctx.fillRect(0, 0, w, h);
  }

  function isAudioAllowed() {
    try {
      return (
        localStorage.getItem("goplay_master_audio_muted") !== "true" &&
        localStorage.getItem("goplay_ai_audio_muted") !== "true"
      );
    } catch (_) {
      return true;
    }
  }

  function playAudio() {
    if (!running || !isAudioAllowed()) return;

    try {
      scannerAudio.pause();
      scannerAudio.currentTime = 0;
      scannerAudio.volume = 0.52;

      const promise = scannerAudio.play();

      if (promise?.catch) {
        promise.catch(() => {
          // O navegador pode exigir interação explícita.
        });
      }
    } catch (_) {
      // Falha de áudio não interrompe a animação.
    }
  }

  function stopAudio() {
    try {
      scannerAudio.pause();
      scannerAudio.currentTime = 0;
    } catch (_) {}
  }

  function finish() {
    if (!running) return;

    running = false;

    cancelAnimationFrame(raf);
    raf = 0;

    stopAudio();

    grid.dispatchEvent(
      new CustomEvent("goplay:all-ias-animation-ended")
    );
  }

  function loop(now) {
    if (!running) return;

    const t = Math.max(0, now - t0);

    draw(t);

    if (t < T.end) {
      raf = requestAnimationFrame(loop);
    } else {
      finish();
    }
  }

  function start() {
    cancelAnimationFrame(raf);

    running = true;
    t0 = performance.now();

    resize();
    draw(0);

    if (REDUCED) {
      finish();
      return;
    }

    playAudio();

    raf = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;

    cancelAnimationFrame(raf);
    raf = 0;

    stopAudio();
  }

  function sync() {
    const next = grid.dataset.model;

    const active =
      grid.classList.contains("is-running") &&
      next === "all";

    if (!active) {
      if (running) stop();
      return;
    }

    if (running && next === model) return;

    model = next;
    start();
  }

  new MutationObserver(sync).observe(grid, {
    attributes: true,
    attributeFilter: ["class", "data-model"]
  });

  new ResizeObserver(() => {
    if (!running) return;

    resize();
    draw(REDUCED ? 0 : performance.now() - t0);
  }).observe(grid);

  grid.addEventListener("goplay:shared-scanner-stop-audio", stopAudio);
  grid.addEventListener("goplay:shared-scanner-play-audio", playAudio);

  sync();
})();
