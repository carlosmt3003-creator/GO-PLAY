"use strict";
(() => {
  // Base isolada para a futura animação compartilhada por todas as IAs.
  // Este arquivo ainda não é importado pelo index.html e não altera os scanners atuais.
  const grid = document.getElementById("historyGrid");
  const canvas = document.getElementById("gptParticleCanvas");
  const ctx = canvas?.getContext("2d");
  if (!grid || !ctx) return;

  const MODELOS_COMPARTILHADOS = new Set([
    "gpt",
    "deepseek",
    "claude",
    "gemini"
  ]);

  const isSharedScannerActive = () =>
    grid.classList.contains("is-running") &&
    MODELOS_COMPARTILHADOS.has(grid.dataset.model);

  // Ponto de partida para o próximo prompt:
  // 1. implementar a animação aprovada usando o canvas acima;
  // 2. iniciar/parar somente quando isSharedScannerActive() mudar;
  // 3. integrar ao index.html após decidir como substituir os scanners individuais.
  // Não conecte este arquivo junto aos quatro scanners atuais: isso sobreporia animações.
  void isSharedScannerActive;
})();
