/**
 * Backyard Ultra Valais – Inscriptions (Google Apps Script)
 *
 * Objectif
 * - Recevoir une inscription depuis le site (POST JSON ou form-urlencoded)
 * - Écrire la ligne dans le bon onglet (Infinity / Explorer)
 * - Attribuer automatiquement un dossard:
 *   - Infinity: 1..50
 *   - Explorer: 101..150
 * - Calculer l'âge au 18 octobre 2026
 *
 * Colonnes (ordre EXACT demandé):
 * 1) Dossard
 * 2) Prénom
 * 3) Nom
 * 4) Genre
 * 5) Nationalité
 * 6) Date de naissance
 * 7) Age (au 18/10/2026)
 * 8) Email
 * 9) Num de telephone
 * 10) Temps de l'inscription
 * 11) Pays de résidence
 * 12) Canton
 * 13) Commune
 * 14) Club
 * 15) Taille de t-shirt
 * 16) Type de Happy bowl
 * 17) Paiement (case à cocher) -> à confirmer manuellement
 * 18) Email de confirmation (case cochée après envoi; date enregistrée en note)
 * 19) Contact d'urgence (Nom et prénom)
 * 20) Numéro d'urgence
 * 21) Don (CHF)
 * 22) Commande email (V: sélectionner ENVOYER; effacée après l'envoi)
 * 23) Record Pers. (W)
 * 24) Objective Boucle (X)
 *
 * Déploiement
 * - Apps Script > Deploy > New deployment > Web app
 * - Execute as: Me
 * - Who has access: Anyone
 * - Run installEmailCommandTrigger() once from the editor
 * - Run disablePaymentConfirmationEditTrigger() once if the old edit trigger was installed
 */

// ====== CONFIGURE ME ======
const REG_SHEET_ID = "1--_ObJY5VYF1OzI6mq1-qEtM1fc5q4IO7hDzo0bINXw";
const REG_SHEETS = {
  INFINITY: "Infinity",
  EXPLORER: "Explorer",
};
const REG_WAITLIST_SHEETS = {
  INFINITY: "Infinity attente",
  EXPLORER: "Explorer attente",
};
const REG_BIB_RANGES = {
  INFINITY: { start: 1, end: 50 },
  EXPLORER: { start: 101, end: 150 },
};
const REG_AGE_REF_DATE = new Date(2026, 9, 18); // 18 Oct 2026 (month is 0-based)
const REG_STATUS_CACHE_PREFIX = "registration_status_";
const REG_STATUS_CACHE_TTL_SECONDS = 600;
const REG_EMAIL_COLUMN = 8;
const REG_HAPPY_BOWL_COLUMN = 16;
const REG_PAYMENT_COLUMN = 17;
const REG_PAYMENT_CONFIRMATION_COLUMN = 18;
const REG_EMAIL_COMMAND_COLUMN = 22;
const REG_RECORD_PERS_COLUMN = 23;
const REG_OBJECTIVE_BOUCLE_COLUMN = 24;
// ===========================

