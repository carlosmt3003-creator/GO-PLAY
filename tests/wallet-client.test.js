const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const USER_ID = "11111111-1111-4111-8111-111111111111";
const TODAY = new Date().toISOString().slice(0, 10);
const profileKey = `user:auth:${USER_ID}`;
const makeWallet = (bonus = 5) => ({
    day: TODAY, balance: 0, stage: 0, nextRefillAt: 0, bonus,
    dailyLoginProfiles: { [profileKey]: { totalLogins: 0, lastClaimDate: "", streak: 0, claimDates: [], rewardBalance: 0 } },
    used: [], wrong: 0, lockedUntil: 0, unlimitedUntil: 0, unlimitedForever: false
});
const clone = value => JSON.parse(JSON.stringify(value));

function createServer(initialWallet = makeWallet()) {
    const server = { wallet: clone(initialWallet), receipts: new Map(), calls: [], failAfterCommit: false };
    server.apply = async (operationId, action, payload = {}) => {
        server.calls.push({ operationId, action });
        if (action === "refresh") return { wallet: clone(server.wallet), result: { ok: true } };
        if (server.receipts.has(operationId)) {
            return { wallet: clone(server.wallet), result: clone(server.receipts.get(operationId)) };
        }
        let result;
        if (action === "consume") {
            const amount = Math.max(1, Number(payload.amount) || 1);
            const profile = server.wallet.dailyLoginProfiles[profileKey];
            const total = server.wallet.balance + server.wallet.bonus + profile.rewardBalance;
            if (total < amount) result = { ok: false, reason: "insufficient" };
            else {
                let left = amount;
                const daily = Math.min(server.wallet.balance, left);
                server.wallet.balance -= daily; left -= daily;
                const login = Math.min(profile.rewardBalance, left);
                profile.rewardBalance -= login; left -= login;
                server.wallet.bonus -= left;
                result = { ok: true, amount };
            }
        } else if (action === "claim_daily") {
            const profile = server.wallet.dailyLoginProfiles[profileKey];
            if (profile.lastClaimDate === TODAY) result = { ok: false, reason: "already_claimed" };
            else {
                profile.totalLogins += 1;
                profile.streak = profile.lastClaimDate === new Date(Date.now() - 86400000).toISOString().slice(0, 10) ? profile.streak + 1 : 1;
                profile.lastClaimDate = TODAY;
                profile.claimDates.push(TODAY);
                profile.rewardBalance += 10;
                result = { ok: true, amount: 10 };
            }
        } else if (action === "redeem") {
            if (server.wallet.used.includes(payload.codeHash)) result = { ok: false, reason: "already_used" };
            else {
                server.wallet.used.push(payload.codeHash);
                server.wallet.bonus += 5;
                result = { ok: true, amount: 5 };
            }
        } else throw new Error(`ação desconhecida ${action}`);
        server.receipts.set(operationId, clone(result));
        if (server.failAfterCommit) {
            server.failAfterCommit = false;
            throw new Error("resposta perdida depois do commit");
        }
        return { wallet: clone(server.wallet), result };
    };
    return server;
}

