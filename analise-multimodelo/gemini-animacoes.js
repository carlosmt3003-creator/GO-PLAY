// Ondas de "gravação", arcos com luz.
(() => {
    const box = document.getElementById("gptScanResult");
    if (!box) return;
    const BARS = 17;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    const bars = ["left", "right"].flatMap(side => {
        const wave = document.createElement("div");
        wave.className = `gfx-wave gfx-wave--${side}`;
        wave.setAttribute("aria-hidden", "true");
        box.append(wave);
        return Array.from({ length: BARS }, (_, i) => {
            const el = wave.appendChild(document.createElement("i"));
            // pos: 0 = barra mais próxima do centro
            const pos = side === "left" ? BARS - 1 - i : i;
            return { el, pos, level: .07 };
        });
    });

    box.insertAdjacentHTML("beforeend",
        `<svg class="gfx-arcs" viewBox="0 0 688 420" aria-hidden="true">
            <path pathLength="100" d="M145 313 A195 146 0 0 1 535 313"/>
            <path pathLength="100" d="M180 313 A160 116 0 0 1 500 313"/>
        </svg>`);

    let frame = 0;

    // Ajuste da velocidade: menor = mais lento
    const SPEED = 2.6;
    // Ajuste da suavidade: menor = mais suave
    const SMOOTH = 5;
    let last = 0;

    function draw(ms) {
        const t = ms / 1000;
        // Mesmo movimento em telas de 60, 90 ou 120 Hz
        const dt = last ? Math.min(.05, (ms - last) / 1000) : 1 / 60;
        last = ms;
        const ease = 1 - Math.exp(-SMOOTH * dt);
        // "Voz": sobe e desce devagar, sem pausas bruscas
        const voice = .65 + .2 * Math.sin(t * .9) + .15 * Math.sin(t * 1.7);
        for (const bar of bars) {
            const x = t * SPEED - bar.pos * .45; // a onda sai do centro para fora
            const noise = .5 + .5 * (Math.sin(x) * .65 + Math.sin(x * 1.6 + bar.pos * .4) * .35);
            const fade = 1 - bar.pos / (BARS * 1.25);
            const target = .07 + noise * voice * fade * .9;
            bar.level += (target - bar.level) * ease;
            bar.el.style.transform = `scaleY(${bar.level.toFixed(3)})`;
            bar.el.style.opacity = (.35 + bar.level * .65).toFixed(2);
        }
        frame = requestAnimationFrame(draw);
    }

    function sync() {
        cancelAnimationFrame(frame);
        last = 0;
        const active = !box.hidden && box.dataset.ai === "gemini";
        if (active && !reduced.matches) frame = requestAnimationFrame(draw);
        else bars.forEach(b => { b.el.style.transform = ""; b.el.style.opacity = ""; });
    }

    new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ["hidden", "data-ai"] });
    reduced.addEventListener("change", sync);
    sync();
})();
