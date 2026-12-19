(() => {
    const intro = document.getElementById("goplayIntro");
    if (!intro) return;

    const skipPanelKey = "goplay_intro_skip_panel_once";
    const path = window.location.pathname.toLowerCase();
    const isLoginPage = path === "/" || path.endsWith("/index.html");

    // A página inicial agenda um único salto no painel após o login. A abertura
    // permanece em cada rota quando ela é iniciada diretamente, sem repetição.
    try {
        if (isLoginPage) {
            window.sessionStorage.setItem(skipPanelKey, "1");
        } else if (window.sessionStorage.getItem(skipPanelKey) === "1") {
            window.sessionStorage.removeItem(skipPanelKey);
            intro.remove();
            return;
        }
    } catch (_) {
        // Se o armazenamento da sessão estiver indisponível, a animação ainda funciona.
    }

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
