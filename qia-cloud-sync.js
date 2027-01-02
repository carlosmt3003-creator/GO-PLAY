/* GO PLAY — Persistência da Gestão QIA (IndexedDB + Google Apps Script) */
(() => {
    "use strict";

    const STATE_KEY = "goplay_qia_personal_finance_v1";
    const ACCOUNT_STATE_PREFIX = `${STATE_KEY}__user__`;
    const ACCOUNT_OWNER_KEY = `${STATE_KEY}_owner_v1`;
    const IDB_OWNER_KEY = `${STATE_KEY}_idb_owner_v1`;
    const LEGACY_BACKUP_KEY = `${STATE_KEY}_unowned_backup_v1`;
    const CODE_KEY = "goplay_qia_recovery_code_v2";
    const ENDPOINT_KEY = "goplay_qia_apps_script_endpoint_v1";
    const DEVICE_KEY = "goplay_qia_device_id_v1";
    const DB_NAME = "goplay-qia-local-v2";
    const DB_STORE = "kv";
    const SYNC_FIELDS = [
        "initialBalance", "goal", "days", "stopWin", "stopLoss",
        "projectionStopWinPct", "projectionStopLossPct", "startDate",
        "currentCycleId", "currentCycleStartedAt"
    ];

    let latestState = readLocalState();
    let syncTimer = null;
    let syncInFlight = null;
    let cloudSyncInFlight = null;
    let activeAccountId = null;
    let accountGeneration = 0;
    let legacyImportAvailable = false;
    let userInteracted = false;
    let statusElement = null;
    let codeElement = null;
    let endpointElement = null;
    let recoveryInput = null;
    let idbAvailable = typeof indexedDB !== "undefined";
    const localDeviceId = getDeviceId();

    function clone(value) {
        if (typeof structuredClone === "function") return structuredClone(value);
        return JSON.parse(JSON.stringify(value));
    }

    function safeGet(key) {
        try { return localStorage.getItem(key); } catch (_) { return null; }
    }

    function safeSet(key, value) {
        try { localStorage.setItem(key, value); return true; } catch (_) { return false; }
    }

    function safeRemove(key) {
        try { localStorage.removeItem(key); } catch (_) { /* storage may be unavailable */ }
    }

    function randomHex(bytes = 16) {
        const data = new Uint8Array(bytes);
        if (!window.crypto || !window.crypto.getRandomValues) {
            throw new Error("Este navegador não oferece geração segura de códigos.");
        }
        window.crypto.getRandomValues(data);
        return Array.from(data, value => value.toString(16).padStart(2, "0")).join("");
    }

    function getDeviceId() {
        const saved = safeGet(DEVICE_KEY);
        if (saved && /^[a-f0-9-]{16,80}$/i.test(saved)) return saved;
        const id = randomHex(16);
        safeSet(DEVICE_KEY, id);
        return id;
    }

    function normalizeRecoveryCode(value) {
        return String(value || "").replace(/[^a-f0-9]/gi, "").toUpperCase();
    }

    function formatRecoveryCode(hex) {
        return String(hex).match(/.{1,4}/g).join("-");
    }

    function generateRecoveryCode() {
        return formatRecoveryCode(randomHex(32).toUpperCase());
    }

    function loadOrCreateRecoveryCode() {
        const saved = safeGet(CODE_KEY);
        if (saved && normalizeRecoveryCode(saved).length === 64) return formatRecoveryCode(normalizeRecoveryCode(saved));
        try {
            const code = generateRecoveryCode();
            safeSet(CODE_KEY, code);
            return code;
        } catch (error) {
            console.error("Falha ao gerar código de recuperação:", error);
            return "";
        }
    }

    let recoveryCode = loadOrCreateRecoveryCode();

    function normalizeState(value) {
        const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
        const state = {
            initialBalance: 0,
            goal: 0,
            days: 30,
            stopWin: 0,
            stopLoss: 0,
            projectionStopWinPct: 15,
            projectionStopLossPct: 20,
            startDate: null,
            transactions: [],
            cycles: [],
            deletedTransactions: [],
            ...input
        };
        state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
        state.cycles = Array.isArray(state.cycles) ? state.cycles : [];
        state.deletedTransactions = Array.isArray(state.deletedTransactions) ? state.deletedTransactions : [];
        if (!state.currentCycleId) state.currentCycleId = `legacy-${state.startDate || "unstarted"}`;
        if (!state.currentCycleStartedAt) state.currentCycleStartedAt = state.startDate || null;
        const sync = input._qiaSync && typeof input._qiaSync === "object" ? input._qiaSync : {};
        state._qiaSync = {
            schemaVersion: 2,
            updatedAt: Number(sync.updatedAt) || 0,
            localSavedAt: Number(sync.localSavedAt) || 0,
            deviceId: String(sync.deviceId || localDeviceId),
            fieldUpdatedAt: sync.fieldUpdatedAt && typeof sync.fieldUpdatedAt === "object" ? { ...sync.fieldUpdatedAt } : {},
            fieldUpdatedBy: sync.fieldUpdatedBy && typeof sync.fieldUpdatedBy === "object" ? { ...sync.fieldUpdatedBy } : {}
        };
        state.cycles = state.cycles.map((cycle, index) => ({
            ...cycle,
            cycleId: String(cycle && cycle.cycleId || `legacy-cycle-${cycle && cycle.archivedAt || index}`)
        }));
        return state;
    }

    function readLocalState() {
        const value = safeGet(STATE_KEY);
        if (!value) return null;
        try { return normalizeState(JSON.parse(value)); } catch (_) { return null; }
    }

    function accountStateKey(userId) { return `${ACCOUNT_STATE_PREFIX}${userId}`; }
    function readAccountState(userId) {
        try {
            const value = safeGet(accountStateKey(userId));
            return value ? normalizeState(JSON.parse(value)) : null;
        } catch (_) { return null; }
    }
    function writeAccountState(userId, value) {
        return Boolean(userId && safeSet(accountStateKey(userId), JSON.stringify(normalizeState(value))));
    }
    function encodeCloudState(value) {
        const state = normalizeState(value);
        const settings = {};
        SYNC_FIELDS.forEach(field => {
            settings[field] = {
                value: state[field],
                updatedAt: Number(state._qiaSync.fieldUpdatedAt[field]) || Number(state._qiaSync.updatedAt) || 0,
                updatedBy: String(state._qiaSync.fieldUpdatedBy[field] || state._qiaSync.deviceId || "")
            };
        });
        const transactions = {};
        state.transactions.forEach(item => {
            if (!item || !item.id) return;
            transactions[String(item.id)] = { ...item, updatedAt: Number(item.updatedAt) || Number(item.createdAt) || 0, updatedBy: String(item.updatedBy || state._qiaSync.deviceId || "") };
        });
        const deletedTransactions = {};
        state.deletedTransactions.forEach(item => {
            if (!item || !item.id) return;
            const deletedAt = Number(item.deletedAt) || 0;
            deletedTransactions[String(item.id)] = { ...item, _deleted: true, updatedAt: deletedAt, updatedBy: String(item.deletedBy || item.updatedBy || state._qiaSync.deviceId || "") };
        });
        const cycles = {};
        state.cycles.forEach((item, index) => {
            if (!item || typeof item !== "object") return;
            const id = String(item.cycleId || `legacy-cycle-${item.archivedAt || index}`);
            cycles[id] = { ...item, cycleId: id, updatedAt: Number(item.updatedAt) || Number(item.archivedAt) || 0, updatedBy: String(item.updatedBy || state._qiaSync.deviceId || "") };
        });
        return { schemaVersion: 1, settings, transactions, deletedTransactions, cycles, sync: state._qiaSync };
    }
    function decodeCloudState(document) {
        const source = document && typeof document === "object" ? document : {};
        const settings = source.settings && typeof source.settings === "object" ? source.settings : {};
        const result = {};
        SYNC_FIELDS.forEach(field => {
            const record = settings[field];
            if (record && Object.prototype.hasOwnProperty.call(record, "value")) result[field] = record.value;
        });
        result.transactions = Object.values(source.transactions && typeof source.transactions === "object" ? source.transactions : {}).filter(item => item && typeof item === "object" && !item._deleted);
        result.deletedTransactions = Object.values(source.deletedTransactions && typeof source.deletedTransactions === "object" ? source.deletedTransactions : {}).filter(item => item && typeof item === "object").map(item => ({ id: String(item.id || ""), deletedAt: Number(item.deletedAt || item.updatedAt) || 0, deletedBy: String(item.deletedBy || item.updatedBy || "") })).filter(item => item.id);
        result.cycles = Object.values(source.cycles && typeof source.cycles === "object" ? source.cycles : {}).filter(item => item && typeof item === "object" && !item._deleted);
        const sync = source.sync && typeof source.sync === "object" ? source.sync : {};
        result._qiaSync = { ...sync, fieldUpdatedAt: { ...(sync.fieldUpdatedAt || {}) }, fieldUpdatedBy: { ...(sync.fieldUpdatedBy || {}) } };
        for (const field of SYNC_FIELDS) {
            const record = settings[field];
            if (!record) continue;
            result._qiaSync.fieldUpdatedAt[field] = Number(record.updatedAt) || 0;
            result._qiaSync.fieldUpdatedBy[field] = String(record.updatedBy || "");
        }
        return normalizeState(result);
    }
    function hasQiaData(value) {
        if (!value) return false;
        const state = normalizeState(value);
        return state.transactions.length > 0 || state.cycles.length > 0 || Number(state.initialBalance) !== 0 || Number(state.goal) !== 0 || Boolean(state.startDate);
    }

    function meaningfulState(stateValue) {
        const state = normalizeState(stateValue);
        return {
            initialBalance: state.initialBalance,
            goal: state.goal,
            days: state.days,
            stopWin: state.stopWin,
            stopLoss: state.stopLoss,
            projectionStopWinPct: state.projectionStopWinPct,
            projectionStopLossPct: state.projectionStopLossPct,
            startDate: state.startDate,
            currentCycleId: state.currentCycleId,
            currentCycleStartedAt: state.currentCycleStartedAt,
            transactions: [...state.transactions].sort((a, b) => String(a.id).localeCompare(String(b.id))),
            deletedTransactions: [...state.deletedTransactions].sort((a, b) => String(a.id).localeCompare(String(b.id))),
            cycles: [...state.cycles].sort((a, b) => String(a.cycleId).localeCompare(String(b.cycleId))),
            _qiaSync: state._qiaSync
        };
    }

    function stateSignature(value) {
        const sortKeys = item => {
            if (Array.isArray(item)) return item.map(sortKeys);
            if (!item || typeof item !== "object") return item;
            return Object.keys(item).sort().reduce((result, key) => {
                result[key] = sortKeys(item[key]);
                return result;
            }, {});
        };
        return JSON.stringify(sortKeys(meaningfulState(value)));
    }

    function transactionSignature(item) {
        const copy = { ...item };
        delete copy.updatedAt;
        delete copy.updatedBy;
        return JSON.stringify(copy);
    }

    function prepareForSave(value, previousValue) {
        const next = normalizeState(value);
        const previous = previousValue ? normalizeState(previousValue) : null;
        const now = Date.now();
        next._qiaSync.deviceId = localDeviceId;
        next._qiaSync.fieldUpdatedAt = { ...(previous ? previous._qiaSync.fieldUpdatedAt : {}), ...next._qiaSync.fieldUpdatedAt };
        next._qiaSync.fieldUpdatedBy = { ...(previous ? previous._qiaSync.fieldUpdatedBy : {}), ...next._qiaSync.fieldUpdatedBy };

        if (previous) {
            SYNC_FIELDS.forEach(field => {
                if (JSON.stringify(next[field]) !== JSON.stringify(previous[field])) {
                    next._qiaSync.fieldUpdatedAt[field] = now;
                    next._qiaSync.fieldUpdatedBy[field] = localDeviceId;
                }
            });
        } else {
            const defaults = {
                initialBalance: 0, goal: 0, days: 30, stopWin: 0, stopLoss: 0,
                projectionStopWinPct: 15, projectionStopLossPct: 20, startDate: null,
                currentCycleId: null, currentCycleStartedAt: null
            };
            SYNC_FIELDS.forEach(field => {
                const wasExplicitlySet = value && Object.prototype.hasOwnProperty.call(value, field);
                const isGeneratedCycleValue =
                    (field === "currentCycleId" || field === "currentCycleStartedAt") && !value[field];
                if (!isGeneratedCycleValue && wasExplicitlySet && JSON.stringify(next[field]) !== JSON.stringify(defaults[field])) {
                    next._qiaSync.fieldUpdatedAt[field] = now;
                    next._qiaSync.fieldUpdatedBy[field] = localDeviceId;
                } else if (next._qiaSync.fieldUpdatedAt[field] === undefined) {
                    next._qiaSync.fieldUpdatedAt[field] = Number(next._qiaSync.updatedAt) || 0;
                    next._qiaSync.fieldUpdatedBy[field] = next._qiaSync.deviceId;
                }
            });
        }

        const oldById = new Map((previous ? previous.transactions : []).map(item => [String(item.id), item]));
        const newIds = new Set(next.transactions.map(item => String(item.id)));
        next.transactions = next.transactions.map(item => {
            const id = String(item.id || `t-${randomHex(8)}`);
            const old = oldById.get(id);
            const normalized = { ...item, id };
            if (!old || transactionSignature(old) !== transactionSignature(normalized)) {
                normalized.updatedAt = now;
                normalized.updatedBy = localDeviceId;
            } else {
                normalized.updatedAt = Number(normalized.updatedAt) || Number(old.updatedAt) || Number(normalized.createdAt) || now;
                normalized.updatedBy = String(normalized.updatedBy || old.updatedBy || localDeviceId);
            }
            return normalized;
        });

        const tombstones = new Map();
        [...(previous ? previous.deletedTransactions : []), ...next.deletedTransactions].forEach(item => {
            if (!item || !item.id) return;
            const id = String(item.id);
            const old = tombstones.get(id);
            if (!old || Number(item.deletedAt) > Number(old.deletedAt)) tombstones.set(id, item);
        });
        (previous ? previous.transactions : []).forEach(item => {
            const id = String(item.id);
            if (!newIds.has(id)) tombstones.set(id, { id, deletedAt: now, deletedBy: localDeviceId });
        });
        next.deletedTransactions = Array.from(tombstones.values());
        next._qiaSync.schemaVersion = 2;
        next._qiaSync.updatedAt = now;
        next._qiaSync.localSavedAt = now;
        return next;
    }

    function mergeStates(leftValue, rightValue) {
        if (!leftValue) return normalizeState(rightValue);
        if (!rightValue) return normalizeState(leftValue);
        const left = normalizeState(leftValue);
        const right = normalizeState(rightValue);
        const lm = left._qiaSync;
        const rm = right._qiaSync;
        const merged = clone(Number(rm.updatedAt) > Number(lm.updatedAt) ? right : left);
        const meta = merged._qiaSync;
        meta.fieldUpdatedAt = { ...lm.fieldUpdatedAt, ...rm.fieldUpdatedAt };
        meta.fieldUpdatedBy = { ...lm.fieldUpdatedBy, ...rm.fieldUpdatedBy };

        SYNC_FIELDS.forEach(field => {
            const leftAt = Number(lm.fieldUpdatedAt[field]) || Number(lm.updatedAt) || 0;
            const rightAt = Number(rm.fieldUpdatedAt[field]) || Number(rm.updatedAt) || 0;
            const leftBy = String(lm.fieldUpdatedBy[field] || lm.deviceId || "");
            const rightBy = String(rm.fieldUpdatedBy[field] || rm.deviceId || "");
            if (rightAt > leftAt || (rightAt === leftAt && rightBy > leftBy)) {
                if (Object.prototype.hasOwnProperty.call(right, field)) merged[field] = right[field];
                meta.fieldUpdatedAt[field] = rightAt;
                meta.fieldUpdatedBy[field] = rightBy;
            } else {
                if (Object.prototype.hasOwnProperty.call(left, field)) merged[field] = left[field];
                meta.fieldUpdatedAt[field] = leftAt;
                meta.fieldUpdatedBy[field] = leftBy;
            }
        });

        const transactions = new Map();
        [left.transactions, right.transactions].forEach(items => items.forEach(item => {
            const id = String(item.id || "");
            if (!id) return;
            const old = transactions.get(id);
            const at = Number(item.updatedAt) || Number(item.createdAt) || 0;
            const oldAt = old ? Number(old.updatedAt) || Number(old.createdAt) || 0 : -1;
            const by = String(item.updatedBy || "");
            const oldBy = old ? String(old.updatedBy || "") : "";
            if (!old || at > oldAt || (at === oldAt && by > oldBy)) transactions.set(id, item);
        }));

        const deletions = new Map();
        [left.deletedTransactions, right.deletedTransactions].forEach(items => items.forEach(item => {
            if (!item || !item.id) return;
            const id = String(item.id);
            const old = deletions.get(id);
            const at = Number(item.deletedAt) || 0;
            const oldAt = old ? Number(old.deletedAt) || 0 : -1;
            if (!old || at > oldAt || (at === oldAt && String(item.deletedBy || "") > String(old.deletedBy || ""))) deletions.set(id, item);
        }));
        merged.deletedTransactions = [...deletions.values()];
        merged.transactions = [...transactions.entries()].map(([id, item]) => {
            const deletion = deletions.get(id);
            return deletion && (Number(deletion.deletedAt) || 0) >= (Number(item.updatedAt) || Number(item.createdAt) || 0) ? null : item;
        }).filter(Boolean);

        const cycles = new Map();
        [left.cycles, right.cycles].forEach(items => items.forEach((cycle, index) => {
            if (!cycle || typeof cycle !== "object") return;
            const id = String(cycle.cycleId || `legacy-cycle-${cycle.archivedAt || index}`);
            const old = cycles.get(id);
            if (!old || (Number(cycle.archivedAt) || 0) > (Number(old.archivedAt) || 0)) cycles.set(id, { ...cycle, cycleId: id });
        }));
        merged.cycles = [...cycles.values()].sort((a, b) => (Number(b.archivedAt) || 0) - (Number(a.archivedAt) || 0));
        meta.updatedAt = Math.max(Number(lm.updatedAt) || 0, Number(rm.updatedAt) || 0);
        meta.localSavedAt = Math.max(Number(lm.localSavedAt) || 0, Number(rm.localSavedAt) || 0);
        const rightIsNewer = Number(rm.updatedAt) > Number(lm.updatedAt) ||
            (Number(rm.updatedAt) === Number(lm.updatedAt) && String(rm.deviceId) > String(lm.deviceId));
        meta.deviceId = rightIsNewer ? rm.deviceId : lm.deviceId;
        return normalizeState(merged);
    }

    function openDb() {
        if (!idbAvailable) return Promise.reject(new Error("IndexedDB indisponível"));
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error("Falha ao abrir IndexedDB"));
            request.onblocked = () => reject(new Error("IndexedDB bloqueado"));
        });
    }

    async function idbPut(key, value) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, "readwrite");
            tx.objectStore(DB_STORE).put(value, key);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { const error = tx.error; db.close(); reject(error || new Error("Falha ao gravar IndexedDB")); };
            tx.onabort = () => { const error = tx.error; db.close(); reject(error || new Error("Gravação cancelada")); };
        });
    }

    async function idbGet(key) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, "readonly");
            const request = tx.objectStore(DB_STORE).get(key);
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error || new Error("Falha ao ler IndexedDB"));
            tx.oncomplete = () => db.close();
            tx.onerror = () => { const error = tx.error; db.close(); reject(error || new Error("Falha ao ler IndexedDB")); };
        });
    }

    async function idbDelete(key) {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(DB_STORE, "readwrite");
            tx.objectStore(DB_STORE).delete(key);
            tx.oncomplete = () => { db.close(); resolve(true); };
            tx.onerror = () => { const error = tx.error; db.close(); reject(error || new Error("Falha ao limpar IndexedDB")); };
        });
    }

    function setStatus(text) {
        if (statusElement) statusElement.textContent = text;
        const row = document.getElementById("qia-sync-status-row");
        if (row) row.dataset.status = text === "Salvo na nuvem" ? "cloud" : text === "Erro ao salvar" ? "error" : "local";
    }

    function persistSnapshot(value, options = {}) {
        const previous = latestState;
        const prepared = options.prepared ? normalizeState(value) : prepareForSave(value, previous);
        const serialized = JSON.stringify(prepared);
        const localStorageOk = safeSet(STATE_KEY, serialized);
        latestState = clone(prepared);
        if (activeAccountId) {
            safeSet(ACCOUNT_OWNER_KEY, activeAccountId);
            writeAccountState(activeAccountId, prepared);
        }
        renderCycles();
        dispatchRemoteState(prepared);
        setStatus(localStorageOk ? "Salvo só no aparelho" : "Erro ao salvar");

        const idbWork = idbPut("state", { state: prepared, savedAt: Date.now() })
            .then(() => {
                if (activeAccountId) safeSet(IDB_OWNER_KEY, activeAccountId);
                return idbPut("pending", { state: prepared, savedAt: Date.now() });
            })
            .then(() => {
                idbAvailable = true;
                if (!localStorageOk) setStatus("Salvo só no aparelho");
                return true;
            })
            .catch(error => {
                idbAvailable = false;
                console.warn("IndexedDB indisponível; mantendo localStorage:", error);
                if (!localStorageOk) setStatus("Erro ao salvar");
                return false;
            });

        if (options.sync !== false) scheduleSync();
        return { state: prepared, localStorageOk, idbWork };
    }

    function dispatchRemoteState(state) {
        try {
            window.dispatchEvent(new CustomEvent("qia:remote-state", { detail: clone(state) }));
        } catch (_) { /* Older browsers still retain the saved copy. */ }
    }

    function endpointValue() {
        return safeGet(ENDPOINT_KEY) || "";
    }

    function validEndpoint(value) {
        try {
            const url = new URL(String(value || "").trim());
            return url.protocol === "https:" && url.hostname === "script.google.com" &&
                /^\/macros\/s\/[^/]+\/exec$/.test(url.pathname);
        } catch (_) { return false; }
    }

    async function sha256Hex(value) {
        if (!window.crypto || !window.crypto.subtle || typeof TextEncoder === "undefined") {
            throw new Error("Hash seguro indisponível neste navegador.");
        }
        const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    }

    function makeUrl(endpoint, params) {
        const url = new URL(endpoint);
        Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
        return url.toString();
    }

    function jsonpRead(endpoint, keyHash) {
        return new Promise((resolve, reject) => {
            const callback = `qia_jsonp_${Date.now()}_${randomHex(5)}`;
            const script = document.createElement("script");
            let done = false;
            const finish = (error, value) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                script.remove();
                try { delete window[callback]; } catch (_) { window[callback] = undefined; }
                error ? reject(error) : resolve(value);
            };
            const timer = setTimeout(() => finish(new Error("Tempo esgotado ao consultar a nuvem.")), 20000);
            window[callback] = value => finish(null, value);
            script.onerror = () => finish(new Error("Não foi possível ler a resposta do Apps Script."));
            script.src = makeUrl(endpoint, {
                action: "read",
                key: keyHash,
                callback,
                _: `${Date.now()}-${randomHex(4)}`
            });
            document.head.appendChild(script);
        });
    }

    async function sendPost(endpoint, keyHash, state, syncToken) {
        const body = JSON.stringify({ action: "sync", key: keyHash, syncToken, state });
        if (body.length > 45000) throw new Error("Backup muito grande para a planilha Google.");
        // text/plain é uma requisição simples: evita preflight OPTIONS. A confirmação
        // real é feita por JSONP read-only porque Apps Script/ContentService pode
        // redirecionar e não expõe a resposta de POST em CORS no navegador.
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 20000) : null;
        let response;
        try {
            response = await fetch(endpoint, {
                method: "POST",
                mode: "no-cors",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body,
                cache: "no-store",
                ...(controller ? { signal: controller.signal } : {})
            });
        } finally {
            if (timeoutId !== null) clearTimeout(timeoutId);
        }
        if (!response || response.type !== "opaque") {
            // Browsers may expose a response in some deployments; it is intentionally
            // not trusted. The JSONP read below verifies the token and saved state.
        }
    }

    function syncNow() {
        if (syncInFlight) return syncInFlight;
        syncInFlight = Promise.allSettled([doSync(), doAccountCloudSync()]).then(results => {
            const accountSaved = results[1].status === "fulfilled" && results[1].value === true;
            const appsScriptSaved = results[0].status === "fulfilled" && results[0].value === true;
            if (accountSaved || appsScriptSaved) setStatus("Salvo na nuvem");
            const rejected = results.find(result => result.status === "rejected");
            if (rejected && !accountSaved && !appsScriptSaved) throw rejected.reason;
            return accountSaved || appsScriptSaved;
        }).finally(() => { syncInFlight = null; });
        return syncInFlight;
    }

    async function doSync() {
        // O Apps Script/recovery code legado não tem vínculo verificável com auth.uid().
        // Com sessão ativa, use Supabase; o endpoint legado continua disponível para
        // restauração manual iniciada pelo usuário, mas nunca receba snapshot de outra conta.
        if (activeAccountId) return false;
        const endpoint = endpointValue();
        const storedCode = normalizeRecoveryCode(safeGet(CODE_KEY) || recoveryCode);
        if (!endpoint || !storedCode) {
            setStatus("Salvo só no aparelho");
            return false;
        }
        if (!validEndpoint(endpoint)) {
            setStatus("Erro ao salvar");
            return false;
        }
        if (navigator.onLine === false) {
            setStatus("Salvo só no aparelho");
            return false;
        }

        setStatus("Salvo só no aparelho");
        const keyHash = await sha256Hex(storedCode);
        let candidate = normalizeState(readLocalState() || latestState || {});

        for (let attempt = 0; attempt < 4; attempt += 1) {
            const token = randomHex(16);
            await sendPost(endpoint, keyHash, candidate, token);
            await new Promise(resolve => setTimeout(resolve, 350));
            const remote = await jsonpRead(endpoint, keyHash);
            if (!remote || remote.ok !== true || !remote.state) {
                if (remote && remote.error === "not_found") continue;
                throw new Error(remote && remote.error || "A nuvem não confirmou o backup.");
            }

            const currentLocal = normalizeState(readLocalState() || latestState || {});
            const combined = mergeStates(mergeStates(candidate, remote.state), currentLocal);
            const remoteTokenMatches = remote.syncToken === token;
            const alreadyMerged = stateSignature(combined) === stateSignature(remote.state);
            if (remoteTokenMatches && alreadyMerged) {
                adoptCloudState(combined);
                await idbDelete("pending").catch(() => {});
                setStatus("Salvo na nuvem");
                return true;
            }
            candidate = combined;
        }
        throw new Error("A sincronização mudou em outro aparelho; tente novamente.");
    }

    function adoptCloudState(value) {
        const prepared = normalizeState(value);
        const localStorageOk = safeSet(STATE_KEY, JSON.stringify(prepared));
        latestState = clone(prepared);
        idbPut("state", { state: prepared, savedAt: Date.now() }).catch(() => {});
        renderCycles();
        dispatchRemoteState(prepared);
        if (!localStorageOk) setStatus("Erro ao salvar");
    }

    function scheduleSync() {
        clearTimeout(syncTimer);
        syncTimer = setTimeout(() => {
            if ((endpointValue() || activeAccountId) && navigator.onLine !== false) {
                syncNow().catch(error => {
                    console.warn("Falha na sincronização QIA:", error);
                    setStatus("Erro ao salvar");
                });
            }
        }, 900);
    }

    async function doAccountCloudSync() {
        const uid = activeAccountId;
        if (!uid || window.GOPlayCloudSync?.getUserId() !== uid) return false;
        if (navigator.onLine === false) { setStatus("Salvo só no aparelho"); return false; }
        if (cloudSyncInFlight) return cloudSyncInFlight;
        cloudSyncInFlight = (async () => {
            const local = normalizeState(readAccountState(uid) || readLocalState() || latestState || {});
            const loaded = await window.GOPlayCloudSync.loadDocument("qia");
            if (loaded.error || loaded.userId !== uid) throw loaded.error || new Error("A conta mudou durante a leitura da Gestão QIA.");
            let merged = mergeStates(local, decodeCloudState(loaded.document));
            if (uid !== activeAccountId || uid !== window.GOPlayCloudSync.getUserId()) throw new Error("A conta mudou; sincronização QIA cancelada.");
            const savedDocument = await window.GOPlayCloudSync.pushDocument("qia", encodeCloudState(merged), uid);
            if (uid !== activeAccountId || uid !== window.GOPlayCloudSync.getUserId()) throw new Error("A conta mudou durante o envio da Gestão QIA.");
            merged = mergeStates(merged, decodeCloudState(savedDocument));
            writeAccountState(uid, merged);
            adoptCloudState(merged);
            setStatus("Salvo na nuvem");
            return true;
        })().finally(() => { cloudSyncInFlight = null; });
        return cloudSyncInFlight;
    }

    async function storeEndpoint() {
        const endpoint = String(endpointElement && endpointElement.value || "").trim();
        if (!validEndpoint(endpoint)) {
            setStatus("Erro ao salvar");
            if (endpointElement) endpointElement.setCustomValidity("Cole a URL publicada do Apps Script terminada em /exec.");
            endpointElement?.reportValidity();
            return;
        }
        endpointElement.setCustomValidity("");
        safeSet(ENDPOINT_KEY, endpoint);
        await idbPut("endpoint", endpoint).catch(() => {});
        setStatus("Salvo só no aparelho");
        syncNow().then(ok => {
            if (ok) setStatus("Salvo na nuvem");
        }).catch(error => {
            console.warn("Erro ao conectar ao Apps Script:", error);
            setStatus("Erro ao salvar");
        });
    }

    async function copyRecoveryCode() {
        if (!recoveryCode) {
            alert("O navegador não conseguiu gerar um código aleatório seguro. Abra esta página em HTTPS e tente novamente.");
            return;
        }
        try {
            await navigator.clipboard.writeText(recoveryCode);
            const button = document.getElementById("qia-copy-recovery");
            if (button) {
                const old = button.textContent;
                button.textContent = "Copiado";
                setTimeout(() => { button.textContent = old; }, 1800);
            }
        } catch (_) {
            if (codeElement) {
                codeElement.focus();
                codeElement.select();
                document.execCommand("copy");
            }
        }
    }

    async function restoreWithCode() {
        const code = normalizeRecoveryCode(recoveryInput && recoveryInput.value);
        const endpoint = String((endpointElement && endpointElement.value) || endpointValue()).trim();
        if (code.length !== 64) {
            alert("Digite o código completo de recuperação (64 caracteres hexadecimais). Os hífens podem ser omitidos.");
            return;
        }
        if (!validEndpoint(endpoint)) {
            alert("Primeiro cole e salve a URL da Web App do Apps Script.");
            return;
        }
        const current = normalizeState(readLocalState() || latestState || {});
        const hasLocalData = current.transactions.length || current.cycles.length || Number(current.initialBalance) || Number(current.goal);
        if (hasLocalData && !window.confirm("Os dados recuperados serão mesclados com os deste aparelho. Registros mais recentes serão preservados. Continuar?")) return;

        setStatus("Salvo só no aparelho");
        try {
            const keyHash = await sha256Hex(code);
            const remote = await jsonpRead(endpoint, keyHash);
            if (!remote || remote.ok !== true || !remote.state) {
                throw new Error(remote && remote.error === "not_found" ? "Código não encontrado na nuvem." : "Não foi possível recuperar o backup.");
            }
            recoveryCode = formatRecoveryCode(code);
            safeSet(CODE_KEY, recoveryCode);
            safeSet(ENDPOINT_KEY, endpoint);
            await idbPut("endpoint", endpoint).catch(() => {});
            if (codeElement) codeElement.value = recoveryCode;
            const merged = mergeStates(current, remote.state);
            const persisted = persistSnapshot(merged, { prepared: true, sync: false });
            await persisted.idbWork;
            dispatchRemoteState(persisted.state);
            renderCycles();
            if (recoveryInput) recoveryInput.value = "";
            const ok = await syncNow();
            if (!ok) setStatus("Salvo só no aparelho");
        } catch (error) {
            console.error("Erro na restauração QIA:", error);
            setStatus("Erro ao salvar");
            alert(error.message || "Não foi possível restaurar os dados.");
        }
    }

    function todayISO() {
        const date = new Date();
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
        return date.toISOString().slice(0, 10);
    }

    function signed(item) {
        return item.type === "income" ? Number(item.amount) : -Number(item.amount);
    }

    function resetBank() {
        const current = normalizeState(readLocalState() || latestState || {});
        const balance = current.transactions.reduce((sum, item) => sum + signed(item), Number(current.initialBalance) || 0);
        const income = current.transactions.filter(item => item.type === "income").reduce((sum, item) => sum + Number(item.amount), 0);
        const expenses = current.transactions.filter(item => item.type === "expense").reduce((sum, item) => sum + Number(item.amount), 0);
        if (!window.confirm("Zerar a banca? O ciclo atual será arquivado no histórico antes de iniciar um ciclo novo.")) return;

        const archivedAt = Date.now();
        const cycle = {
            cycleId: String(current.currentCycleId || `cycle-${archivedAt}`),
            startedAt: current.currentCycleStartedAt || current.startDate || todayISO(),
            archivedAt,
            initialBalance: Number(current.initialBalance) || 0,
            goal: Number(current.goal) || 0,
            days: Number(current.days) || 30,
            stopWin: Number(current.stopWin) || 0,
            stopLoss: Number(current.stopLoss) || 0,
            projectionStopWinPct: Number(current.projectionStopWinPct) || 0,
            projectionStopLossPct: Number(current.projectionStopLossPct) || 0,
            transactions: clone(current.transactions),
            income,
            expenses,
            endingBalance: balance
        };
        const next = {
            ...current,
            initialBalance: 0,
            goal: 0,
            days: 30,
            stopWin: 0,
            stopLoss: 0,
            projectionStopWinPct: 15,
            projectionStopLossPct: 20,
            startDate: todayISO(),
            currentCycleId: `cycle-${archivedAt}-${randomHex(4)}`,
            currentCycleStartedAt: todayISO(),
            transactions: [],
            cycles: [cycle, ...current.cycles.filter(item => item.cycleId !== cycle.cycleId)]
        };
        const saved = persistSnapshot(next);
        dispatchRemoteState(saved.state);
        window.dispatchEvent(new CustomEvent("qia:reset-bank"));
        renderCycles();
        const dateInput = document.getElementById("qia-date");
        if (dateInput) dateInput.value = todayISO();
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
        })[character]);
    }

    function money(value) {
        return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    }

    function renderCycles() {
        const list = document.getElementById("qia-cycle-history-list");
        if (!list) return;
        const state = normalizeState(readLocalState() || latestState || {});
        const cycles = [...state.cycles].sort((a, b) => (Number(b.archivedAt) || 0) - (Number(a.archivedAt) || 0));
        if (!cycles.length) {
            list.innerHTML = '<p class="qia-cycle-empty">Nenhum ciclo arquivado ainda.</p>';
            return;
        }
        list.innerHTML = cycles.map(cycle => {
            const start = cycle.startedAt ? new Date(`${cycle.startedAt}T12:00:00`).toLocaleDateString("pt-BR") : "—";
            const archived = cycle.archivedAt ? new Date(Number(cycle.archivedAt)).toLocaleDateString("pt-BR") : "—";
            const entries = Array.isArray(cycle.transactions) ? cycle.transactions.length : 0;
            return `<article class="qia-cycle-item"><div><strong>Ciclo ${escapeHTML(start)}–${escapeHTML(archived)}</strong><small>${entries} movimentações · Meta ${money(cycle.goal)}</small></div><b>${money(cycle.endingBalance)}</b></article>`;
        }).join("");
    }

    function updateLegacyImportUI() {
        const button = document.getElementById("qia-import-legacy-account");
        if (button) button.hidden = !legacyImportAvailable || !activeAccountId;
    }

    async function activateAccount(userId) {
        const generation = ++accountGeneration;
        if (activeAccountId && activeAccountId !== userId) writeAccountState(activeAccountId, latestState || readLocalState() || {});
        activeAccountId = userId || null;
        legacyImportAvailable = false;
        if (!activeAccountId) { updateLegacyImportUI(); return; }
        const uid = activeAccountId;
        const priorOwner = safeGet(ACCOUNT_OWNER_KEY);
        if (!priorOwner && hasQiaData(readLocalState())) {
            const original = safeGet(STATE_KEY);
            if (original && !safeGet(LEGACY_BACKUP_KEY)) safeSet(LEGACY_BACKUP_KEY, original);
            legacyImportAvailable = Boolean(safeGet(LEGACY_BACKUP_KEY));
        }

        const local = readAccountState(uid);
        let remote = null;
        try {
            const response = await window.GOPlayCloudSync?.loadDocument("qia");
            if (generation !== accountGeneration || uid !== activeAccountId) return;
            if (response?.error) throw response.error;
            if (response?.userId !== uid) throw new Error("A conta autenticada mudou durante a carga da Gestão QIA.");
            remote = decodeCloudState(response.document);
        } catch (error) {
            console.warn("Não foi possível carregar a Gestão QIA da conta:", error);
            setStatus("Salvo só no aparelho");
        }
        if (generation !== accountGeneration || uid !== activeAccountId) return;
        const merged = local && remote ? mergeStates(local, remote) : local || remote || normalizeState({});
        safeSet(ACCOUNT_OWNER_KEY, uid);
        const persisted = persistSnapshot(merged, { prepared: true, sync: false });
        if (remote && local) scheduleSync();
        else if (remote && !local) { writeAccountState(uid, merged); setStatus("Salvo na nuvem"); }
        else if (local && !remote) scheduleSync();
        if (!local && !remote && !legacyImportAvailable) setStatus("Salvo só no aparelho");
        if (!persisted.localStorageOk) setStatus("Erro ao salvar");
        updateLegacyImportUI();
    }

    async function importLegacyToAccount() {
        const uid = activeAccountId;
        const raw = safeGet(LEGACY_BACKUP_KEY);
        if (!uid || !raw || !window.confirm("Vincular o arquivo QIA antigo deste navegador à conta Supabase atualmente conectada? Isso importa os dados legados para esta conta. O backup local original e o código de recuperação serão preservados.")) return;
        if (uid !== window.GOPlayCloudSync?.getUserId()) { setStatus("Erro ao salvar"); return; }
        try {
            const legacy = normalizeState(JSON.parse(raw));
            const response = await window.GOPlayCloudSync.loadDocument("qia");
            if (response.error || response.userId !== uid || uid !== activeAccountId) throw response.error || new Error("A conta mudou durante a importação.");
            const merged = mergeStates(decodeCloudState(response.document), legacy);
            persistSnapshot(merged, { prepared: true, sync: false });
            legacyImportAvailable = false;
            updateLegacyImportUI();
            await doAccountCloudSync();
        } catch (error) {
            console.warn("Não foi possível importar o arquivo QIA antigo:", error);
            setStatus("Erro ao salvar");
        }
    }

    function injectUI() {
        const panel = document.querySelector(".qia-panel");
        if (!panel || document.getElementById("qia-cloud-section")) return Boolean(panel);
        const backupSection = document.getElementById("qia-export-json")?.closest(".qia-section");
        if (!backupSection) return false;

        const cloud = document.createElement("section");
        cloud.className = "qia-section qia-cloud-section";
        cloud.id = "qia-cloud-section";
        cloud.innerHTML = `
            <h3>Proteção e sincronização</h3>
            <p class="qia-cloud-intro">Salvamento automático no aparelho e na conta autenticada. O código de recuperação e a planilha Google continuam disponíveis para restauração manual; não enviamos dados da conta autenticada a um backup sem vínculo verificável.</p>
            <p class="qia-sync-status-row" id="qia-sync-status-row" data-status="local"><span>Status</span><strong id="qia-sync-status" aria-live="polite">Salvo só no aparelho</strong></p>
            <p class="qia-cloud-field"><button class="qia-btn secondary" id="qia-import-legacy-account" type="button" hidden>Vincular dados QIA antigos a esta conta</button></p>
            <div class="qia-cloud-field"><label for="qia-recovery-code">Código de recuperação (guarde fora deste aparelho)</label><div class="qia-cloud-control-row"><input id="qia-recovery-code" type="text" readonly autocomplete="off" spellcheck="false"><button class="qia-btn secondary" id="qia-copy-recovery" type="button">Copiar código</button></div></div>
            <details class="qia-cloud-details"><summary>Conectar Google Apps Script</summary><p>Use a URL publicada da sua Web App, terminada em <code>/exec</code>. Com conta autenticada, o Apps Script pode ser usado para restauração manual. O código de recuperação nunca é enviado em texto aberto; o app envia seu hash.</p><div class="qia-cloud-control-row"><input id="qia-cloud-endpoint" type="url" inputmode="url" placeholder="https://script.google.com/macros/s/.../exec" autocomplete="url"><button class="qia-btn" id="qia-save-endpoint" type="button">Salvar URL de recuperação</button></div></details>
            <div class="qia-cloud-field"><label for="qia-restore-code">Restaurar em outro aparelho</label><div class="qia-cloud-control-row"><input id="qia-restore-code" type="text" placeholder="Cole o código de recuperação" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="qia-btn" id="qia-restore-button" type="button">Restaurar</button></div></div>
            <div class="qia-actions"><button class="qia-btn secondary" id="qia-sync-now" type="button">Sincronizar agora</button><span class="qia-cloud-footnote" id="qia-persist-note"></span></div>
        `;
        const history = document.createElement("section");
        history.className = "qia-section qia-cycle-history-section";
        history.innerHTML = `<div class="qia-section-head"><h3>Histórico de ciclos</h3><button class="qia-btn qia-danger" id="qia-reset-bank" type="button">Zerar banca</button></div><div id="qia-cycle-history-list"></div>`;
        panel.insertBefore(cloud, backupSection);
        panel.insertBefore(history, backupSection);

        statusElement = document.getElementById("qia-sync-status");
        codeElement = document.getElementById("qia-recovery-code");
        endpointElement = document.getElementById("qia-cloud-endpoint");
        recoveryInput = document.getElementById("qia-restore-code");
        if (codeElement) codeElement.value = recoveryCode;
        if (endpointElement) endpointElement.value = endpointValue();
        document.getElementById("qia-copy-recovery")?.addEventListener("click", copyRecoveryCode);
        document.getElementById("qia-import-legacy-account")?.addEventListener("click", importLegacyToAccount);
        document.getElementById("qia-save-endpoint")?.addEventListener("click", storeEndpoint);
        document.getElementById("qia-restore-button")?.addEventListener("click", restoreWithCode);
        document.getElementById("qia-sync-now")?.addEventListener("click", () => syncNow().catch(error => {
            console.warn("Erro ao sincronizar:", error);
            setStatus("Erro ao salvar");
        }));
        document.getElementById("qia-reset-bank")?.addEventListener("click", resetBank);

        setStatus(endpointValue() ? "Salvo só no aparelho" : "Salvo só no aparelho");
        renderCycles();
        updateLegacyImportUI();
        installConfigAutoSave();
        requestPersistentStorage();
        return true;
    }

    function installConfigAutoSave() {
        const ids = [
            "qia-initial", "qia-goal", "qia-days", "qia-stopwin", "qia-stoploss",
            "qia-projection-stopwin", "qia-projection-stoploss"
        ];
        let timer = null;
        const saveImmediately = () => {
            clearTimeout(timer);
            const button = document.getElementById("qia-save-config");
            if (!button) return;
            window.__QIAAutoSaving = true;
            try { button.click(); } finally {
                setTimeout(() => { window.__QIAAutoSaving = false; }, 0);
            }
        };
        const schedule = () => {
            userInteracted = true;
            clearTimeout(timer);
            timer = setTimeout(saveImmediately, 350);
        };
        ids.forEach(id => document.getElementById(id)?.addEventListener("input", schedule));
        ids.forEach(id => document.getElementById(id)?.addEventListener("change", schedule));
        window.addEventListener("beforeunload", saveImmediately);
    }

    async function requestPersistentStorage() {
        const note = document.getElementById("qia-persist-note");
        if (!navigator.storage || typeof navigator.storage.persist !== "function") {
            if (note) note.textContent = "Este navegador não oferece proteção de armazenamento persistente.";
            return;
        }
        try {
            const granted = await navigator.storage.persist();
            if (note) note.textContent = granted
                ? "Armazenamento persistente concedido pelo navegador."
                : "O navegador pode limpar dados locais; mantenha o código de recuperação e backup.";
        } catch (_) {
            if (note) note.textContent = "Não foi possível obter armazenamento persistente; a nuvem/backup continua disponível.";
        }
    }

    async function hydrateFromIndexedDB() {
        try {
            const stored = await idbGet("state");
            const local = readLocalState();
            if (stored && stored.state) {
                const idbOwner = safeGet(IDB_OWNER_KEY);
                if (activeAccountId && idbOwner === activeAccountId) {
                    const accountLocal = readAccountState(activeAccountId) || local;
                    const merged = accountLocal ? mergeStates(accountLocal, stored.state) : normalizeState(stored.state);
                    if (!accountLocal || stateSignature(merged) !== stateSignature(accountLocal)) {
                        const persisted = persistSnapshot(merged, { prepared: true, sync: false });
                        latestState = clone(persisted.state);
                    }
                } else if (!idbOwner && hasQiaData(stored.state)) {
                    if (!safeGet(LEGACY_BACKUP_KEY)) safeSet(LEGACY_BACKUP_KEY, JSON.stringify(stored.state));
                    legacyImportAvailable = Boolean(activeAccountId);
                    updateLegacyImportUI();
                } else if (!activeAccountId && !idbOwner) {
                    const merged = local ? mergeStates(local, stored.state) : normalizeState(stored.state);
                    if (!local || stateSignature(merged) !== stateSignature(local)) {
                        const persisted = persistSnapshot(merged, { prepared: true, sync: false });
                        latestState = clone(persisted.state);
                    }
                }
            }
            await idbPut("recovery-code", recoveryCode).catch(() => {});
            const savedEndpoint = await idbGet("endpoint").catch(() => null);
            if (!endpointValue() && savedEndpoint && endpointElement) {
                safeSet(ENDPOINT_KEY, savedEndpoint);
                endpointElement.value = savedEndpoint;
            }
            if (endpointValue() && navigator.onLine !== false) scheduleSync();
        } catch (error) {
            idbAvailable = false;
            console.warn("IndexedDB não disponível:", error);
        }
    }

    function mount() {
        if (!injectUI()) {
            const observer = new MutationObserver(() => {
                if (injectUI()) observer.disconnect();
            });
            observer.observe(document.body, { childList: true, subtree: true });
            setTimeout(() => observer.disconnect(), 15000);
        }
        hydrateFromIndexedDB();
    }

    function getSnapshot(stateValue) {
        return normalizeState(readLocalState() || stateValue || {});
    }

    function onLocalSave(stateReference, localStorageSaved) {
        const result = persistSnapshot(stateReference);
        if (!localStorageSaved && !result.localStorageOk) setStatus("Erro ao salvar");
        return result.idbWork;
    }

    window.QIACloudSync = {
        onLocalSave,
        getSnapshot,
        syncNow,
        mergeStates,
        saveSnapshot: value => persistSnapshot(value),
        getStatus: () => statusElement && statusElement.textContent
    };

    window.addEventListener("online", () => {
        if (endpointValue()) syncNow().catch(error => {
            console.warn("Falha na sincronização após reconexão:", error);
            setStatus("Erro ao salvar");
        });
        else if (activeAccountId) syncNow().catch(error => {
            console.warn("Falha ao sincronizar a Gestão QIA após reconexão:", error);
            setStatus("Erro ao salvar");
        });
    });
    window.addEventListener("goplay:supabase-auth-state", event => {
        const kind = event.detail?.event;
        if (kind === "SIGNED_OUT") {
            const prior = activeAccountId;
            if (prior) writeAccountState(prior, latestState || readLocalState() || {});
            accountGeneration += 1;
            activeAccountId = null;
            legacyImportAvailable = false;
            updateLegacyImportUI();
            dispatchRemoteState(normalizeState({}));
            return;
        }
        if (["SIGNED_IN", "INITIAL_SESSION", "TOKEN_REFRESHED", "USER_UPDATED"].includes(kind)) {
            window.GOPlayCloudSync?.ready().then(activateAccount).catch(() => activateAccount(null));
        }
    });
    window.addEventListener("storage", event => {
        if (event.key !== STATE_KEY || !event.newValue) return;
        try {
            const other = normalizeState(JSON.parse(event.newValue));
            const merged = mergeStates(readLocalState(), other);
            const saved = persistSnapshot(merged, { prepared: true });
            latestState = clone(saved.state);
        } catch (error) {
            console.warn("Não foi possível mesclar a alteração de outra aba:", error);
        }
    });

    window.GOPlayCloudSync?.ready().then(activateAccount).catch(() => activateAccount(null));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
    else mount();
})();
