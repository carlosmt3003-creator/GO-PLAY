(() => {
    const intro = document.getElementById("goplayIntro");
    if (!intro) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
        intro.remove();
        return;
    }

    // Começa depois que o DOM foi montado, evitando que carregamentos externos
    // consumam a duração das animações antes de elas aparecerem.
    window.requestAnimationFrame(() => {
        intro.classList.add("is-playing");
        window.setTimeout(() => {
            intro.classList.add("is-exiting");
            window.setTimeout(() => intro.remove(), 300);
        }, 2700);
    });
})();
