/* GO PLAY — sincronização de documentos privados por auth.uid(). */
(() => {
    "use strict";

    const auth = window.GOPlayAuth;
    const client = auth?.client;
    const ALLOWED = new Set(["history", "qia", "wallet", "preferences"]);
    const SNAPSHOT_WRITABLE = new Set(["history", "qia", "preferences"]);
    let userId = null;
    let generation = 0;
    let readyPromise = null;
    const timers = new Map();
    const pending = new Map();

    function emitStatus(status, detail = {}) {
        try {
            window.dispatchEvent(new CustomEvent("goplay:cloud-status", {
                detail: { status, userId, ...detail }
            }));
        } catch (_) { /* A sincronização continua mesmo sem observadores de status. */ }
    }

    function validDocumentType(type) { return ALLOWED.has(String(type || "")); }

    async function validateIdentity() {
        const requestedGeneration = generation;
        if (!client || !auth?.getAuthenticatedProfile) {
            userId = null;
            return null;
        }
        try {
            const result = await auth.getAuthenticatedProfile();
            const id = result?.user?.id;
            const valid = !result?.error && typeof id === "string" &&
                /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) &&
                result?.profile?.user_id === id;
            if (requestedGeneration !== generation) return userId;
            userId = valid ? id : null;
            emitStatus(userId ? "ready" : "signed_out");
            return userId;
        } catch (_) {
            if (requestedGeneration === generation) userId = null;
            emitStatus("error", { message: "Não foi possível validar a sessão para sincronizar." });
            return null;
        }
    }

    function refreshIdentity() {
        generation += 1;
        userId = null;
        const current = validateIdentity();
        readyPromise = current;
        return current;
    }

    async function ready() {
        if (!readyPromise) readyPromise = validateIdentity();
        return readyPromise;
    }

    async function loadDocument(type) {
        if (!validDocumentType(type)) throw new Error("Tipo de documento GO PLAY inválido.");
        const uid = await ready();
        if (!uid) return { document: null, userId: null, error: new Error("Sessão autenticada necessária.") };
        const result = await client.from("goplay_user_documents")
            .select("document,revision,updated_at")
            .eq("user_id", uid)
            .eq("document_type", type)
            .maybeSingle();
        if (uid !== userId) return { document: null, userId: null, error: new Error("A conta mudou durante a leitura.") };
        if (result.error) return { document: null, userId: uid, error: result.error };
        const document = result.data?.document;
        return {
            document: document && typeof document === "object" && !Array.isArray(document) ? document : {},
            userId: uid,
            revision: Number(result.data?.revision) || 0,
            error: null
        };
    }

    async function pushDocument(type, document, expectedUserId = userId) {
        if (!validDocumentType(type)) throw new Error("Tipo de documento GO PLAY inválido.");
        if (!SNAPSHOT_WRITABLE.has(type)) throw new Error("A carteira exige uma operação transacional do GO PLAY.");
        const uid = await ready();
        if (!uid || uid !== expectedUserId) throw new Error("Conta alterada; envio cancelado para evitar mistura de dados.");
        if (!document || typeof document !== "object" || Array.isArray(document)) throw new Error("Documento GO PLAY inválido.");
        const serialized = JSON.stringify(document);
        if (serialized.length > 4 * 1024 * 1024) throw new Error("Os dados desta conta excedem o limite de sincronização.");
        const result = await client.rpc("goplay_merge_user_document", {
            p_expected_user_id: uid,
            p_document_type: type,
            p_document: document
        });
        if (uid !== userId) throw new Error("A conta mudou durante o envio; confirme o estado na nuvem.");
        if (result.error) throw result.error;
        emitStatus("saved", { documentType: type });
        return result.data;
    }

    async function flushDocument(type) {
        timers.delete(type);
        const queued = pending.get(type);
        if (!queued) return false;
        pending.delete(type);
        try {
            await pushDocument(type, queued.document, queued.expectedUserId);
            return true;
        } catch (error) {
            if (queued.expectedUserId && queued.expectedUserId === userId) pending.set(type, queued);
            emitStatus(navigator.onLine === false ? "offline" : "error", {
                documentType: type,
                message: navigator.onLine === false ? "Sem conexão; os dados locais serão mantidos." : "Falha na sincronização."
            });
            console.warn("Falha ao sincronizar documento GO PLAY:", error);
            return false;
        }
    }

    function queueDocument(type, document, expectedUserId = userId, delayMs = 500) {
        if (!validDocumentType(type) || !SNAPSHOT_WRITABLE.has(type) || !document || typeof document !== "object" || Array.isArray(document)) return Promise.resolve(false);
        pending.set(type, { document, expectedUserId });
        clearTimeout(timers.get(type));
        emitStatus("pending", { documentType: type });
        timers.set(type, setTimeout(() => { flushDocument(type); }, Math.max(0, delayMs)));
        return Promise.resolve(true);
    }

    async function callWalletRpc(name, args, expectedUserId = userId) {
        const uid = await ready();
        if (!uid || uid !== expectedUserId) throw new Error("Conta alterada; operação de carteira cancelada.");
        const result = await client.rpc(name, { p_expected_user_id: uid, ...args });
        if (uid !== userId) throw new Error("A conta mudou durante a operação; confirme o saldo na nuvem.");
        if (result.error) throw result.error;
        emitStatus("saved", { documentType: "wallet" });
        return result.data;
    }

    function walletBootstrap(initialWallet, expectedUserId = userId) {
        return callWalletRpc("goplay_wallet_bootstrap", {
            p_initial_wallet: initialWallet && typeof initialWallet === "object" ? initialWallet : null
        }, expectedUserId);
    }

    function walletApply(operationId, action, payload = {}, initialWallet = null, expectedUserId = userId) {
        if (!new Set(["refresh", "consume", "claim_daily", "redeem"]).has(action)) {
            return Promise.reject(new Error("Operação de carteira GO PLAY inválida."));
        }
        return callWalletRpc("goplay_wallet_apply", {
            p_operation_id: operationId || null,
            p_action: action,
            p_payload: payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {},
            p_initial_wallet: initialWallet && typeof initialWallet === "object" ? initialWallet : null
        }, expectedUserId);
    }

    window.GOPlayCloudSync = Object.freeze({
        ready,
        loadDocument,
        pushDocument,
        queueDocument,
        walletBootstrap,
        walletApply,
        getUserId: () => userId,
        isReady: () => Boolean(userId)
    });

    window.addEventListener("goplay:supabase-auth-state", event => {
        const authEvent = event.detail?.event;
        if (authEvent === "SIGNED_OUT") {
            generation += 1;
            userId = null;
            readyPromise = Promise.resolve(null);
            pending.clear();
            timers.forEach(timer => clearTimeout(timer));
            timers.clear();
            emitStatus("signed_out");
        } else if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED", "USER_UPDATED"].includes(authEvent)) {
            refreshIdentity();
        }
    });
    window.addEventListener("online", () => {
        for (const type of pending.keys()) if (!timers.has(type)) timers.set(type, setTimeout(() => { flushDocument(type); }, 0));
    });

    readyPromise = validateIdentity();
})();
