const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const listeners = new Map();
const documents = new Map();
let currentUser = { id: "11111111-1111-4111-8111-111111111111" };
let currentProfile = { user_id: currentUser.id };
let rpcCalls = [];

class CustomEventMock {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
}
const windowMock = {
    addEventListener(type, callback) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(callback);
    },
    dispatchEvent(event) {
        for (const callback of listeners.get(event.type) || []) callback(event);
        return true;
    }
};
const client = {
    from() {
        const filters = {};
        const query = {
            select() { return this; },
            eq(key, value) { filters[key] = value; return this; },
            maybeSingle() {
                const doc = documents.get(`${filters.user_id}:${filters.document_type}`);
                return Promise.resolve({ data: doc ? { document: doc, revision: 1, updated_at: "2027-01-02T00:00:00Z" } : null, error: null });
            }
        };
        return query;
    },
    async rpc(_name, args) {
        rpcCalls.push(args);
        if (!currentUser || args.p_expected_user_id !== currentUser.id) {
            return { data: null, error: new Error("auth mismatch") };
        }
        const key = `${args.p_expected_user_id}:${args.p_document_type}`;
        const next = { ...(documents.get(key) || {}), ...args.p_document };
        documents.set(key, next);
        return { data: next, error: null };
    }
};
windowMock.GOPlayAuth = {
    client,
    async getAuthenticatedProfile() {
        return { user: currentUser, profile: currentProfile, error: null };
    }
};

const context = {
    window: windowMock,
    CustomEvent: CustomEventMock,
    navigator: { onLine: true },
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Map,
    Set,
    JSON,
    Error,
    String,
    Number,
    Object,
    Array,
    RegExp
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../goplay-cloud-sync.js"), "utf8"), context);
const sync = windowMock.GOPlayCloudSync;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function authEvent(event) {
    windowMock.dispatchEvent(new CustomEventMock("goplay:supabase-auth-state", { detail: { event } }));
}

(async () => {
    const userA = currentUser.id;
    assert.equal(await sync.ready(), userA, "a conta A com perfil correspondente deve ser aceita");
    await sync.pushDocument("history", { records: { a1: { updatedAt: 1 } } }, userA);
    assert.ok(documents.has(`${userA}:history`), "o documento de A deve ser gravado sob seu UID");

    currentUser = { id: "22222222-2222-4222-8222-222222222222" };
    currentProfile = { user_id: currentUser.id };
    authEvent("SIGNED_IN");
    const userB = await sync.ready();
    assert.equal(userB, currentUser.id);
    const bRead = await sync.loadDocument("history");
    assert.equal(Object.keys(bRead.document).length, 0, "a conta B não deve ler o histórico de A");
    await sync.pushDocument("history", { records: { b1: { updatedAt: 2 } } }, userB);
    assert.ok(documents.has(`${userB}:history`));
    assert.equal(documents.get(`${userA}:history`).records.a1.updatedAt, 1);
    assert.equal(documents.get(`${userB}:history`).records.b1.updatedAt, 2);

    const callCount = rpcCalls.length;
    await assert.rejects(sync.pushDocument("history", { records: { leak: {} } }, userA), /Conta alterada/);
    assert.equal(rpcCalls.length, callCount, "envio com UID antigo deve ser bloqueado antes do RPC");

    currentProfile = { user_id: userA };
    authEvent("USER_UPDATED");
    assert.equal(await sync.ready(), null, "perfil com UID divergente deve invalidar a sincronização");
    currentProfile = { user_id: currentUser.id };
    authEvent("TOKEN_REFRESHED");
    assert.equal(await sync.ready(), userB);

    sync.queueDocument("qia", { data: "aparelho B" }, userB, 100);
    authEvent("SIGNED_OUT");
    assert.equal(await sync.ready(), null);
    await delay(150);
    assert.equal(rpcCalls.some(call => call.p_document_type === "qia"), false, "logout deve cancelar fila antes de enviar");

    console.log("OK: CloudSync isola documentos por UID, bloqueia identidade divergente, impede escrita com UID antigo e cancela fila no logout.");
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