function doPost(e) {
  const fields = parseIncomingFields_(e);
  if (safe_(fields.action) === "waitlist-check") {
    return handleWaitlistCheck_(fields);
  }

  const lock = LockService.getScriptLock();
  let lockAcquired = false;
  let requestId = "";

  try {
    requestId = safe_(fields.request_id);
    lock.waitLock(30000);
    lockAcquired = true;

    const formatKey = normalizeFormatKey_(
      fields.format || fields.course || fields.page || "",
    );
    if (!formatKey) {
      return registrationResponse_(requestId, {
        ok: false,
        error: "Missing/invalid format (expected Infinity or Explorer)",
      });
    }

    const recordPersRaw = safe_(fields.record_pers).trim();
    const objectiveBoucleRaw = safe_(fields.objective_boucle).trim();
    const recordPers = Number(recordPersRaw);
    const objectiveBoucle = Number(objectiveBoucleRaw);
    if (
      !Number.isInteger(recordPers) ||
      recordPers < 1 ||
      recordPers > 52
    ) {
      return registrationResponse_(requestId, {
        ok: false,
        error: "Invalid Record Pers. (expected an integer from 1 to 52)",
      });
    }
    if (
      !Number.isInteger(objectiveBoucle) ||
      objectiveBoucle < 1 ||
      objectiveBoucle > 52
    ) {
      return registrationResponse_(requestId, {
        ok: false,
        error: "Invalid Objective Boucle (expected an integer from 1 to 52)",
      });
    }

    const sheetName = REG_SHEETS[formatKey];
    const waitlistSheetName = REG_WAITLIST_SHEETS[formatKey] || sheetName;
    const range = REG_BIB_RANGES[formatKey];

    let isWaitlist = false;
    let bib = "";
    const mainSheet = getOrCreateSheet_(REG_SHEET_ID, sheetName);

    const bibCapacity = range.end - range.start + 1;
    if (registrationCount_(mainSheet) >= bibCapacity) {
      isWaitlist = true;
    } else {
      bib = allocateNextBib_(mainSheet, range.start, range.end);
      if (!bib) isWaitlist = true;
    }

    const targetSheetName = isWaitlist ? waitlistSheetName : sheetName;
    const targetSheet = isWaitlist
      ? getOrCreateSheet_(REG_SHEET_ID, targetSheetName)
      : mainSheet;

    const prenom = safe_(fields.prenom);
    const nom = safe_(fields.nom);
    const genre = safe_(fields.genre);

    // Le site utilise encore name="pays_origine" même si le label affiche "Nationalité"
    const nationalite = safe_(fields.nationalite || fields.pays_origine);

    const birthdate = safe_(fields.birthdate);
    const age = calcAgeAt_(birthdate, REG_AGE_REF_DATE);

    const email = safe_(fields.email);
    const phone = safe_(fields.phone);

    const submittedAt = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      "yyyy-MM-dd HH:mm:ss",
    );

    const paysResidence = safe_(fields.pays);
    const canton = safe_(fields.canton);
    const commune = safe_(fields.commune);
    const club = safe_(fields.club);

    const tshirt = safe_(fields.tshirt);
    const happyBowlType = safe_(fields.poke_bowl || fields.happy_bowl);

    // Payment confirmation is sent when ENVOYER is selected in column V.
    const paymentChecked = false;
    const paymentConfirmEmail = "";

    const emergencyName = safe_(fields.emergency_name);
    const emergencyPhone = safe_(fields.emergency_phone);
    const donationRaw = safe_(fields.donation_amount).trim();
    const donationAmount = donationRaw === "" ? "" : Number(donationRaw);
    if (
      donationRaw !== "" &&
      (!Number.isFinite(donationAmount) || donationAmount < 0)
    ) {
      return registrationResponse_(requestId, {
        ok: false,
        error: "Invalid donation amount",
      });
    }

    const rowValues = [
      bib,
      prenom,
      nom,
      genre,
      nationalite,
      birthdate,
      age,
      email,
      forceText_(phone),
      forceText_(submittedAt),
      paysResidence,
      canton,
      commune,
      club,
      tshirt,
      happyBowlType,
      paymentChecked,
      paymentConfirmEmail,
      emergencyName,
      forceText_(emergencyPhone),
      donationAmount,
      "",
      recordPers,
      objectiveBoucle,
    ];
    const targetRow = lastRegistrationRow_(targetSheet) + 1;
    ensureRegistrationColumnHeader_(
      targetSheet,
      REG_RECORD_PERS_COLUMN,
      "Record Pers.",
    );
    ensureRegistrationColumnHeader_(
      targetSheet,
      REG_OBJECTIVE_BOUCLE_COLUMN,
      "Objective Boucle",
    );
    if (targetRow > targetSheet.getMaxRows()) {
      targetSheet.insertRowsAfter(
        targetSheet.getMaxRows(),
        targetRow - targetSheet.getMaxRows(),
      );
    }
    targetSheet.getRange(targetRow, 1, 1, rowValues.length).setValues([
      rowValues,
    ]);

    if (!isWaitlist) {
      const checkboxValidation = SpreadsheetApp.newDataValidation()
        .requireCheckbox()
        .build();
      const commandValidation = SpreadsheetApp.newDataValidation()
        .requireValueInList(["ENVOYER"], true)
        .setAllowInvalid(false)
        .build();
      targetSheet
        .getRange(targetRow, REG_PAYMENT_COLUMN, 1, 2)
        .setDataValidation(checkboxValidation);
      targetSheet
        .getRange(targetRow, REG_EMAIL_COMMAND_COLUMN)
        .setDataValidation(commandValidation);
    }

    const message = isWaitlist
      ? formatKey === "INFINITY"
        ? "Tous les dossards INFINITY ont été attribués. Aucun paiement ne vous est demandé pour le moment."
        : "Tous les dossards EXPLORER ont été attribués. Votre inscription est sur liste d'attente. Aucun paiement ne vous est demandé pour le moment."
      : "Votre inscription a bien été prise en compte sous le numéro d'inscption" + bib + ".";

    return registrationResponse_(requestId, {
      ok: true,
      bib: bib,
      sheet: targetSheetName,
      waitlist: isWaitlist,
      message: message,
    });
  } catch (err) {
    return registrationResponse_(requestId, {
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  } finally {
    if (lockAcquired) lock.releaseLock();
  }
}

function handleWaitlistCheck_(fields) {
  const requestId = safe_(fields.request_id);
  const email = safe_(fields.email).trim().toLowerCase();
  const birthdate = normalizeRegistrationDate_(fields.birthdate);

  if (
    !/^[a-f0-9]{32}$/i.test(requestId) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !birthdate
  ) {
    return json_({ ok: false, error: "Invalid waitlist check request" });
  }

  try {
    return registrationResponse_(requestId, findWaitlistEntry_(email, birthdate));
  } catch (err) {
    console.error("Could not check waitlist", err);
    return registrationResponse_(requestId, {
      ok: false,
      error: "Could not check waitlist",
    });
  }
}

function findWaitlistEntry_(email, birthdate) {
  let confirmedEntry = null;
  const waitlistSheetNames = [
    { formatKey: "INFINITY", waitlist: REG_WAITLIST_SHEETS.INFINITY },
    { formatKey: "EXPLORER", waitlist: REG_WAITLIST_SHEETS.EXPLORER },
  ];
  const spreadsheet = SpreadsheetApp.openById(REG_SHEET_ID);

  for (const format of waitlistSheetNames) {
    const mainSheet = spreadsheet.getSheetByName(REG_SHEETS[format.formatKey]);
    const sources = [
      {
        sheet: spreadsheet.getSheetByName(format.waitlist),
        isWaitlist: true,
        sourceOrder: 0,
      },
      { sheet: mainSheet, isWaitlist: false, sourceOrder: 1 },
    ];
    const entries = [];
    const uniqueEntries = new Map();

    sources.forEach((source) => {
      if (!source.sheet || source.sheet.getLastRow() <= 1) return;
      const rows = source.sheet
        .getRange(2, 1, source.sheet.getLastRow() - 1, 10)
        .getValues();

      rows.forEach((row, index) => {
        if (!source.isWaitlist && safe_(row[0]).trim()) return;
        if (!row.some((value) => safe_(value).trim())) return;

        const rowEmail = safe_(row[7]).trim().toLowerCase();
        const rowBirthdate = normalizeRegistrationDate_(row[5]);
        const key =
          rowEmail && rowBirthdate ? rowEmail + "|" + rowBirthdate : "";
        const submitted = registrationTimestamp_(row[9]);
        const existing = key ? uniqueEntries.get(key) : null;
        if (existing && existing.sourceOrder !== source.sourceOrder) {
          if (existing.submitted === null && submitted !== null) {
            existing.submitted = submitted;
          }
          return;
        }

        const entry = {
          email: rowEmail,
          birthdate: rowBirthdate,
          submitted: submitted,
          rowIndex: index,
          sourceOrder: source.sourceOrder,
        };
        if (key && !existing) uniqueEntries.set(key, entry);
        entries.push(entry);
      });
    });

    entries.sort(
      (a, b) =>
        a.sourceOrder - b.sourceOrder || a.rowIndex - b.rowIndex,
    );

    const position = entries.findIndex(
      (entry) => entry.email === email && entry.birthdate === birthdate,
    );
    if (position >= 0) {
      return {
        ok: true,
        found: true,
        isWaitlist: true,
        formatKey: format.formatKey,
        position: position + 1,
        total: entries.length,
        registrationDatetime:
          entries[position].submitted === null
            ? null
            : new Date(entries[position].submitted).toISOString(),
      };
    }

    if (mainSheet && mainSheet.getLastRow() > 1) {
      const rows = mainSheet
        .getRange(2, 1, mainSheet.getLastRow() - 1, 10)
        .getValues();
      if (
        rows.some(
          (row) =>
            safe_(row[0]).trim() &&
            safe_(row[7]).trim().toLowerCase() === email &&
            normalizeRegistrationDate_(row[5]) === birthdate,
        )
      ) {
        confirmedEntry = { formatKey: format.formatKey };
      }
    }
  }

  return confirmedEntry
    ? { ok: true, found: true, isWaitlist: false }
    : { ok: true, found: false };
}

function normalizeRegistrationDate_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Utilities.formatDate(
      value,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd",
    );
  }

  const raw = safe_(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const swissDate = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (swissDate) {
    return (
      swissDate[3] +
      "-" +
      String(swissDate[2]).padStart(2, "0") +
      "-" +
      String(swissDate[1]).padStart(2, "0")
    );
  }
  return "";
}

