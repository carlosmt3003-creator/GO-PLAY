/**
 * GO PLAY — Gestão QIA: sincronização e recuperação em Google Sheets.
 * A planilha permanece privada; a Web App pública aceita somente o hash
 * SHA-256 de um código de recuperação aleatório de 256 bits.
 *
 * IMPORTANTE: publique como Web app, execute como você e acesso "Qualquer pessoa".
 * Faça setup() manualmente no editor antes da implantação para autorizar o acesso
 * à planilha sob a conta proprietária.
 */
const QIA_DB_TITLE_ = "GO PLAY — Gestão QIA (recuperação)";
const QIA_SHEET_NAME_ = "Backups";
const QIA_SCRIPT_PROP_ = "QIA_SPREADSHEET_ID";
const QIA_MAX_STATE_CHARS_ = 45000;
const QIA_SCHEMA_VERSION_ = 2;
const QIA_FIELDS_ = [
  "initialBalance", "goal", "days", "stopWin", "stopLoss",
  "projectionStopWinPct", "projectionStopLossPct", "startDate",
  "currentCycleId", "currentCycleStartedAt"
];

/** Executar uma vez no editor do Apps Script para criar/autorizar a planilha. */
function setup() {
  const sheet = getQiaSheet_();
  return {
    spreadsheetId: sheet.getParent().getId(),
    spreadsheetUrl: sheet.getParent().getUrl(),
    sheetName: sheet.getName()
  };
}

/** Health check público sem dados de usuário. */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || "health");
  const callback = String(params.callback || "");

  if (action === "health") {
    return qiaOutput_({ ok: true, service: "GO PLAY QIA sync", schemaVersion: QIA_SCHEMA_VERSION_ }, callback);
  }
  if (action !== "read") {
    return qiaOutput_({ ok: false, error: "unsupported_action" }, callback);
  }

  const keyHash = String(params.key || "").toLowerCase();
  if (!isValidKeyHash_(keyHash)) {
    return qiaOutput_({ ok: false, error: "invalid_recovery_code" }, callback);
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getQiaSheet_();
    const row = findKeyRow_(sheet, keyHash);
    if (!row) return qiaOutput_({ ok: false, error: "not_found" }, callback);

    const values = sheet.getRange(row, 1, 1, 5).getValues()[0];
    const stored = parseStoredState_(values[4]);
    return qiaOutput_({
      ok: true,
      state: stored,
      revision: Number(values[1]) || 1,
      syncToken: String(values[3] || ""),
      updatedAt: Number(values[2]) || 0
    }, callback);
  } catch (error) {
    return qiaOutput_({ ok: false, error: safeError_(error) }, callback);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Grava um snapshot enviado como text/plain (sem preflight CORS) e o mescla
 * com o registro atual, em vez de substituir dados mais recentes.
 */
function doPost(e) {
  let body;
  try {
    const contents = e && e.postData && e.postData.contents;
    if (!contents || contents.length > QIA_MAX_STATE_CHARS_ + 5000) {
      return qiaTextOutput_({ ok: false, error: "invalid_or_too_large_request" });
    }
    body = JSON.parse(contents);
  } catch (error) {
    return qiaTextOutput_({ ok: false, error: "invalid_json" });
  }

  if (!body || body.action !== "sync") {
    return qiaTextOutput_({ ok: false, error: "unsupported_action" });
  }
  const keyHash = String(body.key || "").toLowerCase();
  const syncToken = String(body.syncToken || "");
  if (!isValidKeyHash_(keyHash) || !/^[a-f0-9-]{16,80}$/i.test(syncToken)) {
    return qiaTextOutput_({ ok: false, error: "invalid_credentials_or_token" });
  }

  let incoming;
  try {
    incoming = normalizeQiaState_(body.state);
    validateQiaState_(incoming);
  } catch (error) {
    return qiaTextOutput_({ ok: false, error: safeError_(error) });
  }

  const incomingJson = JSON.stringify(incoming);
  if (incomingJson.length > QIA_MAX_STATE_CHARS_) {
    return qiaTextOutput_({ ok: false, error: "backup_too_large" });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getQiaSheet_();
    const row = findKeyRow_(sheet, keyHash);
    let previous = null;
    let revision = 0;
    if (row) {
      const values = sheet.getRange(row, 1, 1, 5).getValues()[0];
      previous = parseStoredState_(values[4]);
      revision = Number(values[1]) || 0;
    }

    const merged = mergeQiaStates_(previous, incoming);
    const now = Date.now();
    const newRevision = revision + 1;
    const record = [keyHash, newRevision, now, syncToken, JSON.stringify(merged)];
    if (row) {
      sheet.getRange(row, 1, 1, record.length).setValues([record]);
    } else {
      sheet.appendRow(record);
    }

    return qiaTextOutput_({ ok: true, revision: newRevision, syncToken: syncToken });
  } catch (error) {
    return qiaTextOutput_({ ok: false, error: safeError_(error) });
  } finally {
    lock.releaseLock();
  }
}

function getQiaSheet_() {
  const props = PropertiesService.getScriptProperties();
  let spreadsheetId = props.getProperty(QIA_SCRIPT_PROP_);
  let spreadsheet;
  if (spreadsheetId) {
    spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  } else {
    spreadsheet = SpreadsheetApp.create(QIA_DB_TITLE_);
    props.setProperty(QIA_SCRIPT_PROP_, spreadsheet.getId());
  }

  let sheet = spreadsheet.getSheetByName(QIA_SHEET_NAME_);
  if (!sheet) sheet = spreadsheet.insertSheet(QIA_SHEET_NAME_);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 5).setValues([[
      "recovery_key_sha256", "revision", "updated_at_ms", "sync_token", "state_json"
    ]]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findKeyRow_(sheet, keyHash) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const match = sheet.getRange(2, 1, lastRow - 1, 1)
    .createTextFinder(keyHash)
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : 0;
}

function parseStoredState_(value) {
  if (!value) return null;
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return normalizeQiaState_(parsed);
}

function normalizeQiaState_(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("invalid_state");
  }
  const state = JSON.parse(JSON.stringify(value));
  state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
  state.cycles = Array.isArray(state.cycles) ? state.cycles : [];
  state.deletedTransactions = Array.isArray(state.deletedTransactions) ? state.deletedTransactions : [];
  state._qiaSync = state._qiaSync && typeof state._qiaSync === "object" ? state._qiaSync : {};
  state._qiaSync.schemaVersion = QIA_SCHEMA_VERSION_;
  state._qiaSync.updatedAt = Number(state._qiaSync.updatedAt) || Number(state.updatedAt) || 0;
  state._qiaSync.localSavedAt = Number(state._qiaSync.localSavedAt) || 0;
  state._qiaSync.deviceId = String(state._qiaSync.deviceId || "unknown-device");
  state._qiaSync.fieldUpdatedAt = state._qiaSync.fieldUpdatedAt && typeof state._qiaSync.fieldUpdatedAt === "object"
    ? state._qiaSync.fieldUpdatedAt : {};
  state._qiaSync.fieldUpdatedBy = state._qiaSync.fieldUpdatedBy && typeof state._qiaSync.fieldUpdatedBy === "object"
    ? state._qiaSync.fieldUpdatedBy : {};
  return state;
}

