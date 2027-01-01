(() => {
    "use strict";

    const body = document.body;
    const toggle = document.getElementById("goplayMenuToggle");
    const menu = document.getElementById("goplayMenu");
    const backdrop = document.getElementById("goplayMenuBackdrop");
    const closeButton = document.getElementById("goplayMenuClose");
    const viewButtons = [...document.querySelectorAll("[data-goplay-view]")];

    if (!body || !toggle || !menu || !backdrop || !closeButton) return;

    let previousFocus = null;
    body.dataset.goplayView = "main";

    function openMenu() {
        previousFocus = document.activeElement;
        menu.hidden = false;
        backdrop.hidden = false;
        body.classList.add("goplay-menu-open");
        toggle.setAttribute("aria-expanded", "true");
        closeButton.focus();
    }

    function closeMenu({ restoreFocus = true } = {}) {
        menu.hidden = true;
        backdrop.hidden = true;
        body.classList.remove("goplay-menu-open");
        toggle.setAttribute("aria-expanded", "false");
        if (restoreFocus) (previousFocus || toggle).focus();
    }

    function setView(view) {
        if (view !== "main" && view !== "agents" && view !== "history") return;
        body.dataset.goplayView = view;
        viewButtons.forEach(button => {
            const active = button.dataset.goplayView === view;
            button.classList.toggle("is-active", active);
            if (active) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });
        closeMenu();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    toggle.addEventListener("click", openMenu);
    closeButton.addEventListener("click", () => closeMenu());
    backdrop.addEventListener("click", () => closeMenu());
    viewButtons.forEach(button => button.addEventListener("click", () => setView(button.dataset.goplayView)));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !menu.hidden) closeMenu();
    });
})();
