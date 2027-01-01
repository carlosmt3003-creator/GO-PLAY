(() => {
    "use strict";
    const root = document.documentElement;
    root.classList.add("goplay-auth-pending");

    const auth = window.GOPlayAuth;
    if (!auth) {
        window.location.replace("index.html?auth=unavailable");
        return;
    }

    auth.getAuthenticatedProfile().then(({ user, profile }) => {
        if (!user || !profile) {
            try { sessionStorage.setItem("goplay_auth_message", "Entre com sua conta Supabase para continuar."); } catch (_) {}
            window.location.replace("index.html");
            return;
        }
        root.classList.remove("goplay-auth-pending");
        window.dispatchEvent(new CustomEvent("goplay:authenticated", { detail: { user, profile } }));
    }).catch(() => {
        auth.clearCompatibilitySession();
        window.location.replace("index.html?auth=unavailable");
    });
})();