function validateQiaState_(state) {
  const nonNegativeFields = ["initialBalance", "goal", "stopWin", "stopLoss", "projectionStopWinPct", "projectionStopLossPct"];
  nonNegativeFields.forEach(function (field) {
    if (state[field] !== undefined && (!Number.isFinite(Number(state[field])) || Number(state[field]) < 0)) {
      throw new Error("invalid_field_" + field);
    }
  });
  if (state.days !== undefined && (!Number.isInteger(Number(state.days)) || Number(state.days) < 1 || Number(state.days) > 3650)) {
    throw new Error("invalid_field_days");
  }
  if (state.transactions.length > 20000 || state.cycles.length > 2000) throw new Error("too_many_records");
  state.transactions.forEach(function (item) {
    if (!item || !String(item.id || "") || !["income", "expense"].includes(item.type) ||
        !Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0 ||
        typeof item.description !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(String(item.date || ""))) {
      throw new Error("invalid_transaction");
    }
  });
}

function mergeQiaStates_(leftValue, rightValue) {
  if (!leftValue) return normalizeQiaState_(rightValue);
  if (!rightValue) return normalizeQiaState_(leftValue);
  const left = normalizeQiaState_(leftValue);
  const right = normalizeQiaState_(rightValue);
  const leftMeta = left._qiaSync;
  const rightMeta = right._qiaSync;
  const merged = JSON.parse(JSON.stringify(
    Number(rightMeta.updatedAt) > Number(leftMeta.updatedAt) ? right : left
  ));
  const meta = merged._qiaSync;
  meta.fieldUpdatedAt = Object.assign({}, leftMeta.fieldUpdatedAt, rightMeta.fieldUpdatedAt);
  meta.fieldUpdatedBy = Object.assign({}, leftMeta.fieldUpdatedBy, rightMeta.fieldUpdatedBy);

  QIA_FIELDS_.forEach(function (field) {
    const leftAt = Number(leftMeta.fieldUpdatedAt[field]) || Number(leftMeta.updatedAt) || 0;
    const rightAt = Number(rightMeta.fieldUpdatedAt[field]) || Number(rightMeta.updatedAt) || 0;
    const leftBy = String(leftMeta.fieldUpdatedBy[field] || leftMeta.deviceId || "");
    const rightBy = String(rightMeta.fieldUpdatedBy[field] || rightMeta.deviceId || "");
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

  const transactionMap = {};
  [left.transactions, right.transactions].forEach(function (items) {
    items.forEach(function (item) {
      const id = String(item.id || "");
      if (!id) return;
      const old = transactionMap[id];
      const itemAt = Number(item.updatedAt) || Number(item.createdAt) || 0;
      const oldAt = old ? (Number(old.updatedAt) || Number(old.createdAt) || 0) : -1;
      const itemBy = String(item.updatedBy || "");
      const oldBy = old ? String(old.updatedBy || "") : "";
      if (!old || itemAt > oldAt || (itemAt === oldAt && itemBy > oldBy)) {
        transactionMap[id] = item;
      }
    });
  });

  const deletionMap = {};
  [left.deletedTransactions, right.deletedTransactions].forEach(function (items) {
    items.forEach(function (item) {
      if (!item || !item.id) return;
      const id = String(item.id);
      const old = deletionMap[id];
      const at = Number(item.deletedAt) || 0;
      const oldAt = old ? Number(old.deletedAt) || 0 : -1;
      if (!old || at > oldAt || (at === oldAt && String(item.deletedBy || "") > String(old.deletedBy || ""))) {
        deletionMap[id] = item;
      }
    });
  });
  merged.deletedTransactions = Object.keys(deletionMap).map(function (id) { return deletionMap[id]; });
  merged.transactions = Object.keys(transactionMap).map(function (id) {
    const item = transactionMap[id];
    const deletion = deletionMap[id];
    const itemAt = Number(item.updatedAt) || Number(item.createdAt) || 0;
    const deletedAt = deletion ? Number(deletion.deletedAt) || 0 : -1;
    return deletedAt >= itemAt ? null : item;
  }).filter(Boolean);

  const cycleMap = {};
  [left.cycles, right.cycles].forEach(function (items) {
    items.forEach(function (cycle, index) {
      if (!cycle || typeof cycle !== "object") return;
      const id = String(cycle.cycleId || ("legacy-cycle-" + (cycle.archivedAt || index)));
      const old = cycleMap[id];
      if (!old || (Number(cycle.archivedAt) || 0) > (Number(old.archivedAt) || 0)) cycleMap[id] = cycle;
    });
  });
  merged.cycles = Object.keys(cycleMap).map(function (id) { return cycleMap[id]; })
    .sort(function (a, b) { return (Number(b.archivedAt) || 0) - (Number(a.archivedAt) || 0); });
  merged._qiaSync.updatedAt = Math.max(Number(leftMeta.updatedAt) || 0, Number(rightMeta.updatedAt) || 0);
  merged._qiaSync.localSavedAt = Math.max(Number(leftMeta.localSavedAt) || 0, Number(rightMeta.localSavedAt) || 0);
  if ((Number(rightMeta.updatedAt) || 0) > (Number(leftMeta.updatedAt) || 0) ||
      ((Number(rightMeta.updatedAt) || 0) === (Number(leftMeta.updatedAt) || 0) && String(rightMeta.deviceId) > String(leftMeta.deviceId))) {
    merged._qiaSync.deviceId = rightMeta.deviceId;
  } else {
    merged._qiaSync.deviceId = leftMeta.deviceId;
  }
  return normalizeQiaState_(merged);
}

function isValidKeyHash_(value) {
  return /^[a-f0-9]{64}$/i.test(String(value || ""));
}

function qiaOutput_(data, callback) {
  const json = safeJson_(data);
  if (callback) {
    if (!/^[A-Za-z_$][A-Za-z0-9_$]{0,80}$/.test(callback)) {
      return ContentService.createTextOutput("invalid_callback").setMimeType(ContentService.MimeType.TEXT);
    }
    return ContentService.createTextOutput(callback + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function qiaTextOutput_(data) {
  return ContentService.createTextOutput(safeJson_(data)).setMimeType(ContentService.MimeType.TEXT);
}

function safeJson_(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function safeError_(error) {
  const message = String(error && error.message || error || "server_error");
  return message.slice(0, 120).replace(/[^a-zA-Z0-9_ -]/g, "");
}
