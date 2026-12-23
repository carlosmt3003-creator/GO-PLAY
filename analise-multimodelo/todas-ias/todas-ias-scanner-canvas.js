"use strict";

(() => {
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");

  if (!grid || !ctx) return;

  const AUDIO_URL = "./audio/ai-scanner-cinematic.mp3?v=202612231331";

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
    ia.img.src = `../img/${ia.name}.webp`;
  });

  // Mesma duração do MP3 (5,9 s).
  const T = { scan: 900, orbit: 2200, fuse: 3100, impact: 3700, seal: 4700, sign: 5200, end: 5900 };

  // Instantes dos pulsos, idênticos aos do MP3.
  const PULSES = [1000, 1190, 1370, 1540, 1700, 1850, 1990, 2120, 2250, 2370, 2480, 2590, 2690, 2790, 2880, 2970, 3050];

  let w = 1, h = 1, dots = [];
  let raf = 0, t0 = 0, running = false, starting = false, runId = 0;

  const clamp = v => Math.min(1, Math.max(0, v));
  const ease = v => v * v * (3 - 2 * v);
  const out = v => 1 - Math.pow(1 - v, 3);
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const mix = (a, b, k) => a + (b - a) * k;
  const rgba = (rgb, a) => `rgba(${rgb}, ${a})`;

  /* ---------------- ÁUDIO ---------------- */

  let audioCtx = null, gainNode = null, buffer = null, loading = null;
  let voice = null, fallback = null, volume = 0.8, token = 0;

  function isAudioAllowed() {
    try {
      return localStorage.getItem("goplay_master_audio_muted") !== "true" &&
        localStorage.getItem("goplay_ai_audio_muted") !== "true";
    } catch (_) {
      return true;
    }
  }

  function initScannerAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;

    if (!AC) {
      fallback = fallback || new Audio(AUDIO_URL);
      return Promise.resolve();
    }

    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new AC();
      gainNode = audioCtx.createGain();
      gainNode.gain.value = volume;
      gainNode.connect(audioCtx.destination);
    }

    loading = loading || fetch(AUDIO_URL)
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then(data => new Promise((ok, fail) => audioCtx.decodeAudioData(data, ok, fail)))
      .then(decoded => { buffer = decoded; })
      .catch(error => {
        console.warn("Áudio do scanner:", error);
        loading = null; // permite tentar de novo
        fallback = fallback || new Audio(AUDIO_URL);
      });

    return loading;
  }

  // Toca o MP3 a partir do ponto em que a animação está.
  async function playScannerAudio(fromBeginning = false) {
    stopScannerAudio();
    if (!running || !isAudioAllowed()) return false;

    const mine = token;

    try {
      const ready = initScannerAudio();
      const resumed = audioCtx?.resume();
      await ready;
      await resumed;

      if (mine !== token || !running || !isAudioAllowed()) return false;

      const offset = fromBeginning || starting ? 0 : elapsed(performance.now()) / 1000;
      if (offset >= T.end / 1000) return false;

      if (buffer) {
        const source = audioCtx.createBufferSource();
        const fade = audioCtx.createGain();

        source.buffer = buffer;
        source.connect(fade).connect(gainNode);

        fade.gain.setValueAtTime(offset > 0.05 ? 0 : 1, audioCtx.currentTime);
        fade.gain.linearRampToValueAtTime(1, audioCtx.currentTime + 0.02);

        source.onended = () => {
          source.disconnect();
          fade.disconnect();
          if (voice?.source === source) voice = null;
        };

        if (fromBeginning || starting) t0 = performance.now();
        source.start(0, Math.max(0, offset));
        voice = { source, fade };
        return true;
      } else if (fallback) {
        fallback.currentTime = offset;
        fallback.volume = volume;
        await fallback.play();
        if (fromBeginning || starting) t0 = performance.now() - fallback.currentTime * 1000;
        return true;
      }
    } catch (_) {
      // Bloqueio ou falha de áudio não interrompe a animação.
    }
    return false;
  }

  function stopScannerAudio() {
    token++;
    fallback?.pause();

    if (!voice) return;

    const { source, fade } = voice;
    const now = audioCtx.currentTime;

    voice = null;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(fade.gain.value, now);
    fade.gain.linearRampToValueAtTime(0, now + 0.04);
    source.stop(now + 0.05);
  }

  function setScannerVolume(value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return;

    volume = clamp(v);
    gainNode?.gain.setTargetAtTime(volume, audioCtx.currentTime, 0.02);
    if (fallback) fallback.volume = volume;
  }

  window.setScannerVolume = setScannerVolume;

  // Libera o áudio no primeiro toque (regra de autoplay dos navegadores).
  function unlock() {
    initScannerAudio();
    audioCtx?.resume().catch(() => {});
  }

  ["pointerdown", "keydown"].forEach(type =>
    document.addEventListener(type, unlock, { capture: true, passive: true })
  );

  /* ---------------- VISUAL ---------------- */

  function resize() {
    const rect = grid.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const gap = Math.max(18, Math.min(w, h) / 11);
    dots = [];

    for (let x = (w % gap) / 2; x <= w; x += gap) {
      for (let y = (h % gap) / 2; y <= h; y += gap) {
        dots.push({ x, y, dist: Math.hypot(x - w / 2, y - h / 2), ia: IAS[(x < w / 2 ? 0 : 1) + (y < h / 2 ? 0 : 2)] });
      }
    }
  }

  function circle(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    ctx.fill();
  }

  function ring(x, y, r, color, width = 1, from = 0, to = Math.PI * 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), from, to);
    ctx.stroke();
  }

  function glow(x, y, r, rgb, a) {
    if (a <= 0 || r <= 0) return;

    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(rgb, a));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function logo(ia, x, y, r, a) {
    if (a <= 0 || r <= 0) return;

    ctx.save();
    ctx.globalAlpha = a;
    glow(x, y, r * 2.1, ia.rgb, 0.32);
    circle(x, y, r, "#0b1018");

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();

    const img = ia.img;
    if (img.complete && img.naturalWidth) {
      const s = (r * 1.45) / Math.max(img.naturalWidth, img.naturalHeight);
      const iw = img.naturalWidth * s;
      const ih = img.naturalHeight * s;
      ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih);
    }
    ctx.restore();

    ring(x, y, r, rgba(ia.rgb, 0.95), Math.max(1.5, r * 0.07));
    ctx.restore();
  }

  const sizeOf = () => Math.max(16, Math.min(54, Math.min(w, h) * 0.12));

  function place(k, t, size) {
    const cx = w / 2, cy = h / 2;
    const dx = Math.max(0, Math.min(w / 2 - size * 1.7, h * 0.75));
    const dy = Math.max(0, h / 2 - size * 1.7);
    const hx = cx + (k % 2 ? dx : -dx);
    const hy = cy + (k > 1 ? dy : -dy);

    const orbit = ease(span(t, T.orbit, T.orbit + 450));
    const fuse = span(t, T.fuse, T.impact);
    const angle = [1.25, 1.75, 0.75, 0.25][k] * Math.PI +
      Math.max(0, t - T.orbit) / 420 + fuse * fuse * 7;
    const radius = Math.min(w, h) * 0.31 * (1 - fuse * fuse);

    return {
      x: mix(hx, cx + Math.cos(angle) * radius, orbit),
      y: mix(hy, cy + Math.sin(angle) * radius, orbit)
    };
  }

  // Ponto de uma curva suave entre a IA e o núcleo.
  function curve(p, k, q) {
    const cx = w / 2, cy = h / 2;
    const bend = (k === 0 || k === 3 ? 1 : -1) * 0.18;
    const mx = (p.x + cx) / 2 - (cy - p.y) * bend;
    const my = (p.y + cy) / 2 + (cx - p.x) * bend;
    const u = 1 - q;

    return [u * u * p.x + 2 * u * q * mx + q * q * cx, u * u * p.y + 2 * u * q * my + q * q * cy];
  }

  function links(t, pos) {
    const fade = span(t, T.scan, T.scan + 250) * (1 - span(t, T.impact - 200, T.impact));
    if (fade <= 0) return;

    const grow = out(span(t, T.scan, T.scan + 400));

    IAS.forEach((ia, k) => {
      ctx.strokeStyle = rgba(ia.rgb, 0.35 * fade);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let n = 0; n <= 24; n++) ctx.lineTo(...curve(pos[k], k, (n / 24) * grow));
      ctx.stroke();
    });

    // Cada pacote chega ao núcleo junto com o "clique" do áudio.
    PULSES.forEach((at, i) => {
      const k = i % 4;
      const q = (t - (at - 240)) / 240;

      if (q > 0 && q < 1) {
        for (let n = 0; n < 7; n++) {
          const tail = q - n * 0.035;
          if (tail > 0) circle(...curve(pos[k], k, tail), 3.2 - n * 0.38, rgba(IAS[k].rgb, (1 - n / 7) * fade));
        }
      }

      const hit = (t - at) / 260;
      if (hit >= 0 && hit < 1) {
        ring(w / 2, h / 2, sizeOf() * (0.6 + hit * 1.4), rgba(IAS[k].rgb, (1 - hit) * 0.7 * fade), 1.5);
      }
    });
  }

  function core(t, size) {
    const a = span(t, T.scan, T.scan + 300) * (1 - span(t, T.impact, T.impact + 150));
    if (a <= 0) return;

    const cx = w / 2, cy = h / 2;
    const charge = span(t, T.scan, T.impact);

    glow(cx, cy, size * (1.2 + charge * 1.8), "150, 215, 255", 0.55 * charge * a);
    circle(cx, cy, size * (0.1 + charge * 0.2), rgba("235, 248, 255", a));

    ctx.setLineDash([2, 6]);
    ring(cx, cy, size * 1.75, rgba("140, 205, 255", 0.45 * a), 1, t / 900, t / 900 + Math.PI * 2);
    ctx.setLineDash([]);

    ctx.lineCap = "round";
    IAS.forEach((ia, k) => {
      const done = ease(span(t, 1400 + k * 400, 1800 + k * 400));
      const from = -Math.PI / 2 + (k * Math.PI) / 2 + 0.1;
      const length = Math.PI / 2 - 0.2;

      ring(cx, cy, size * 1.3, rgba(ia.rgb, 0.16 * a), 3.5, from, from + length);
      if (done > 0) ring(cx, cy, size * 1.3, rgba(ia.rgb, a), 3.5, from, from + length * done);
    });
  }

  function draw(t) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#05070b";
    ctx.fillRect(0, 0, w, h);

    if (t >= T.end) return;

    const cx = w / 2, cy = h / 2;
    const size = sizeOf();
    const pos = IAS.map((_, k) => place(k, t, size));
    const reach = out(span(t, T.impact, T.seal)) * (Math.hypot(w, h) / 2 + 40);

    // Onda de dados após o impacto.
    if (t > T.impact) {
      const rest = 1 - span(t, T.seal, T.sign) * 0.75;

      for (const d of dots) {
        const gap = reach - d.dist;
        if (gap <= 0) continue;

        const front = 1 - clamp(gap / 70);
        circle(d.x, d.y, 1.1 + front * 2.4, rgba(d.ia.rgb, (0.22 + front * 0.78) * rest));
      }
    }

    core(t, size);
    links(t, pos);

    // Rastros da fusão.
    if (t > T.orbit + 300 && t < T.impact) {
      IAS.forEach((ia, k) => {
        for (let n = 1; n <= 12; n++) {
          const p = place(k, t - n * 22, size);
          circle(p.x, p.y, size * 0.22 * (1 - n / 13), rgba(ia.rgb, 0.45 * (1 - n / 13)));
        }
      });
    }

    // As 4 IAs: no começo são o único elemento na tela.
    IAS.forEach((ia, k) => {
      const enter = out(span(t, k * 150, k * 150 + 350));
      const gone = span(t, T.impact - 120, T.impact);

      logo(ia, pos[k].x, pos[k].y, size * (1.35 - enter * 0.35) * (1 - gone * 0.6), enter * (1 - gone));
    });

    // Impacto.
    if (t > T.impact) {
      const k = span(t, T.impact, T.seal);
      glow(cx, cy, Math.max(w, h) * 0.6, "210, 235, 255", 0.75 * (1 - span(t, T.impact, T.impact + 450)));
      if (k < 1) {
        ring(cx, cy, reach, rgba("230, 245, 255", 1 - k), 3);
        ring(cx, cy, reach * 0.72, rgba("120, 200, 255", (1 - k) * 0.6), 1.5);
      }
    }

    // Assinatura final: as 4 IAs reunidas.
    const seal = out(span(t, T.seal, T.sign));

    if (seal > 0) {
      const r = Math.min(size * 0.85, w / 12);

      IAS.forEach((ia, k) => logo(ia, mix(cx, cx + (k - 1.5) * r * 2.6, seal), cy, r, seal));

      const done = out(span(t, T.sign, T.sign + 350));
      if (done > 0) {
        const half = r * 5.1 * done;
        const y = cy + r * 1.9;
        const g = ctx.createLinearGradient(cx - half, 0, cx + half, 0);

        IAS.forEach((ia, k) => g.addColorStop(k / 3, rgba(ia.rgb, 1)));
        ctx.fillStyle = g;
        ctx.fillRect(cx - half, y, half * 2, 2.5);
        glow(cx, cy, r * 7, "150, 215, 255", 0.22 * (1 - span(t, T.sign, T.end)));
      }
    }

    ctx.fillStyle = `rgba(5, 7, 11, ${span(t, T.end - 250, T.end)})`;
    ctx.fillRect(0, 0, w, h);
  }

  /* ---------------- CONTROLE ---------------- */

  // Compensa o atraso da saída de áudio (comum no Android).
  function elapsed(now) {
    const delay = audioCtx ? (audioCtx.outputLatency ?? audioCtx.baseLatency ?? 0) * 1000 : 0;
    return Math.max(0, now - t0 - delay);
  }

  function finish() {
    if (!running) return;

    running = false;
    starting = false;
    runId++;
    cancelAnimationFrame(raf);
    raf = 0;
    // Sem corte aqui: o MP3 termina sozinho, já em silêncio.

    grid.dispatchEvent(new CustomEvent("goplay:all-ias-animation-ended"));
  }

  function loop(now) {
    if (!running) return;

    const t = elapsed(now);
    draw(t);

    if (t < T.end) raf = requestAnimationFrame(loop);
    else finish();
  }

  async function start() {
    cancelAnimationFrame(raf);
    const thisRun = ++runId;
    running = true;
    starting = true;
    t0 = performance.now();
    resize();
    draw(0);

    if (REDUCED) {
      starting = false;
      finish();
      return;
    }

    let audioStarted = false;
    if (isAudioAllowed()) audioStarted = await playScannerAudio(true);
    if (thisRun !== runId || !running) return;
    if (!audioStarted && !voice && (!fallback || fallback.paused)) t0 = performance.now();
    starting = false;
    raf = requestAnimationFrame(loop);
  }

  function stop() {
    runId++;
    running = false;
    starting = false;
    cancelAnimationFrame(raf);
    raf = 0;
    stopScannerAudio();
  }

  function sync() {
    const active = grid.classList.contains("is-running") && grid.dataset.model === "all";

    if (!active) {
      stopScannerAudio(); // também corta a cauda após o fim
      if (running) stop();
      return;
    }

    if (!running) start();
  }

  new MutationObserver(sync).observe(grid, {
    attributes: true,
    attributeFilter: ["class", "data-model"]
  });

  new ResizeObserver(() => {
    if (!running) return;

    resize();
    draw(starting ? 0 : elapsed(performance.now()));
  }).observe(grid);

  grid.addEventListener("goplay:shared-scanner-stop-audio", stopScannerAudio);
  grid.addEventListener("goplay:shared-scanner-play-audio", playScannerAudio);

  sync();
})();
