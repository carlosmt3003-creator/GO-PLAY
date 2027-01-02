/* GO PLAY — preferências persistentes vinculadas ao perfil Supabase. */
(() => {
    "use strict";

    const STORAGE_BASE = "goplay_profile_preferences_v1";
    const DEFAULTS = Object.freeze({
        goplay_master_audio_muted: false,
        goplay_agentes_avisos_topo: true,
        goplay_iframe_platform: "888"
    });
    const VALIDATORS = {
        goplay_master_audio_muted: value => typeof value === "boolean",
        goplay_agentes_avisos_topo: value => typeof value === "boolean",
        goplay_iframe_platform: value => value === "888" || value === "betaro"
    };
    let activeUserId = null;
    let values = { ...DEFAULTS };
    let metadata = {};
    let loadGeneration = 0;

    function localKey(userId) { return `${STORAGE_BASE}__user__${userId}`; }
    function safeParse(value) { try { return JSON.parse(value || "null"); } catch (_) { return null; } }
    function readLocal(userId) {
        try { return safeParse(localStorage.getItem(localKey(userId))) || {}; }
        catch (_) { return {}; }
    }
    function persistLocal() {
        if (!activeUserId) return;
        try { localStorage.setItem(localKey(activeUserId), JSON.stringify({ values, metadata })); }
        catch (_) { /* O RPC continua disponível mesmo se o cache do navegador estiver cheio. */ }
    }
    function notify() {
        window.dispatchEvent(new CustomEvent("goplay:preferences-ready", {
            detail: { userId: activeUserId, values: { ...values } }
        }));
    }
    function validRecord(key, record) {
        return Object.prototype.hasOwnProperty.call(VALIDATORS, key) &&
            record && VALIDATORS[key](record.value) &&
            Number.isFinite(Number(record.updatedAt));
    }
    function toCloudDocument() {
        const preferences = {};
        for (const [key, value] of Object.entries(values)) {
            preferences[key] = {
                value,
                updatedAt: Number(metadata[key]?.updatedAt) || 0,
                updatedBy: String(metadata[key]?.updatedBy || activeUserId || "")
            };
        }
        return { schemaVersion: 1, preferences };
    }
    function cloudValues(document) {
        const result = {};
        const cloud = document?.preferences;
        if (!cloud || typeof cloud !== "object" || Array.isArray(cloud)) return result;
        for (const [key, record] of Object.entries(cloud)) if (validRecord(key, record)) result[key] = record;
        return result;
    }
    function localRecords(snapshot) {
        const result = {};
        const localValues = snapshot?.values;
        if (!localValues || typeof localValues !== "object" || Array.isArray(localValues)) return result;
        for (const key of Object.keys(DEFAULTS)) {
            const record = { value: localValues[key], ...(snapshot?.metadata?.[key] || {}) };
            if (VALIDATORS[key](record.value)) result[key] = record;
        }
        return result;
    }
    async function activate(userId) {
        const generation = ++loadGeneration;
        activeUserId = userId || null;
        values = { ...DEFAULTS };
        metadata = {};
        if (!activeUserId) { notify(); return; }

        const local = localRecords(readLocal(activeUserId));
        const remote = await window.GOPlayCloudSync?.loadDocument("preferences");
        if (generation !== loadGeneration || activeUserId !== userId) return;
        const remoteRecords = remote?.error ? {} : cloudValues(remote?.document);
        for (const key of Object.keys(DEFAULTS)) {
            const localRecord = local[key];
            const remoteRecord = remoteRecords[key];
            const chosen = !localRecord ? remoteRecord : !remoteRecord ? localRecord :
                Number(remoteRecord.updatedAt) > Number(localRecord.updatedAt) ? remoteRecord : localRecord;
            if (chosen) {
                values[key] = chosen.value;
                metadata[key] = { updatedAt: Number(chosen.updatedAt) || 0, updatedBy: String(chosen.updatedBy || userId) };
            }
        }
        persistLocal();
        notify();
        if (!remote?.error && remote?.userId === userId) {
            try { await window.GOPlayCloudSync?.queueDocument("preferences", toCloudDocument(), userId, 0); }
            catch (_) { /* Mantém as preferências locais e exibe status cloud global. */ }
        }
    }

    function get(key, fallback) {
        if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) return fallback;
        return values[key];
    }
    function set(key, value) {
        if (!activeUserId || !Object.prototype.hasOwnProperty.call(DEFAULTS, key) || !VALIDATORS[key](value)) return false;
        values[key] = value;
        metadata[key] = { updatedAt: Date.now(), updatedBy: activeUserId };
        persistLocal();
        notify();
        const uid = activeUserId;
        window.GOPlayCloudSync?.queueDocument("preferences", toCloudDocument(), uid, 350).catch(() => {});
        return true;
    }

    window.GOPlayProfilePreferences = Object.freeze({ get, set, ready: () => activeUserId, defaults: DEFAULTS });
    window.addEventListener("goplay:supabase-auth-state", event => {
        const kind = event.detail?.event;
        if (kind === "SIGNED_OUT") activate(null);
        else if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED", "USER_UPDATED"].includes(kind)) {
            window.GOPlayCloudSync?.ready().then(activate).catch(() => activate(null));
        }
    });
    window.addEventListener("storage", event => {
        if (!activeUserId || event.key !== localKey(activeUserId) || !event.newValue) return;
        const snapshot = safeParse(event.newValue);
        const records = localRecords(snapshot);
        for (const key of Object.keys(DEFAULTS)) {
            const record = records[key];
            if (record && Number(record.updatedAt) > Number(metadata[key]?.updatedAt || 0)) {
                values[key] = record.value;
                metadata[key] = { updatedAt: Number(record.updatedAt) || 0, updatedBy: String(record.updatedBy || activeUserId) };
            }
        }
        notify();
    });

    window.GOPlayCloudSync?.ready().then(activate).catch(() => activate(null));
})();
