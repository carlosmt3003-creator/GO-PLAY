(() => {
    "use strict";

    // O aviso aparece no painel e na Análise Certeira, nunca na tela de login.
    const pathname = window.location.pathname.toLowerCase();
    const isPanelPage = pathname.endsWith("/painel.html");
    const isAnalysisPage = /\/analise-multimodelo(?:\/index\.html)?\/?$/.test(pathname);
    const isEmbedded = window.self !== window.top;
    // A análise embutida deixa o aviso para o painel principal, evitando que ele cubra a faixa.
    if (!isPanelPage && (!isAnalysisPage || isEmbedded)) return;

    // Em cada publicação, incremente somente a versão em version.json.
    const VERSION_FILE = new URL(isAnalysisPage ? "../version.json" : "version.json", document.baseURI);
    const DISMISSED_KEY = "goplay-dismissed-update";
    const INSTALLED_VERSION_KEY = "goplay-installed-version";
    const CHECK_INTERVAL_MS = 120_000;
    const REFRESH_DELAY_MS = 900;

    let notice;
    let checking = false;

    function createNotice() {
        if (notice) return notice;

        notice = document.createElement("aside");
        notice.className = "update-notice";
        notice.setAttribute("role", "status");
        notice.setAttribute("aria-labelledby", "updateNoticeTitle");
        notice.setAttribute("aria-describedby", "updateNoticeText");
        notice.setAttribute("aria-live", "polite");
        notice.hidden = true;
        notice.innerHTML = `
            <span class="update-notice__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                    <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
                </svg>
            </span>
            <span class="update-notice__copy">
                <strong id="updateNoticeTitle">Uma nova versão chegou</strong>
                <span id="updateNoticeText">Atualize para receber as novidades e melhorias do GO PLAY.</span>
            </span>
            <span class="update-notice__actions">
                <button class="update-notice__later" type="button">Depois</button>
                <button class="update-notice__refresh" type="button">
                    <span>Atualizar agora</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                </button>
            </span>
            <span class="update-notice__progress" role="progressbar" aria-label="Atualizando o GO PLAY" aria-valuetext="A atualização está sendo preparada." hidden>
                <span class="update-notice__progress-bar"></span>
            </span>
        `;
        document.body.append(notice);

        notice.querySelector(".update-notice__later").addEventListener("click", () => {
            const version = notice.dataset.version;
            try {
                sessionStorage.setItem(DISMISSED_KEY, version);
            } catch (_) {
                // O aviso ainda pode ser fechado quando o armazenamento estiver indisponível.
            }
            notice.classList.remove("is-visible");
            window.setTimeout(() => { notice.hidden = true; }, 260);
        });

        notice.querySelector(".update-notice__refresh").addEventListener("click", () => {
            const button = notice.querySelector(".update-notice__refresh");
            if (button.disabled) return;
            button.disabled = true;
            button.querySelector("span").textContent = "Preparando…";
            notice.setAttribute("aria-busy", "true");
            notice.classList.add("is-updating");
            notice.querySelector(".update-notice__progress").hidden = false;
            try {
                localStorage.setItem(INSTALLED_VERSION_KEY, notice.dataset.version);
            } catch (_) {
                // A recarga ainda funciona se o armazenamento estiver indisponível.
            }

            const destination = new URL(window.location.href);
            destination.searchParams.set("_gp_refresh", notice.dataset.version || Date.now());
            window.setTimeout(() => window.location.replace(destination.href), REFRESH_DELAY_MS);
        });

        return notice;
    }

    function showNotice(version) {
        let dismissedVersion = "";
        try {
            dismissedVersion = sessionStorage.getItem(DISMISSED_KEY) || "";
        } catch (_) {
            // Segue sem persistir a opção "Depois".
        }
        if (dismissedVersion === version) return;

        const card = createNotice();
        card.dataset.version = version;
        card.hidden = false;
        window.requestAnimationFrame(() => card.classList.add("is-visible"));
    }

    async function checkForUpdate() {
        if (checking || document.visibilityState === "hidden") return;
        checking = true;

        try {
            const url = new URL(VERSION_FILE.href);
            url.searchParams.set("_", String(Date.now()));
            const response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
            if (!response.ok) return;

            const data = await response.json();
            const latestVersion = String(data.version || "").trim();
            if (latestVersion) {
                let installedVersion = "";
                try {
                    installedVersion = localStorage.getItem(INSTALLED_VERSION_KEY) || "";
                    if (!installedVersion) {
                        localStorage.setItem(INSTALLED_VERSION_KEY, latestVersion);
                        installedVersion = latestVersion;
                    }
                } catch (_) {
                    installedVersion = latestVersion;
                }
                if (latestVersion !== installedVersion) showNotice(latestVersion);
            }
        } catch (error) {
            // A verificação é silenciosa: falhas de rede não interrompem o site.
            console.debug("Não foi possível verificar atualizações agora.", error);
        } finally {
            checking = false;
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", checkForUpdate, { once: true });
    } else {
        checkForUpdate();
    }
    window.setInterval(checkForUpdate, CHECK_INTERVAL_MS);
    window.addEventListener("focus", checkForUpdate);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") checkForUpdate();
    });
})();