function createClient(server, options = {}) {
    const local = new Map(Object.entries(options.localStorage || { goplay_session: JSON.stringify({ username: "teste" }) }));
    const session = new Map();
    const listeners = new Map();
    const addListener = (target, type, cb) => {
        if (!listeners.has(`${target}:${type}`)) listeners.set(`${target}:${type}`, []);
        listeners.get(`${target}:${type}`).push(cb);
    };
    const document = {
        hidden: false,
        body: { classList: { add() {}, remove() {} } },
        getElementById() { return null; },
        addEventListener(type, cb) { addListener("document", type, cb); }
    };
    const window = {
        addEventListener(type, cb) { addListener("window", type, cb); },
        dispatchEvent(event) {
            for (const cb of listeners.get(`window:${event.type}`) || []) cb(event);
            return true;
        },
        confirm: () => false,
        GOPlayCloudSync: {
            ready: async () => USER_ID,
            getUserId: () => USER_ID,
            loadDocument: async () => ({
                userId: USER_ID,
                document: options.remoteWallet ? { wallet: { value: clone(options.remoteWallet) } } : {},
                error: null
            }),
            walletBootstrap: async seed => {
                if (!server.wallet && seed) server.wallet = clone(seed);
                return { wallet: clone(server.wallet), revision: 1 };
            },
            walletApply: async (operationId, action, payload, _seed, userId) => {
                if (userId !== USER_ID) throw new Error("wrong user");
                return server.apply(operationId, action, payload);
            }
        }
    };
    let uuid = 0;
    const context = {
        window, document, navigator: { onLine: options.online !== false },
        localStorage: {
            getItem: key => local.has(key) ? local.get(key) : null,
            setItem: (key, value) => local.set(key, String(value)),
            removeItem: key => local.delete(key)
        },
        sessionStorage: {
            getItem: key => session.has(key) ? session.get(key) : null,
            setItem: (key, value) => session.set(key, String(value)),
            removeItem: key => session.delete(key)
        },
        location: { search: "" }, URLSearchParams,
        crypto: { randomUUID: () => `aaaaaaaa-aaaa-4aaa-8aaa-${String(++uuid).padStart(12, "0")}` },
        CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
        setInterval: () => 1, clearInterval() {}, setTimeout: cb => { cb?.(); return 1; }, clearTimeout() {},
        requestAnimationFrame: cb => cb(), console, Math, Date, JSON, Object, Array, Number, String,
        Promise, Map, Set, Error, RegExp, Uint32Array, crypto: { getRandomValues: values => values },
        documentElement: { dataset: {} }
    };
    context.window.window = window;
    context.window.document = document;
    context.window.CustomEvent = context.CustomEvent;
    context.window.setInterval = context.setInterval;
    context.window.setTimeout = context.setTimeout;
    context.window.clearTimeout = context.clearTimeout;
    context.window.requestAnimationFrame = context.requestAnimationFrame;
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../limites.js"), "utf8"), context, { filename: "limites.js" });
    return { api: window.GOPlayLimits, local, session, listeners, context };
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
    // Aguarda a ativação inicial para vincular a carteira remota.
    const server = createServer();
    const client = createClient(server);
    await wait(0);

    // Perda de resposta após commit: retry usa o mesmo operation ID e não desconta duas vezes.
    server.failAfterCommit = true;
    assert.equal(await client.api.consumir(1), false, "resposta perdida não deve iniciar a análise sem confirmação");
    const afterFirstAttempt = server.wallet.bonus;
    assert.equal(afterFirstAttempt, 4);
    assert.equal(await client.api.consumir(1), true, "repetição da mesma ação deve recuperar o receipt idempotente");
    assert.equal(server.wallet.bonus, 4, "retry não pode descontar novamente");
    assert.equal(server.calls.filter(call => call.action === "consume").length, 2);
    assert.equal(new Set(server.calls.filter(call => call.action === "consume").map(call => call.operationId)).size, 1);

    // Falta de conexão deve preservar o saldo local/remoto e não emitir RPC.
    const offlineServer = createServer();
    const offlineClient = createClient(offlineServer, { online: false });
    await wait(0);
    const offlineCalls = offlineServer.calls.length;
    assert.equal(await offlineClient.api.consumir(1), false);
    assert.equal(offlineServer.wallet.bonus, 5);
    assert.equal(offlineServer.calls.length, offlineCalls);

    // Cache da mesma conta divergente é arquivado antes de usar a nuvem; não é mesclado.
    const localConflict = makeWallet(9);
    const remoteConflict = makeWallet(2);
    const conflictKey = `goplay_limits_v1__user__${USER_ID}`;
    const conflictClient = createClient(createServer(remoteConflict), {
        localStorage: {
            goplay_session: JSON.stringify({ username: "teste" }),
            [conflictKey]: JSON.stringify(localConflict)
        }
    });
    await wait(0);
    const preservedConflict = [...conflictClient.local.entries()].find(([key]) => key.startsWith(`${conflictKey}_precloud_conflict_`));
    assert.ok(preservedConflict, "o cache local divergente deve ser preservado antes de atualizar o cache ativo");
    assert.equal(JSON.parse(preservedConflict[1]).bonus, 9, "o saldo divergente preservado não deve ser alterado");
    assert.equal(conflictClient.api.restantes(), 2, "a carteira remota permanece autoritativa e o saldo local não é somado automaticamente");

    // Duas contas/aparelhos disputando um único login diário: somente um recebe o bônus.
    const dailyServer = createServer();
    const phoneA = createClient(dailyServer);
    const phoneB = createClient(dailyServer);
    await wait(0);
    const claims = await Promise.all([
        phoneA.api.resgatarLoginDiario("teste"),
        phoneB.api.resgatarLoginDiario("teste")
    ]);
    assert.equal(claims.filter(result => result.ok).length, 1);
    assert.equal(claims.filter(result => result.alreadyClaimed).length, 1);
    assert.equal(dailyServer.wallet.dailyLoginProfiles[profileKey].totalLogins, 1);
    assert.equal(dailyServer.wallet.dailyLoginProfiles[profileKey].rewardBalance, 10);

    // As operações com códigos em dois dispositivos mantêm um hash de código de uso único.
    const codeServer = createServer();
    const codeHash = "hash-code-unico";
    const codeResults = await Promise.all([
        codeServer.apply("operation-a", "redeem", { codeHash }),
        codeServer.apply("operation-b", "redeem", { codeHash })
    ]);
    assert.equal(codeResults.filter(result => result.result.ok).length, 1);
    assert.equal(codeResults.filter(result => result.result.reason === "already_used").length, 1);
    assert.equal(codeServer.wallet.bonus, 10);

    console.log("OK: retry idempotente após resposta perdida, recusa offline sem débito, login diário único e resgate de código único em concorrência simulada.");
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
