// Animações extras das caixas GPT, DeepSeek e Claude.
// Cria uma camada própria dentro de #gptScanResult; não altera o conteúdo existente.
(() => {
    const box = document.getElementById("gptScanResult");
    if (!box) return;
    const layer = document.createElement("div");
    layer.className = "ia-fx";
    layer.setAttribute("aria-hidden", "true");
    const dots = Array.from({ length: 8 }, (_, i) =>
        `<i style="--a:${i * 45}deg;--o:${i % 2 ? .45 : .9}"></i>`).join("");
    layer.innerHTML = `<div class="ia-orbit">${dots}</div><div class="ia-glow"></div><div class="ia-shine"></div>`;
    box.append(layer);
})();