function registrationTimestamp_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.getTime();
  }

  const raw = safe_(value).trim();
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/,
  );
  if (!match) return null;
  try {
    return Utilities.parseDate(
      raw,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd HH:mm:ss",
    ).getTime();
  } catch (err) {
    return null;
  }
}

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  const callback = String(params.callback || "");
  const requestId = String(params.request_id || "");

  if (
    params.action !== "registration-status" ||
    !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(callback) ||
    !/^[a-f0-9]{32}$/i.test(requestId)
  ) {
    return json_({ ok: false, error: "Invalid registration status request" });
  }

  const cached = CacheService.getScriptCache().get(
    REG_STATUS_CACHE_PREFIX + requestId,
  );
  const status = cached ? JSON.parse(cached) : { ok: true, pending: true };
  return ContentService.createTextOutput(
    callback + "(" + JSON.stringify(status) + ");",
  ).setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function registrationResponse_(requestId, response) {
  if (/^[a-f0-9]{32}$/i.test(requestId)) {
    try {
      CacheService.getScriptCache().put(
        REG_STATUS_CACHE_PREFIX + requestId,
        JSON.stringify(response),
        REG_STATUS_CACHE_TTL_SECONDS,
      );
    } catch (err) {
      console.error("Could not cache registration status", err);
    }
  }
  return json_(response);
}

