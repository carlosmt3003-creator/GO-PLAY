(() => {
    "use strict";

    try {
        localStorage.removeItem("goplay_notificacoes_ativas");
    } catch (_) {
        // O site continua funcionando mesmo se o armazenamento estiver indisponível.
    }

    if (!("serviceWorker" in navigator)) return;

    void (async () => {
        try {
            const registrations = await navigator.serviceWorker.getRegistrations();
            const legacyPushRegistrations = registrations.filter((registration) =>
                [registration.active, registration.waiting, registration.installing].some((worker) => {
                    if (!worker?.scriptURL) return false;
                    try {
                        return new URL(worker.scriptURL, window.location.href)
                            .pathname.endsWith("/firebase-messaging-sw.js");
                    } catch (_) {
                        return false;
                    }
                })
            );

            await Promise.all(legacyPushRegistrations.map(async (registration) => {
                try {
                    const subscription = await registration.pushManager?.getSubscription?.();
                    if (subscription) await subscription.unsubscribe();
                } catch (_) {
                    // Tenta remover o registro mesmo se a inscrição já estiver inválida.
                }

                try {
                    await registration.unregister();
                } catch (_) {
                    // Falha na limpeza não deve interromper o GO PLAY.
                }
            }));
        } catch (_) {
            // O site permanece funcional se o navegador não permitir consultar registros.
        }
    })();
})();
