/**
 * Backyard Ultra Valais – Inscriptions (Google Apps Script)
 *
 * Objectif
 * - Recevoir une inscription depuis le site (POST JSON ou form-urlencoded)
 * - Écrire la ligne dans le bon onglet (Infinity / Explorer)
 * - Attribuer automatiquement un dossard:
 *   - Infinity: 1..80
 *   - Explorer: 81..130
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
 * 17) Payement (case à cocher) -> laissé vide
 * 18) Email de confirmation de payement -> laissé vide
 * 19) Contact d'urgence (Nom et prénom)
 * 20) Numéro d'urgence
 *
 * Déploiement
 * - Apps Script > Deploy > New deployment > Web app
 * - Execute as: Me
 * - Who has access: Anyone
 */

// ====== CONFIGURE ME ======
const REG_SHEET_ID = "1ZmjHiPT54VBkTBw70IktrgPF2K7-mItSXJAo6P8eF00";
const REG_SHEETS = {
  INFINITY: "Infinity",
  EXPLORER: "Explorer",
};
const REG_WAITLIST_SHEETS = {
  INFINITY: "Infinity attente",
  EXPLORER: "Explorer attente",
};
const REG_BIB_RANGES = {
  INFINITY: { start: 1, end: 80 },
  EXPLORER: { start: 81, end: 130 },
};
// Waitlist opens after these counts; remaining bibs are reserved (concours / demandes spéciales)
const REG_WAITLIST_LIMITS = {
  INFINITY: 67, // 80 total, 8 reserved
  EXPLORER: 47, // 50 total, 3 reserved
};
const REG_AGE_REF_DATE = new Date(2026, 9, 18); // 18 Oct 2026 (month is 0-based)
// ===========================

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const fields = parseIncomingFields_(e);

    const formatKey = normalizeFormatKey_(
      fields.format || fields.course || fields.page || "",
    );
    if (!formatKey) {
      return json_({
        ok: false,
        error: "Missing/invalid format (expected Infinity or Explorer)",
      });
    }

    const sheetName = REG_SHEETS[formatKey];
    const waitlistSheetName = REG_WAITLIST_SHEETS[formatKey] || sheetName;
    const range = REG_BIB_RANGES[formatKey];
    const waitlistLimit = REG_WAITLIST_LIMITS[formatKey] || 0;
    const forceWaitlist = String(fields.waitlist || "").trim() === "1";
    const isInfinityFormat = formatKey === "INFINITY";

    // Infinity registrations always go to the waitlist sheet.
    // Explorer registrations stay on the main sheet until the reserved range is exhausted,
    // or until the client explicitly flags them as waitlist.
    let isWaitlist = isInfinityFormat || forceWaitlist;
    let bib = "";
    const mainSheet = getOrCreateSheet_(REG_SHEET_ID, sheetName);

    if (!isWaitlist) {
      const normalEnd =
        waitlistLimit > 0 ? range.start + waitlistLimit - 1 : range.end;
      bib = allocateNextBib_(mainSheet, range.start, normalEnd);
      if (!bib) {
        isWaitlist = true;
        bib = "";
      }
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

    // Colonnes "Paiement" + "Email confirmation" laissées vides (à gérer manuellement)
    const paymentChecked = false;
    const paymentConfirmEmail = "";

    const emergencyName = safe_(fields.emergency_name);
    const emergencyPhone = safe_(fields.emergency_phone);

    targetSheet.appendRow([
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
    ]);

    return json_({
      ok: true,
      bib: bib,
      sheet: targetSheetName,
      waitlist: isWaitlist,
    });
  } catch (err) {
    return json_({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  } finally {
    lock.releaseLock();
  }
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
  const lastRow = sheet.getLastRow();
  if (lastRow <= 0) {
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

function getOrCreateSheet_(spreadsheetId, sheetName) {
  const ss = SpreadsheetApp.openById(spreadsheetId);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  return sheet;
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