// ---------------- Parsing ----------------

function parseIncomingFields_(e) {
  if (!e) return {};

  // form-urlencoded
  if (e.parameter && Object.keys(e.parameter).length) {
    return e.parameter;
  }

  // JSON / text
  if (e.postData && e.postData.contents) {
    const contentType = String(e.postData.type || "");
    const raw = String(e.postData.contents || "");

    if (
      /application\/json/i.test(contentType) ||
      /text\/plain/i.test(contentType)
    ) {
      try {
        const data = JSON.parse(raw);
        return data && data.fields ? data.fields : data || {};
      } catch (_) {
        return {};
      }
    }
  }

  return {};
}

function normalizeFormatKey_(formatRaw) {
  const s = String(formatRaw || "")
    .trim()
    .toLowerCase();
  if (!s) return "";

  if (s === "infinity" || s === "infinite" || s === "inf") return "INFINITY";
  if (s === "explorer" || s === "explore" || s === "exp") return "EXPLORER";

  // Fallback: contains keywords
  if (s.indexOf("infinity") !== -1) return "INFINITY";
  if (s.indexOf("explorer") !== -1) return "EXPLORER";

  return "";
}

// ---------------- Spreadsheet helpers ----------------

function allocateNextBib_(sheet, startBib, endBib) {
  const lastRow = lastRegistrationRow_(sheet);
  if (lastRow < 2) {
    return startBib;
  }

  const values = sheet.getRange(1, 1, lastRow, 1).getValues();
  const used = {};

  for (let i = 0; i < values.length; i++) {
    const cell = values[i][0];
    const n = parseInt(String(cell || "").trim(), 10);
    if (!isNaN(n) && n >= startBib && n <= endBib) {
      used[n] = true;
    }
  }

  for (let bib = startBib; bib <= endBib; bib++) {
    if (!used[bib]) return bib;
  }

  return 0;
}

