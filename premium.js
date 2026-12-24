/* Microinterações GO-PLAY: não lê nem altera a lógica da aplicação. */
(() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = "cubic-bezier(.22,1,.36,1)";
  const can = el => !calm.matches && typeof el.animate === "function";

  document.addEventListener("pointerdown", e => {
    const b = e.target.closest("button, .card-cta");
    if (!b || b.disabled || b.matches(".floating-die") || !can(b)) return;
    b.animate([{ scale: 1 }, { scale: .96 }, { scale: 1 }], { duration: 220, easing: ease });
  }, { passive: true });

  document.querySelectorAll("img:not([fetchpriority])").forEach(i => { i.decoding = "async"; });

  if (!("IntersectionObserver" in window)) return;
  const blocks = document.querySelectorAll(".panel, .browser-panel, .daily-login-card, .game-card");
  const seen = new WeakSet();
  const io = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    target.classList.toggle("gp-off", !isIntersecting);
    if (!isIntersecting || seen.has(target)) return;
    seen.add(target);
    if (can(target)) target.animate([{ opacity: 0, translate: "0 14px" }, { opacity: 1, translate: "0 0" }], { duration: 420, easing: ease });
  }), { rootMargin: "60px" });
  blocks.forEach(b => io.observe(b));
})();
