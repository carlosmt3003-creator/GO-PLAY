"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const END = 7758, TAU = Math.PI * 2;
  const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
  const MONO = '"IBM Plex Mono", ui-monospace, monospace';

  const clamp = v => Math.min(1, Math.max(0, v));
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const out = t => 1 - Math.pow(1 - t, 3);
  const back = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const rand = i => (i * 0.618034 + 0.13) % 1;

  // trajeto da mira: [tempo, coluna, linha]
  const PATH = [[2250,0,0],[2500,0,0],[2750,1,1],[3000,2.5,.8],[3250,4,.6],[3500,6,.3],
    [3750,8,1],[4000,10,2],[4250,10,2],[4450,9.7,1],[4650,3,1.7],[4850,0,0],[6400,0,0]];
  const X = c => 65.7 + 44.8 * c, Y = r => 139 + 50 * r;

  const logo = new Image();
  logo.src = grid.dataset.logo || "../img/gpt.webp";

  const sound = new Audio(grid.dataset.som || "./audio/gpt-scanner.mp3");
  sound.preload = "auto";
  let raf = 0, startedAt = 0, running = false, run = 0, now_t = 0;

  // sorteia números e posições das cores a cada análise
  let numeros = "", cores = [];
  function sortear() {
    numeros = Array.from({ length: 33 }, () => Math.floor(Math.random() * 10)).join("");
    cores = [...Array(16).fill("#e5383b"), ...Array(16).fill("#2563eb"), "#22c55e"];
    for (let i = cores.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cores[i], cores[j]] = [cores[j], cores[i]];
    }
  }
  sortear();

  function box(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function ring(x, y, r, color, lw, from = 0, len = TAU) {
    ctx.beginPath();
    ctx.arc(x, y, r, from, from + len);
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
  }
  function text(s, x, y, size, color, o = {}) {
    ctx.font = `${o.w || 700} ${size}px ${o.f || FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = o.a || "left";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = (o.s || 0) + "px";
    ctx.fillText(s, x, y);
    ctx.letterSpacing = "0px";
  }

  function reticle(t) {
    let i = PATH.findIndex(p => p[0] > t);
    if (t < PATH[0][0] || i < 0) return null;
    const a = PATH[i - 1], b = PATH[i];
    let k = phase(t, a[0], b[0]);
    k = k * k * (3 - 2 * k);
    return { x: X(a[1] + (b[1] - a[1]) * k), y: Y(a[2] + (b[2] - a[2]) * k),
      alpha: 1 - phase(t, 6000, 6400) };
  }

  function tiles(t) {
    const nums = numeros;
    const m = reticle(t);
    ctx.save();
    ctx.beginPath(); ctx.rect(30, 108, 520, 170); ctx.clip();
    [...nums].forEach((n, i) => {
      const col = i % 11, row = Math.floor(i / 11);
      const start = 250 + rand(i) * 900 + col * 30;
      const p = phase(t, start, start + 520);
      if (!p) return;
      let x = X(col), y = Y(row) - (1 - back(p)) * 70, lit = 1, near = 0;
      if (m) {
        near = clamp(1 - Math.hypot(x - m.x, y - m.y) / 62) * m.alpha * (1 - phase(t, 4850, 5000));
        // à frente da mira os blocos ficam apagados até serem lidos
        const read = 2400 + col * 150 + row * 40;
        lit = 1 - 0.65 * phase(t, 2200, 2350) * (1 - phase(t, read, read + 200));
      }
      const s = 36 * (1 + near * 0.12);
      y -= near * 9;
      ctx.globalAlpha = Math.max(lit, near) * out(p);
      ctx.shadowColor = cores[i];
      ctx.shadowBlur = 4 + near * 18;
      box(x - s / 2, y - s / 2, s, s, 10, cores[i]);
      ctx.shadowBlur = 0;
      const ink = "#fff";
      ring(x, y, 11, ink, 2.2);
      text(n, x, y + 0.5, 13, ink, { a: "center", w: 800 });
    });
    ctx.restore();
    ctx.globalAlpha = 1;
    if (!m || !m.alpha) return;

    ctx.globalAlpha = m.alpha * (1 - phase(t, 4850, 5200));
    ctx.strokeStyle = "#2f8f68"; ctx.lineWidth = 1.5;
    for (const [x, y, dx, dy] of [[40,116,1,1],[536,116,-1,1],[40,262,1,-1],[536,262,-1,-1]]) {
      ctx.beginPath(); ctx.moveTo(x + dx * 11, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * 11); ctx.stroke();
    }
    ctx.globalAlpha = m.alpha;
    const pulse = Math.sin(t / 140) * 1.5;
    ring(m.x, m.y, 23 + pulse, "rgba(200,240,225,.75)", 1.4);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + (t > 4850 ? 0 : t / 500);
      ctx.beginPath();
      ctx.moveTo(m.x + Math.cos(a) * 25, m.y + Math.sin(a) * 25);
      ctx.lineTo(m.x + Math.cos(a) * 31, m.y + Math.sin(a) * 31);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function result(t) {
    const p = out(phase(t, 6750, 7200));
    const conf = +grid.dataset.confianca, dir = grid.dataset.resultado;
    ctx.globalAlpha = p;
    if (!conf || !dir) {
      text("SEM ENTRADA", 288, 175, 30, "#eef5f2", { a: "center", f: MONO });
      text("AGUARDANDO NOVA ANÁLISE", 288, 215, 13, "#5f8f7c", { a: "center", f: MONO, s: 2 });
      ctx.globalAlpha = 1;
      return;
    }
    const k = out(phase(t, 6750, 7350)), cx = 96, cy = 185;
    ctx.setLineDash([2, 5]); ring(cx, cy, 61, "#24513f", 1); ctx.setLineDash([]);
    ring(cx, cy, 53, "#10261d", 7);
    ctx.lineCap = "round";
    ring(cx, cy, 53, "#5ce0a4", 7, -TAU / 4, TAU * k * conf / 100);
    ctx.lineCap = "butt";
    text(Math.round(conf * k) + "%", cx, cy + 1, 23, "#fff", { a: "center", w: 800 });
    const dy = (1 - p) * 10;
    text("ACERTO HISTÓRICO", 182, 145 + dy, 11, "#5f8f7c", { f: MONO, s: 2.5 });
    text(dir, 181, 180 + dy, 39, "#f3faf7", { f: MONO });
    if (grid.dataset.gale) {
      box(182, 204, 86, 29, 14, "#1b1707", "#55461a");
      text("ATÉ " + grid.dataset.gale, 225, 219, 14, "#e3b05a", { a: "center" });
      text(`ATÉ ${grid.dataset.gale} · CASA 1 DE 3`, 34, 266, 11, "#48705f", { f: MONO, s: 2 });
    }
    if (grid.dataset.contrario) text(grid.dataset.contrario, 545, 240, 11, "#5f8f7c", { a: "right", f: MONO, s: 1.5 });
    ctx.globalAlpha = 1;
  }

  function header(t, done) {
    box(17.5, 7.5, 540, 283, 16, "#060d0b", "#123526");
    text("ANÁLISE POR IA", 34, 38, 13, "#8496a0");
    if (!done) {
      const a = 0.45 + 0.55 * Math.abs(Math.sin(t / 420));
      box(157, 25, 75, 26, 10, "#0a2119", `rgba(70,200,150,${a})`);
      text("LENDO", 194, 38.5, 12, `rgba(120,225,180,${a})`, { a: "center", s: 1 });
    }
    ring(528, 38, 9, "#8496a0", 1.5);
    text("?", 528, 39, 12, "#8496a0", { a: "center" });
    ctx.beginPath(); ctx.arc(49, 84, 15, 0, TAU); ctx.fillStyle = "#eefaf5"; ctx.fill();
    if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, 38, 73, 22, 22);
    else text("AI", 49, 85, 12, "#06291c", { a: "center", w: 800 });
    text("CHATGPT", 76, 85, 14, "#d5f7e8", { f: MONO, s: 1.5 });
    text(done ? "ANÁLISE CONCLUÍDA" : "LEITURA ATIVA", 532, 84, 11.5, "#5f8f7c", { a: "right", f: MONO, s: 2 });
    ctx.beginPath(); ctx.arc(544, 84, 4, 0, TAU);
    ctx.fillStyle = `rgba(74,222,150,${0.55 + 0.45 * Math.sin(t / 250)})`; ctx.fill();
    ctx.fillStyle = "#10261d"; ctx.fillRect(34, 108, 512, 1);
  }

  // data-full: painel completo; sem ele, só a grade (uso dentro do site)
  function draw(t) {
    now_t = t;
    const full = "full" in grid.dataset;
    const [vx, vy, vw, vh] = full ? [12, 2, 551, 294] : [34, 108, 508, 164];
    const r = grid.getBoundingClientRect();
    const w = Math.max(1, r.width), h = full ? w * vh / vw : Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#060d0b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const k = Math.min(w / vw, h / vh);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, ((w - vw * k) / 2 - vx * k) * dpr, ((h - vh * k) / 2 - vy * k) * dpr);
    const done = full && t >= 6750;
    if (full) header(t, done);
    if (done) result(t); else tiles(t);
  }

  function finish() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    grid.dispatchEvent(new CustomEvent("goplay:gpt-animation-ended"));
  }

  function loop(now) {
    if (!running) return;
    // o relógio do áudio comanda a animação; sem áudio, usa o do navegador
    const playing = !sound.paused && !sound.ended;
    const t = playing ? sound.currentTime * 1000 : Math.max(0, now - startedAt);
    if (playing) startedAt = now - t;
    draw(Math.min(t, END));
    if (t < END) raf = requestAnimationFrame(loop);
    else finish();
  }

  async function start() {
    const id = ++run;
    running = true;
    sortear();
    if (REDUCED) { draw(END); finish(); return; }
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
    const active = grid.classList.contains("is-running") && grid.dataset.model === "gpt";
    if (active && !running) start();
    else if (!active && running) stop();
  }

  grid.addEventListener("goplay:gpt-scanner-play-audio", () => {
    if (running) sound.play().catch(() => {});
  });
  grid.addEventListener("goplay:shared-scanner-stop-audio", () => {
    sound.pause();
    sound.currentTime = 0;
  });

  new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });
  new ResizeObserver(() => { if (now_t) draw(now_t); }).observe(grid);
  sync();
})();