function lastRegistrationRow_(sheet) {
  const rows = sheet
    .getRange(1, 1, sheet.getMaxRows(), REG_PAYMENT_COLUMN - 1)
    .getValues();

  for (let index = rows.length - 1; index >= 1; index--) {
    const hasBib = String(rows[index][0] || "").trim() !== "";
    const hasEmail = String(rows[index][REG_EMAIL_COLUMN - 1] || "").trim() !== "";
    const hasSubmittedAt =
      String(rows[index][9] || "").trim() !== "";
    if (hasBib || hasEmail || hasSubmittedAt) return index + 1;
  }
  return 1;
}

function registrationCount_(sheet) {
  const lastRow = lastRegistrationRow_(sheet);
  if (lastRow < 2) return 0;

  return sheet
    .getRange(2, REG_EMAIL_COLUMN, lastRow - 1, 1)
    .getDisplayValues()
    .filter((row) => row[0].trim() !== "").length;
}

function getOrCreateSheet_(spreadsheetId, sheetName) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  return sheet;
}

function ensureRegistrationColumnHeader_(sheet, column, expectedHeader) {
  const headerCell = sheet.getRange(1, column);
  const header = safe_(headerCell.getDisplayValue()).trim();
  if (header && header !== expectedHeader) {
    throw new Error(
      "Column " +
        column +
        " already has a different header on sheet " +
        sheet.getName(),
    );
  }
  if (!header) headerCell.setValue(expectedHeader);
}

// ---------------- Common helpers ----------------

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function safe_(v) {
  if (v === void 0 || v === null) return "";
  if (Array.isArray(v)) return v.length ? String(v[0]) : "";
  return String(v);
}

function forceText_(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  // Force Google Sheets to keep leading zeros and +
  return "'" + s;
}

