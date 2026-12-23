"use strict";
(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const LOGO_SRC = "../img/claude.webp";
  const SETTLED = 6400;
  const TAU = Math.PI * 2;

  let width = 1, height = 1, parts = [];
  let raf = 0, startedAt = 0, running = false, run = 0;
  let art = null, points = [], size = { w: 1, h: 1, R: 1 };

  const clamp = v => Math.min(1, Math.max(0, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const phase = (t, a, b) => clamp((t - a) / (b - a));
  const inOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const makeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  const sprites = ["217,119,87", "245,158,66", "244,233,220"].map(rgb => {
    const c = makeCanvas(48, 48), g = c.getContext("2d");
    const grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, "rgba(255,250,244,1)");
    grad.addColorStop(0.17, `rgba(${rgb},1)`);
    grad.addColorStop(0.45, `rgba(${rgb},0.2)`);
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
    g.fillStyle = "#f4e9dc";
    g.font = "600 128px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("Fable 5.2", 300, 115);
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
    if (count && light / count < 70) {
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#f4e9dc";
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

  /* ---------- áudio ---------- */

  let ac = null, master = null, input = null, bus = null, noise = null;
  let volume = 0.6;
  const voices = new Set();

  function initScannerAudio() {
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 6;
        master = ac.createGain();
        master.gain.value = volume;
        input = ac.createBiquadFilter();
        input.type = "lowpass";
        input.frequency.value = 7500;
        const delay = ac.createDelay(1), feedback = ac.createGain(), wet = ac.createGain();
        delay.delayTime.value = 0.17;
        feedback.gain.value = 0.28;
        wet.gain.value = 0.22;
        input.connect(comp);
        input.connect(delay);
        delay.connect(feedback).connect(delay);
        delay.connect(wet).connect(comp);
        comp.connect(master).connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state !== "running") ac.resume().catch(() => {});
      return ac;
    } catch { return null; }
  }

  // uma voz com envelope suave; fm = [frequência, profundidade]
  function voice({ f, to, at = 0, dur = 0.1, vol = 0.1, type = "sine", fm, pan = 0, out = bus, hiss }) {
    if (!ac || ac.state === "closed" || !out) return;
    const t = ac.currentTime + 0.01 + at, end = t + dur;
    const g = ac.createGain(), nodes = [g], sources = [];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    let src, freq;
    if (hiss) {
      src = ac.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = ac.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 7;
      freq = band.frequency;
      src.connect(band).connect(g);
      nodes.push(band);
    } else {
      src = ac.createOscillator();
      src.type = type;
      freq = src.frequency;
      src.connect(g);
    }
    freq.setValueAtTime(f, t);
    if (to) freq.exponentialRampToValueAtTime(to, end);
    sources.push(src);
    if (fm && !hiss) {
      const mod = ac.createOscillator(), depth = ac.createGain();
      mod.frequency.value = fm[0];
      depth.gain.value = fm[1];
      mod.connect(depth).connect(src.frequency);
      sources.push(mod);
      nodes.push(depth);
    }
    if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(out);
      nodes.push(p);
    } else g.connect(out);
    const item = { sources, out };
    voices.add(item);
    src.onended = () => {
      voices.delete(item);
      [...sources, ...nodes].forEach(n => n.disconnect());
    };
    sources.forEach(s => { s.start(t); s.stop(end + 0.02); });
  }

  function newBus() {
    const g = ac.createGain();
    g.connect(input);
    return g;
  }

  function playScannerStart() {
    voice({ f: 55, to: 110, dur: 1.1, vol: 0.28 });
    voice({ f: 220, to: 1760, dur: 0.9, vol: 0.08, fm: [55, 180] });
    [880, 1318, 1976].forEach((f, i) => voice({ f, at: 0.12 + i * 0.11, dur: 0.35, vol: 0.07 }));
  }

  function playScannerSweep(up, dur) {
    const [a, b] = up ? [350, 4200] : [4200, 350];
    voice({ f: a, to: b, dur, vol: 0.2, hiss: true, pan: up ? -0.5 : 0.5 });
    voice({ f: a / 2, to: b / 2, dur, vol: 0.05, fm: [28, 90] });
  }

  function playScannerProcessing(step) {
    const scale = [1047, 1319, 1568, 1760, 2349, 2637];
    for (let i = 0; i < 3; i++) {
      const n = scale[(step * 5 + i * 2) % scale.length];
      voice({ f: n, at: i * 0.065, dur: 0.055, vol: 0.035, fm: [n * 1.5, 300], pan: Math.sin(step + i) * 0.7 });
    }
    if (step % 2 === 0) voice({ f: 82, to: 62, dur: 0.5, vol: 0.14 });
  }

  function stopScannerAudio() {
    if (!ac || !bus) return;
    const old = bus, t = ac.currentTime;
    bus = null;
    old.gain.setTargetAtTime(0.0001, t, 0.015);
    voices.forEach(v => {
      if (v.out === old) v.sources.forEach(s => { try { s.stop(t + 0.08); } catch {} });
    });
    setTimeout(() => old.disconnect(), 200);
  }

  function playScannerComplete() {
    if (!initScannerAudio()) return;
    stopScannerAudio();
    const out = newBus();
    voice({ f: 98, to: 196, dur: 0.7, vol: 0.22, out });
    [784, 1175, 1568, 2349].forEach((f, i) =>
      voice({ f, at: i * 0.09, dur: 0.9, vol: 0.09, fm: [f * 2, 120], out }));
    setTimeout(() => out.disconnect(), 2000);
  }

  function setScannerVolume(v) {
    volume = clamp(Number(v) || 0);
    if (ac) master.gain.setTargetAtTime(volume, ac.currentTime, 0.03);
  }

  // navegadores só liberam áudio depois de um toque ou clique
  ["pointerdown", "keydown"].forEach(e =>
    document.addEventListener(e, initScannerAudio, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (ac) (document.hidden ? ac.suspend() : ac.resume()).catch(() => {});
  });

  window.scannerAudio = {
    initScannerAudio, playScannerStart, playScannerSweep, playScannerProcessing,
    playScannerComplete, stopScannerAudio, setScannerVolume
  };

  /* ---------- linha do tempo (imagem e som usam o mesmo relógio) ---------- */

  const cues = [
    [0, () => playScannerStart()],
    [1200, () => voice({ f: 3000, to: 200, dur: 0.8, vol: 0.25, hiss: true })],
    [2800, () => playScannerSweep(true, 1)],
    [3800, () => playScannerSweep(false, 1)],
    [4800, () => voice({ f: 180, to: 720, dur: 1.2, vol: 0.09, fm: [90, 140] })],
    [6200, () => [523, 784, 1047].forEach(f => voice({ f, dur: 0.8, vol: 0.05 }))]
  ];
  let next = 0, step = 0;

  function sound(t) {
    while (next < cues.length && t >= cues[next][0]) {
      const [at, play] = cues[next++];
      if (t - at < 250) play();
    }
    // dados durante a formação e o processamento
    const beat = t < 1500 ? -1 : t < SETTLED ? Math.floor((t - 1500) / 260) : 100 + Math.floor((t - SETTLED) / 800);
    if (beat >= 0 && beat !== step) { step = beat; playScannerProcessing(beat); }
  }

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
    size = { w: h * ratio, h, R: Math.min(height * 0.3, width * 0.27) };

    const total = width < 500 ? 600 : 1000;
    parts = Array.from({ length: total }, (_, i) => {
      const pt = points[Math.floor(((i * 0.618034) % 1) * points.length)];
      return {
        hx: pt.x * size.w, hy: pt.y * size.h,
        u: (i / total) * TAU, v: ((i * 0.618034) % 1) * TAU,
        lane: i % 3, delay: Math.random(), tone: i % 9 === 0 ? 2 : i % 2
      };
    });
  }

  function dot(x, y, r, tone, alpha) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprites[tone], x - r * 3, y - r * 3, r * 6, r * 6);
  }

  function ring(radius, alpha, from = 0, len = TAU) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.strokeStyle = "#e8a07f";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, radius, from, from + len);
    ctx.stroke();
  }

  function background(t) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0b0705";
    ctx.fillRect(0, 0, width, height);
    const halo = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.55);
    halo.addColorStop(0, `rgba(217,119,87,${0.26 + Math.sin(t / 700) * 0.05})`);
    halo.addColorStop(1, "rgba(217,119,87,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
  }

  function swarm(t) {
    const cx = width / 2, cy = height / 2;
    const scan = t < 2800 || t > 4800 ? 1e9
      : mix(-1.5, 1.5, t < 3800 ? phase(t, 2800, 3800) : 1 - phase(t, 3800, 4800)) * size.R;

    for (const p of parts) {
      const out = inOut(phase(t, 1200 + p.delay * 400, 2300 + p.delay * 500));
      if (out <= 0) continue;
      // globo de dados em 3D
      const lat = Math.acos(1 - 2 * (p.u / TAU)) , lon = p.v * 7 + t / 1100;
      const depth = Math.sin(lat) * Math.sin(lon);
      let x = mix(p.hx, Math.sin(lat) * Math.cos(lon) * size.R * 1.15, out);
      let y = mix(p.hy, -Math.cos(lat) * size.R * 1.15, out);
      let r = 0.6 + (depth + 1) * 0.5, alpha = 0.25 + (depth + 1) * 0.35, tone = p.tone;
      if (Math.abs(x - scan) < 14) { tone = 2; r *= 1.9; alpha = 1; }

      // órbitas finais
      const rest = inOut(phase(t, 4800 + p.delay * 500, 5900 + p.delay * 400));
      if (rest > 0) {
        const turn = (p.lane * Math.PI) / 3;
        const a = p.u * 3 + t / (1300 + p.lane * 300) * (p.lane === 1 ? -1 : 1);
        const ox = Math.cos(a) * size.R * 1.55, oy = Math.sin(a) * size.R * 0.45;
        x = mix(x, ox * Math.cos(turn) - oy * Math.sin(turn), rest);
        y = mix(y, ox * Math.sin(turn) + oy * Math.cos(turn), rest);
        if ((p.u * 1000) % 3 > 1.4) alpha *= 1 - rest;
        r = mix(r, 1, rest);
      }
      dot(cx + x, cy + y, r, tone, alpha * Math.min(1, out * 4));
    }
  }

  function logo(t, still) {
    const first = 1 - phase(t, 1200, 1700);
    const back = phase(t, 5600, 6400);
    const show = still ? 1 : Math.max(first, back);
    if (show <= 0) return;

    const g = shine.getContext("2d");
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, shine.width, shine.height);
    g.drawImage(art, 0, 0);
    const s = mix(-0.4, 1.4, inOut(phase(t, 250, 1150))) * shine.width;
    const band = g.createLinearGradient(s - 90, 0, s + 90, 70);
    band.addColorStop(0, "rgba(255,248,238,0)");
    band.addColorStop(0.5, "rgba(255,248,238,0.85)");
    band.addColorStop(1, "rgba(255,248,238,0)");
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = band;
    g.fillRect(0, 0, shine.width, shine.height);

    // pulsa junto com o som de processamento
    const pulse = t > SETTLED ? Math.exp(-((t - SETTLED) % 1600) / 220) : 0;
    let k = mix(0.9, 1, outCubic(phase(t, 0, 600)));
    if (still || back > 0) k = 0.72 + pulse * 0.05;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = show;
    ctx.shadowColor = "rgba(217,119,87,0.95)";
    ctx.shadowBlur = 30 + pulse * 25;
    ctx.drawImage(shine, (width - size.w * k) / 2, (height - size.h * k) / 2, size.w * k, size.h * k);
    ctx.shadowBlur = 0;
  }

  function draw(t) {
    background(t);
    // arcos de inicialização ao redor do ícone
    const boot = (1 - phase(t, 1200, 1600)) * 0.7;
    ring(size.h * 0.68, boot, t / 260, TAU * outCubic(phase(t, 0, 900)));
    ring(size.h * 0.8, boot * 0.5, -t / 350, TAU * 0.6);
    for (const s of [1200, 1450, 6200]) {
      const p = phase(t, s, s + 1200);
      if (p > 0 && p < 1) ring(size.h * 0.4 + outCubic(p) * size.R * 2, (1 - p) * 0.45);
    }
    swarm(t);
    logo(t, false);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function still() {
    background(SETTLED);
    logo(SETTLED, true);
    ctx.globalAlpha = 1;
  }

  /* ---------- controle ---------- */

  const isActive = () =>
    grid.classList.contains("is-running") && grid.dataset.model === "claude";

  function loop(now) {
    if (!running) return;
    const t = Math.max(0, now - startedAt);
    draw(t);
    sound(t);
    raf = requestAnimationFrame(loop);
  }

  async function start() {
    const id = ++run;
    running = true;
    const img = await loadLogo;
    if (id !== run || !running) return;
    if (!art) prepare(img);
    build();
    if (initScannerAudio()) bus = newBus();
    next = 0;
    step = -1;
    if (REDUCED) { playScannerStart(); return still(); }
    startedAt = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    run++;
    running = false;
    cancelAnimationFrame(raf);
    stopScannerAudio();
  }

  function sync() {
    if (isActive() && !running) start();
    else if (!isActive() && running) stop();
  }

  new MutationObserver(sync)
    .observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });

  new ResizeObserver(() => {
    if (!running || !art) return;
    build();
    if (REDUCED) still();
  }).observe(grid);

  sync();
})();
