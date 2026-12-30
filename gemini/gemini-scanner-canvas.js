"use strict";
(() => {
  const C = {
    model: "gemini", event: "gemini", logos: [["gemini", "Gemini"]],
    t: { scan: 1.4, analyze: 3.6, merge: 5.4, lock: 6.4, end: 8.2 },
    root: 73.4, sweep: 2600, reverb: 0.65, wave: "sine",
    scale: [1, 1.125, 1.406, 1.5, 1.875], chord: [1, 1.5, 1.875, 2.813], nodes: 16,
    bg: "#05050f", colors: ["#5b8cff", "#c9b6ff"],
    motif: ({ t, x, y, R, c1, c2, TAU, line, ctx, a }) => { // órbitas gêmeas
      [1, -1].forEach(s => {
        line(a * 0.45, s > 0 ? c1 : c2, 1, () => ctx.ellipse(x, y, R * 1.45, R * 0.48, s * 0.6, 0, TAU));
        const g = t * 2.2 * s, ex = Math.cos(g) * R * 1.45, ey = Math.sin(g) * R * 0.48, r = s * 0.6;
        line(a, c2, 4, () => ctx.arc(x + ex * Math.cos(r) - ey * Math.sin(r), y + ex * Math.sin(r) + ey * Math.cos(r), 2, 0, TAU));
      });
    }
  };
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  /* Linha do tempo única: imagem e som leem os mesmos instantes (segundos). */
  const T = C.t, END = T.end, TAU = Math.PI * 2;
  const TICKS = Array.from({ length: C.nodes }, (_, i) => T.analyze + i * (T.merge - T.analyze - 0.15) / C.nodes);
  const REDUCED = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const clamp = v => Math.min(1, Math.max(0, v));
  const ph = (t, a, b) => clamp((t - a) / (b - a));
  const ease = x => x * x * (3 - 2 * x);
  // posição da linha de leitura: -1 (topo) a 1 (base), ida e volta
  const scanPos = t => -Math.cos(ph(t, T.scan, T.analyze) * TAU);

  let W = 1, H = 1, raf = 0, t0 = 0, run = 0, running = false, done = false;
  let ac = null, out = null, voice = null, rendered = null, volume = 0.8, muted = false;

  /* ---------- som: renderizado uma vez, com a duração exata da animação ---------- */

  function render(rate) {
    const o = new OfflineAudioContext(2, Math.ceil(END * rate), rate);
    const comp = o.createDynamicsCompressor(), master = o.createGain(), verb = o.createConvolver(), wet = o.createGain();
    comp.threshold.value = -16; comp.ratio.value = 4;
    master.connect(comp).connect(o.destination);
    master.gain.setValueAtTime(1, END - 0.5);
    master.gain.linearRampToValueAtTime(0, END);
    const ir = o.createBuffer(2, rate * 1.6, rate), noise = o.createBuffer(1, rate * 2, rate);
    for (let c = 0; c < 2; c++) ir.getChannelData(c).forEach((_, i, d) => d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2));
    noise.getChannelData(0).forEach((_, i, d) => d[i] = Math.random() * 2 - 1);
    verb.buffer = ir; wet.gain.value = C.reverb; verb.connect(wet).connect(master);

    function tone({ at, dur, f, to = f, vol, type = "sine", pan = 0, atk = 0.008, send = 0.5, hiss, q = 4, swell }) {
      const g = o.createGain(), p = o.createStereoPanner(), s = o.createGain();
      let src, freq;
      if (hiss) {
        src = o.createBufferSource(); src.buffer = noise; src.loop = true;
        const bp = o.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = q;
        src.connect(bp).connect(g); freq = bp.frequency;
      } else {
        src = o.createOscillator(); src.type = type; src.connect(g); freq = src.frequency;
      }
      freq.setValueAtTime(f, at); freq.exponentialRampToValueAtTime(to, at + dur);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + (swell ? dur * swell : atk));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      p.pan.value = pan; s.gain.value = send;
      g.connect(p).connect(master); p.connect(s).connect(verb);
      src.start(at); src.stop(at + dur + 0.02);
    }
    const R = C.root;

    // 1. inicialização: base grave e um toque por segmento do anel
    tone({ at: 0, dur: T.scan, f: R, vol: 0.2, swell: 0.6 });
    tone({ at: 0, dur: T.scan, f: R * 1.5, vol: 0.07, swell: 0.7, type: "triangle" });
    for (let i = 0; i < 6; i++) tone({ at: 0.15 + i * (T.scan - 0.5) / 6, dur: 0.18, f: R * 8 * C.scale[i % C.scale.length], vol: 0.06, type: C.wave, pan: (i - 2.5) / 3 });

    // 2. varredura: o filtro sobe e desce junto com a linha na tela
    const len = T.analyze - T.scan;
    for (let i = 0; i < 16; i++) {
      const a = T.scan + i * len / 16, hz = x => C.sweep * Math.pow(2, -scanPos(x) * 1.6);
      tone({ at: a, dur: len / 16 + 0.08, f: hz(a), to: hz(a + len / 16), vol: 0.16, hiss: true, q: 7, atk: 0.07 });
      tone({ at: a, dur: len / 16 + 0.08, f: hz(a) / 4, to: hz(a + len / 16) / 4, vol: 0.035, atk: 0.07 });
    }
    [T.scan, T.scan + len / 2].forEach(a => tone({ at: a, dur: 0.6, f: R * 2, to: R, vol: 0.28 }));

    // 3. análise: cada ponto que acende tem o seu som, no mesmo lado da tela
    TICKS.forEach((at, i) => {
      const f = R * 8 * C.scale[(i * 3) % C.scale.length];
      tone({ at, dur: 0.14, f, vol: 0.08, type: C.wave, pan: Math.cos(i / C.nodes * TAU) * 0.7 });
      tone({ at, dur: 0.025, f: 5200, vol: 0.05, hiss: true, q: 2, atk: 0.002 });
      if (i % 4 === 0) tone({ at, dur: 0.35, f: R, to: R * 0.75, vol: 0.18 });
    });

    // 4. convergência: tensão crescente até o travamento
    const m = T.lock - T.merge;
    tone({ at: T.merge, dur: m, f: 300, to: 6000, vol: 0.2, hiss: true, q: 1.5, swell: 0.96 });
    tone({ at: T.merge, dur: m, f: R * 2, to: R * 8, vol: 0.09, swell: 0.96, type: "triangle" });

    // 5. confirmação e cauda, terminando junto com a imagem
    tone({ at: T.lock, dur: 0.9, f: R * 2.5, to: R * 0.8, vol: 0.55, atk: 0.004 });
    tone({ at: T.lock, dur: 0.12, f: 2400, vol: 0.18, hiss: true, q: 0.8, atk: 0.002 });
    C.chord.forEach((n, i) => tone({ at: T.lock + i * 0.035, dur: END - T.lock - i * 0.035, f: R * 4 * n, vol: 0.085, type: i ? "sine" : "triangle", pan: (i - 1.5) / 3, send: 0.9 }));
    return o.startRendering();
  }

  const allowed = () => {
    try { return localStorage.getItem("goplay_master_audio_muted") !== "true" && localStorage.getItem("goplay_ai_audio_muted") !== "true" && grid.dataset.audioMuted !== "true"; }
    catch { return true; }
  };
  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ac) { ac = new AC(); out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination); }
    ac.resume().catch(() => {});
    rendered ||= render(ac.sampleRate);
  }
  function stopAudio() {
    if (!voice) return;
    const v = voice; voice = null;
    v.g.gain.setTargetAtTime(0, ac.currentTime, 0.015);
    v.src.stop(ac.currentTime + 0.08);
  }
  const now = () => voice ? ac.currentTime - voice.start : (performance.now() - t0) / 1000;

  async function playAudio(offset) {
    if (!allowed() || muted) return;
    unlock();
    if (!ac) return;
    const id = run;
    await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 300))]).catch(() => {});
    const buffer = await rendered;
    if (id !== run || !running || ac.state !== "running" || muted) return;
    stopAudio();
    const at = offset ?? now();
    if (at >= END) return;
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buffer; src.connect(g).connect(out);
    g.gain.setValueAtTime(at > 0.05 ? 0 : 1, ac.currentTime);
    g.gain.linearRampToValueAtTime(1, ac.currentTime + 0.03);
    voice = { src, g, start: ac.currentTime - at };
    t0 = performance.now() - at * 1000;
    src.start(0, at);
  }

  /* ---------- imagem ---------- */

  const logos = C.logos.map(([file, label]) => new Promise(resolve => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    const text = () => {
      c.width = 600; c.height = 240;
      g.fillStyle = "#eef2f7"; g.font = "600 104px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(label, 300, 120);
      resolve(c);
    };
    const img = new Image();
    img.onerror = text;
    img.onload = () => {
      c.width = img.naturalWidth || 300; c.height = img.naturalHeight || 300;
      g.drawImage(img, 0, 0, c.width, c.height);
      try { // clareia logos escuras
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let sum = 0, n = 0;
        for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 80) { sum += d[i] + d[i + 1] + d[i + 2]; n++; }
        if (n && sum / n / 3 < 60) { g.globalCompositeOperation = "source-in"; g.fillStyle = "#eef2f7"; g.fillRect(0, 0, c.width, c.height); }
      } catch {}
      resolve(c);
    };
    img.src = `../img/${file}.webp`;
  }));
  let art = [];

  function build() {
    const r = grid.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = W * d; canvas.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  function line(a, color, width, path) {
    if (a <= 0.005) return;
    ctx.globalAlpha = clamp(a); ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); path(); ctx.stroke();
  }
  const arc = (x, y, r, a, c, w, from = 0, len = TAU) => line(a, c, w, () => ctx.arc(x, y, r, from, from + len));
  function image(img, x, y, box, a) {
    const k = box / Math.max(img.width, img.height);
    ctx.globalAlpha = clamp(a);
    ctx.drawImage(img, x - img.width * k / 2, y - img.height * k / 2, img.width * k, img.height * k);
  }

  function draw(t) {
    const x = W / 2, y = H / 2, R = Math.min(W, H) * 0.3, [c1, c2] = C.colors;
    const fade = 1 - ph(t, END - 0.5, END), merge = ease(ph(t, T.merge, T.lock));
    const hit = t < T.lock ? 0 : Math.exp(-(t - T.lock) * 3.5);
    ctx.globalAlpha = 1; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.save();
    const halo = ctx.createRadialGradient(x, y, 0, x, y, R * 2);
    halo.addColorStop(0, c1); halo.addColorStop(1, "transparent");
    ctx.globalAlpha = (0.08 + 0.1 * merge + 0.2 * hit) * fade; ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);

    // anel segmentado de inicialização
    for (let i = 0; i < 6; i++) {
      const at = 0.15 + i * (T.scan - 0.5) / 6;
      arc(x, y, R * 1.22, ph(t, at, at + 0.2) * 0.8 * fade, c1, 2, i * TAU / 6 + t * 0.12, TAU / 6 - 0.12);
    }
    C.motif({ ctx, t, x, y, R, c1, c2, T, TAU, line, arc, a: ph(t, 0.4, T.scan) * (1 - merge) * fade });

    // pontos de análise
    TICKS.forEach((at, i) => {
      const lit = ph(t, at, at + 0.08);
      if (!lit) return;
      const ang = i / C.nodes * TAU, d = R * (1.05 - merge * 0.55);
      const px = x + Math.cos(ang) * d, py = y + Math.sin(ang) * d, flash = Math.exp(-(t - at) * 6);
      arc(px, py, 2 + flash * 3, (1 - merge) * fade, c2, 2);
      line((0.12 + flash * 0.7) * (1 - merge) * fade, c2, 1, () => { ctx.moveTo(px, py); ctx.lineTo(x + Math.cos(ang) * R * 0.6, y + Math.sin(ang) * R * 0.6); });
    });

    // logos
    const many = art.length > 1;
    art.forEach((img, i) => {
      const ang = i / art.length * TAU - TAU / 4, d = many ? R * 0.52 * (1 - merge * 0.12) : 0;
      image(img, x + Math.cos(ang) * d, y + Math.sin(ang) * d, R * (many ? 0.42 : 0.85 + 0.05 * hit), ph(t, 0, 0.8) * fade);
    });

    // linha de leitura
    if (t > T.scan && t < T.analyze) {
      const sy = y + scanPos(t) * R, a = Math.min(1, (t - T.scan) * 5, (T.analyze - t) * 5);
      const g = ctx.createLinearGradient(x - R * 1.2, 0, x + R * 1.2, 0);
      g.addColorStop(0, "transparent"); g.addColorStop(0.5, c2); g.addColorStop(1, "transparent");
      ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - R * 1.2, sy - 1, R * 2.4, 2);
      ctx.globalAlpha = a * 0.12; ctx.fillRect(x - R * 1.2, sy - 14, R * 2.4, 28);
    }
    // travamento: onda de choque
    if (t >= T.lock) {
      const p = ph(t, T.lock, T.lock + 0.9);
      arc(x, y, R * (0.75 + p * 1.1), (1 - p) * fade, c2, 3 - 2 * p);
      arc(x, y, R * 0.78, ph(t, T.lock, T.lock + 0.15) * fade, c1, 2);
    }
    // estado e progresso
    const label = t < T.scan ? "Iniciando" : t < T.analyze ? "Lendo dados" : t < T.merge ? "Analisando" : t < T.lock ? "Consolidando" : "Análise concluída";
    const w = Math.min(W * 0.6, 280), by = H - 26;
    ctx.globalAlpha = fade; ctx.fillStyle = "#c9d1dc"; ctx.font = "500 13px system-ui, sans-serif";
    ctx.textAlign = "left"; ctx.fillText(label, x - w / 2, by - 9);
    ctx.textAlign = "right"; ctx.fillText(Math.round(ph(t, 0, T.lock) * 100) + "%", x + w / 2, by - 9);
    ctx.globalAlpha = 0.15 * fade; ctx.fillRect(x - w / 2, by, w, 2);
    ctx.globalAlpha = fade; ctx.fillStyle = c1; ctx.fillRect(x - w / 2, by, w * ph(t, 0, T.lock), 2);
    ctx.restore();
  }

  /* ---------- controle ---------- */

  const active = () => grid.classList.contains("is-running") && grid.dataset.model === C.model;

  function finish() {
    running = false; done = true; voice = null;
    cancelAnimationFrame(raf);
    grid.dispatchEvent(new CustomEvent(`goplay:${C.event}-animation-ended`));
  }
  function loop() {
    if (!running) return;
    const t = Math.min(END, Math.max(0, now()));
    draw(t);
    if (t < END) raf = requestAnimationFrame(loop); else finish();
  }
  async function start() {
    const id = ++run;
    running = true; muted = false;
    const loaded = await Promise.all(logos);
    if (id !== run) return;
    art = loaded; build();
    if (REDUCED) { draw(T.lock + 1); return finish(); }
    t0 = performance.now();
    await playAudio(0); // imagem e som partem juntos
    if (id !== run) return;
    if (!voice) t0 = performance.now();
    loop();
  }
  function sync() {
    if (active()) { if (!running && !done) start(); return; }
    run++; running = false; done = false;
    cancelAnimationFrame(raf); stopAudio();
  }
  const silence = () => { if (running) { t0 = performance.now() - now() * 1000; muted = true; stopAudio(); } };
  const resume = () => { if (running && active()) { muted = false; playAudio(); } };

  const setVolume = v => {
    if (!Number.isFinite(+v)) return;
    volume = clamp(+v);
    out?.gain.setTargetAtTime(volume, ac.currentTime, 0.02);
  };
  const previous = window.setScannerVolume;
  window.setScannerVolume = v => { previous?.(v); setVolume(v); };

  ["pointerdown", "keydown"].forEach(e => document.addEventListener(e, unlock, { capture: true, passive: true }));
  new MutationObserver(sync).observe(grid, { attributes: true, attributeFilter: ["class", "data-model"] });
  new ResizeObserver(() => { if (running && art.length) build(); }).observe(grid);
  grid.addEventListener("goplay:shared-scanner-stop-audio", silence);
  grid.addEventListener("goplay:shared-scanner-play-audio", resume);
  grid.addEventListener(`goplay:${C.model}-scanner-resume-audio`, resume);
  sync();
})();