function calcAgeAt_(birthdateStr, refDate) {
  try {
    if (!birthdateStr) return "";
    let y, m, d;

    const raw = String(birthdateStr).trim();

    // Preferred: YYYY-MM-DD
    const dash = raw.split("-");
    if (dash.length === 3) {
      y = parseInt(dash[0], 10);
      m = parseInt(dash[1], 10) - 1;
      d = parseInt(dash[2], 10);
    } else {
      // Also accept DD/MM/YYYY
      const slash = raw.split("/");
      if (slash.length === 3) {
        d = parseInt(slash[0], 10);
        m = parseInt(slash[1], 10) - 1;
        y = parseInt(slash[2], 10);
      } else {
        const tmp = new Date(raw);
        if (isNaN(tmp.getTime())) return "";
        y = tmp.getFullYear();
        m = tmp.getMonth();
        d = tmp.getDate();
      }
    }

    const dob = new Date(y, m, d);
    if (!(refDate instanceof Date)) refDate = new Date();

    let age = refDate.getFullYear() - dob.getFullYear();
    const mm = refDate.getMonth() - dob.getMonth();
    if (mm < 0 || (mm === 0 && refDate.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  } catch (_) {
    return "";
  }
}

function disablePaymentConfirmationEditTrigger() {
  const oldHandlerName = "handlePaymentConfirmationEdit_";
  const oldTriggers = ScriptApp.getProjectTriggers().filter(
    (trigger) => trigger.getHandlerFunction() === oldHandlerName,
  );
  oldTriggers.forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  return oldTriggers.length + " ancien(s) déclencheur(s) supprimé(s)";
}

function installEmailCommandTrigger() {
  const spreadsheet = SpreadsheetApp.openById(REG_SHEET_ID);
  const sheets = [REG_SHEETS.INFINITY, REG_SHEETS.EXPLORER].map(
    (sheetName) => {
      const sheet = spreadsheet.getSheetByName(sheetName);
      if (!sheet) throw new Error("Missing sheet: " + sheetName);

      const header = safe_(
        sheet.getRange(1, REG_EMAIL_COMMAND_COLUMN).getDisplayValue(),
      ).trim();
      if (header && header !== "Commande email") {
        throw new Error("Column V is already in use on sheet " + sheetName);
      }

      const lastRow = lastRegistrationRow_(sheet);
      if (lastRow > 1) {
        const existingCommands = sheet
          .getRange(2, REG_EMAIL_COMMAND_COLUMN, lastRow - 1, 1)
          .getDisplayValues();
        const hasOtherData = existingCommands.some(
          (row) => row[0].trim() && row[0].trim().toUpperCase() !== "ENVOYER",
        );
        if (hasOtherData) {
          throw new Error("Column V already contains data on sheet " + sheetName);
        }
      }
      return sheet;
    },
  );
  const commandValidation = SpreadsheetApp.newDataValidation()
    .requireValueInList(["ENVOYER"], true)
    .setAllowInvalid(false)
    .build();
  const checkboxValidation = SpreadsheetApp.newDataValidation()
    .requireCheckbox()
    .build();

  sheets.forEach((sheet) => {
    const headerCell = sheet.getRange(1, REG_EMAIL_COMMAND_COLUMN);
    const header = safe_(headerCell.getDisplayValue()).trim();
    if (!header) headerCell.setValue("Commande email");
    ensureRegistrationColumnHeader_(
      sheet,
      REG_RECORD_PERS_COLUMN,
      "Record Pers.",
    );
    ensureRegistrationColumnHeader_(
      sheet,
      REG_OBJECTIVE_BOUCLE_COLUMN,
      "Objective Boucle",
    );

    const rowsAvailable = lastRegistrationRow_(sheet) - 1;
    if (rowsAvailable > 0) {
      sheet
        .getRange(2, REG_PAYMENT_COLUMN, rowsAvailable, 2)
        .setDataValidation(checkboxValidation);
      sheet
        .getRange(2, REG_EMAIL_COMMAND_COLUMN, rowsAvailable, 1)
        .setDataValidation(commandValidation);
    }
  });

  MailApp.getRemainingDailyQuota();
  const handlerName = "handleEmailCommandEdit_";
  const triggerExists = ScriptApp.getProjectTriggers().some(
    (trigger) =>
      trigger.getHandlerFunction() === handlerName &&
      trigger.getEventType() === ScriptApp.EventType.ON_EDIT &&
      trigger.getTriggerSourceId() === spreadsheet.getId(),
  );
  if (triggerExists) return "Déclencheur de commande déjà installé";

  ScriptApp.newTrigger(handlerName)
    .forSpreadsheet(spreadsheet)
    .onEdit()
    .create();
  return "Déclencheur de commande installé";
}

function handleEmailCommandEdit_(e) {
  if (!e || !e.range) throw new Error("Missing spreadsheet edit event");

  const commandCell = e.range;
  const sheet = commandCell.getSheet();
  const sheetName = sheet.getName();
  if (
    (sheetName !== REG_SHEETS.INFINITY &&
      sheetName !== REG_SHEETS.EXPLORER) ||
    commandCell.getColumn() !== REG_EMAIL_COMMAND_COLUMN ||
    commandCell.getNumRows() !== 1 ||
    commandCell.getNumColumns() !== 1 ||
    commandCell.getRow() < 2 ||
    safe_(commandCell.getValue()).trim().toUpperCase() !== "ENVOYER"
  ) {
    return;
  }

  const row = commandCell.getRow();
  const confirmationCell = sheet.getRange(
    row,
    REG_PAYMENT_CONFIRMATION_COLUMN,
  );
  const email = safe_(sheet.getRange(row, REG_EMAIL_COLUMN).getValue()).trim();
  const bib = safe_(sheet.getRange(row, 1).getDisplayValue()).trim();
  const spreadsheet = sheet.getParent();

  const clearCommandWithMessage_ = (message) => {
    commandCell.clearContent();
    commandCell.setNote(message);
    spreadsheet.toast(message, "BUV", 8);
  };

  if (sheet.getRange(row, REG_PAYMENT_COLUMN).getValue() !== true) {
    clearCommandWithMessage_("Coche d'abord le paiement en colonne Q.");
    return;
  }
  if (!email || !bib) {
    clearCommandWithMessage_("Email ou dossard manquant sur cette ligne.");
    return;
  }
  if (confirmationCell.getValue() === true) {
    clearCommandWithMessage_("Le courriel de confirmation a déjà été envoyé.");
    return;
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let skipMessage = "";
  try {
    if (confirmationCell.getValue() === true) {
      skipMessage = "Le courriel de confirmation a déjà été envoyé.";
    } else if (confirmationCell.getNote() === "EN COURS") {
      skipMessage = "L'envoi du courriel est déjà en cours.";
    } else if (sheet.getRange(row, REG_PAYMENT_COLUMN).getValue() !== true) {
      skipMessage = "Le paiement n'est plus coché; le courriel n'a pas été envoyé.";
    } else {
      confirmationCell.setValue(false);
      confirmationCell.setNote("EN COURS");
      commandCell.setNote("Envoi en cours...");
      SpreadsheetApp.flush();
    }
  } finally {
    lock.releaseLock();
  }
  if (skipMessage) {
    clearCommandWithMessage_(skipMessage);
    return;
  }

  const firstName = safe_(sheet.getRange(row, 2).getValue()).trim();
  const happyBowlType = safe_(
    sheet.getRange(row, REG_HAPPY_BOWL_COLUMN).getValue(),
  ).trim();
  const subject = "Confirmation paiement - Backyard Ultra Valais";
  const body = [
    "Bonjour " + firstName + ",",
    "",
    "Félicitations ! Nous confirmons avoir bien reçu ton paiement et ton formulaire d'inscription " +
      sheetName +
      ". Tu fais désormais officiellement partie des coureurs et coureuses qui se dépasseront lors de notre Backyard Ultra les 26 et 27 mars prochains à Ardon.",
    "",
    ...(happyBowlType
      ? [
          "On a bien noté ta commande pour un Happy Bowl " +
            happyBowlType +
            " !",
          "",
        ]
      : []),
    "Les infos pratiques seront disponibles environ deux semaines avant la course via le Guide du coureur sur notre site internet.",
    "",
    "À bientôt !",
    "",
    "Sportivement,",
    "Association Backyard Ultra Valais",
  ].join("\n");

  try {
    MailApp.sendEmail({
      to: email,
      subject: subject,
      body: body,
      name: "Backyard Ultra Valais",
    });
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    confirmationCell.setValue(false);
    confirmationCell.setNote("Échec : " + message);
    commandCell.clearContent();
    commandCell.setNote("Échec : " + message);
    spreadsheet.toast("Échec de l'envoi : " + message, "BUV", 10);
    throw error;
  }

  const sentAt = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd HH:mm:ss",
  );
  confirmationCell.setValue(true);
  confirmationCell.setNote("Courriel envoyé le " + sentAt);
  commandCell.clearContent();
  commandCell.setNote("");
  spreadsheet.toast("Courriel envoyé à " + email + ".", "BUV", 8);
}
