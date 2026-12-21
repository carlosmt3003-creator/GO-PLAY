const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

class FakeCell {
    constructor(sheet, row) { this.sheet = sheet; this.row = row; }
    getRow() { return this.row; }
}

class FakeTextFinder {
    constructor(sheet, value) { this.sheet = sheet; this.value = value; }
    matchEntireCell() { return this; }
    findNext() {
        for (let row = 2; row <= this.sheet.getLastRow(); row += 1) {
            if (String(this.sheet.rows[row - 1][0] || "") === String(this.value)) return new FakeCell(this.sheet, row);
        }
        return null;
    }
}

class FakeRange {
    constructor(sheet, row, col, numRows = 1, numCols = 1) {
        Object.assign(this, { sheet, row, col, numRows, numCols });
    }
    getValues() {
        return Array.from({ length: this.numRows }, (_, r) =>
            Array.from({ length: this.numCols }, (_, c) =>
                (this.sheet.rows[this.row + r - 1] || [])[this.col + c - 1] ?? ""
            )
        );
    }
    setValues(values) {
        values.forEach((rowValues, r) => rowValues.forEach((value, c) => {
            const row = this.row + r - 1;
            const col = this.col + c - 1;
            while (this.sheet.rows.length <= row) this.sheet.rows.push([]);
            this.sheet.rows[row][col] = value;
        }));
        return this;
    }
    createTextFinder(value) { return new FakeTextFinder(this.sheet, value); }
}

class FakeSheet {
    constructor(name, parent) { this.name = name; this.parent = parent; this.rows = []; }
    getName() { return this.name; }
    getParent() { return this.parent; }
    getLastRow() { return this.rows.length; }
    getRange(row, col, numRows, numCols) { return new FakeRange(this, row, col, numRows, numCols); }
    appendRow(values) { this.rows.push(values.slice()); }
    setFrozenRows() { return this; }
}

class FakeSpreadsheet {
    constructor(id) {
        this.id = id;
        this.url = `https://docs.google.test/spreadsheets/d/${id}`;
        this.sheets = [new FakeSheet("Sheet1", this)];
    }
    getId() { return this.id; }
    getUrl() { return this.url; }
    getSheetByName(name) { return this.sheets.find(sheet => sheet.name === name) || null; }
    insertSheet(name) {
        const sheet = new FakeSheet(name, this);
        this.sheets.push(sheet);
        return sheet;
    }
}

const scriptProperties = new Map();
const spreadsheets = new Map();
const contentService = {
    MimeType: { TEXT: "text/plain", JSON: "application/json", JAVASCRIPT: "application/javascript" },
    createTextOutput(value) {
        return {
            value: String(value),
            mimeType: "",
            setMimeType(type) { this.mimeType = type; return this; },
            getContent() { return this.value; }
        };
    }
};

const context = {
    console,
    JSON,
    Math,
    Date,
    Object,
    Array,
    Number,
    String,
    RegExp,
    Error,
    PropertiesService: {
        getScriptProperties() {
            return {
                getProperty: key => scriptProperties.get(key) || null,
                setProperty: (key, value) => { scriptProperties.set(key, String(value)); }
            };
        }
    },
    SpreadsheetApp: {
        create() {
            const id = `sheet-${spreadsheets.size + 1}`;
            const spreadsheet = new FakeSpreadsheet(id);
            spreadsheets.set(id, spreadsheet);
            return spreadsheet;
        },
        openById(id) {
            const spreadsheet = spreadsheets.get(id);
            if (!spreadsheet) throw new Error("spreadsheet_missing");
            return spreadsheet;
        }
    },
    LockService: {
        getScriptLock() { return { waitLock() {}, releaseLock() {} }; }
    },
    ContentService: contentService,
    Utilities: { getUuid: () => crypto.randomUUID() }
};
vm.createContext(context);
const source = fs.readFileSync(path.join(__dirname, "../apps-script/Code.gs"), "utf8");
vm.runInContext(source, context, { filename: "Code.gs" });

const code = "A1B2C3D4".repeat(8);
const keyHash = crypto.createHash("sha256").update(code).digest("hex");
const start = new Date("2026-12-01T12:00:00Z");

function makeState(dayCount, options = {}) {
    const updatedAt = options.updatedAt || 1000000 + dayCount * 1000;
    const transactions = Array.from({ length: dayCount }, (_, index) => {
        const date = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
        return {
            id: `day-${index + 1}`,
            type: "income",
            description: `Teste dia ${index + 1}`,
            amount: 10 + index,
            date,
            createdAt: updatedAt - dayCount + index,
            updatedAt: updatedAt - dayCount + index,
            updatedBy: "device-a"
        };
    });
    return {
        initialBalance: 500,
        goal: options.goal || 700,
        days: 7,
        stopWin: 50,
        stopLoss: 30,
        projectionStopWinPct: 15,
        projectionStopLossPct: 20,
        startDate: "2026-12-01",
        currentCycleId: "cycle-test-1",
        currentCycleStartedAt: "2026-12-01",
        transactions,
        cycles: [],
        deletedTransactions: [],
        _qiaSync: {
            schemaVersion: 2,
            updatedAt,
            localSavedAt: updatedAt,
            deviceId: options.deviceId || "device-a",
            fieldUpdatedAt: {
                initialBalance: updatedAt,
                goal: options.goalAt || updatedAt,
                days: updatedAt,
                stopWin: updatedAt,
                stopLoss: updatedAt,
                projectionStopWinPct: updatedAt,
                projectionStopLossPct: updatedAt,
                startDate: updatedAt,
                currentCycleId: updatedAt,
                currentCycleStartedAt: updatedAt
            },
            fieldUpdatedBy: Object.fromEntries([
                "initialBalance", "goal", "days", "stopWin", "stopLoss",
                "projectionStopWinPct", "projectionStopLossPct", "startDate",
                "currentCycleId", "currentCycleStartedAt"
            ].map(field => [field, options.deviceId || "device-a"]))
        }
    };
}

function post(state, token) {
    const output = context.doPost({
        postData: { contents: JSON.stringify({ action: "sync", key: keyHash, syncToken: token, state }) }
    });
    const result = JSON.parse(output.getContent());
    assert.equal(result.ok, true, `POST falhou: ${JSON.stringify(result)}`);
    return result;
}

function readCloud() {
    let result = null;
    context.qia_test_callback = value => { result = value; };
    const output = context.doGet({ parameter: { action: "read", key: keyHash, callback: "qia_test_callback" } });
    assert.match(output.getContent(), /^qia_test_callback\(/);
    vm.runInContext(output.getContent(), context);
    delete context.qia_test_callback;
    assert.ok(result && result.ok, "O código deveria recuperar o registro remoto");
    return result;
}

// Teste de sete dias e recuperação depois de limpar o armazenamento local.
const sevenDayState = makeState(7);
post(sevenDayState, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
let browserLocalStorage = { qia: JSON.stringify(sevenDayState) };
assert.equal(JSON.parse(browserLocalStorage.qia).transactions.length, 7);
browserLocalStorage = {}; // simula limpar localStorage e IndexedDB do aparelho
assert.equal(Object.keys(browserLocalStorage).length, 0);
const recovered = readCloud();
assert.equal(recovered.state.transactions.length, 7);
assert.equal(recovered.state.days, 7);
assert.equal(recovered.state.initialBalance, 500);
assert.equal(recovered.state.goal, 700);
assert.equal(recovered.state.transactions[6].description, "Teste dia 7");

// Uma sincronização mais nova de outro aparelho não é apagada por snapshot offline antigo.
const newerState = makeState(8, { updatedAt: 3000000, goal: 900, goalAt: 3000000, deviceId: "device-z" });
newerState.transactions[7] = {
    id: "day-8",
    type: "income",
    description: "Movimentação mais nova",
    amount: 99,
    date: "2026-12-08",
    createdAt: 3000000,
    updatedAt: 3000000,
    updatedBy: "device-z"
};
post(newerState, "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
post(sevenDayState, "cccccccccccccccccccccccccccccccc");
const afterStaleSync = readCloud();
assert.equal(afterStaleSync.state.transactions.length, 8, "A movimentação nova não pode sumir");
assert.equal(afterStaleSync.state.goal, 900, "A meta com timestamp mais novo deve permanecer");
assert.ok(afterStaleSync.state.transactions.some(item => item.id === "day-8"));

// Reenvio repetido não duplica movimentações, pois a união usa IDs estáveis.
post(newerState, "dddddddddddddddddddddddddddddddd");
const afterDuplicate = readCloud();
assert.equal(afterDuplicate.state.transactions.length, 8);

console.log("OK: snapshot de 7 dias recuperado após limpeza local; sincronização antiga não sobrescreveu os dados mais novos.");
