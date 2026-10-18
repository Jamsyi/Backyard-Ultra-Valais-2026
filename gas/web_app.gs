/**
 * Backyard Ultra Valais – Registration Webhook (Google Apps Script)
 *
 * What it does
 * - Receives form submissions (multipart/form-data with optional file)
 * - Logs entries into a Google Sheet
 * - Sends an email to the organizers with details and the attachment
 *
 * How to use
 * 1) Create a Google Spreadsheet and copy its ID below (SHEET_ID)
 * 2) Optionally change SHEET_NAME (default 'Inscriptions') and DEST_EMAIL
 * 3) In Apps Script, paste this file into your project
 * 4) Deploy as Web App: Execute as Me, Anyone (even anonymous)
 * 5) Copy the Web App URL and set it into your site at js/main.js (GOOGLE_SHEETS_WEB_APP_URL)
 */

// ====== CONFIGURE ME ======
var SHEET_ID = "1J22hh3C9LCM4qPKiHWGGo9lS6cVH4uxsVY1eqviHO9E";
var SHEET_NAME = "Inscriptions";
var SHEET_NAME_REPAS = "Repas"; // New sheet for Happy Bowls orders
var DEST_EMAIL = "buv.inscription@gmail.com";
var SUBJECT_PREFIX = "Inscription Backyard Ultra Valais";
// Save uploaded files to Google Drive (optional)
var DRIVE_FOLDER_ID = "1PpH5BnV9wmB_Z-Uv85sOsRjlfO_Ecaf1"; // e.g., 1AbCdEf... from the folder URL
var DRIVE_SHARE_PUBLIC = true; // set sharing to Anyone with the link (view)
// ===========================

/**
 * Returns the MeteoSwiss forecast for Saillon to HTMLService clients.
 * Server-side UrlFetch avoids browser CORS restrictions in Google Sheets.
 */
function fetchMeteoSwissForecast() {
  var url =
    "https://app-prod-ws.meteoswiss-app.ch/v1/forecast?plz=195500";
  var response = UrlFetchApp.fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "MeteoSwissApp",
    },
    muteHttpExceptions: true,
  });
  var status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error("MeteoSwiss HTTP " + status);
  }
  return JSON.parse(response.getContentText());
}

/**
 * Entry point for form POSTs
 * Supports multipart/form-data (with file) and x-www-form-urlencoded (no file)
 */
function doPost(e) {
  try {
    if (!e || !e.postData) {
      return json_({ ok: false, error: "No postData" });
    }

    var contentType = String(e.postData.type || "");
    var fields, files;

    if (/multipart\/form-data/i.test(contentType)) {
      var parsed = parseMultipart_(e.postData.contents, contentType);
      fields = parsed.fields || {};
      files = parsed.files || [];
    } else if (/application\/json/i.test(contentType)) {
      try {
        var data = JSON.parse(e.postData.contents || "{}");
        fields = data && data.fields ? data.fields : data || {};
        files = [];
        // Support JSON-embedded file
        if (data && data.parental_doc && data.parental_doc.base64) {
          var jb = Utilities.base64Decode(data.parental_doc.base64);
          var jctype =
            data.parental_doc.contentType || "application/octet-stream";
          var jname = data.parental_doc.filename || "attachment";
          files.push({
            filename: jname,
            contentType: jctype,
            blob: Utilities.newBlob(jb, jctype, jname),
          });
        }
      } catch (jsonErr) {
        fields = {};
        files = [];
      }
    } else if (/text\/plain/i.test(contentType)) {
      // Some browsers send JSON as text/plain under no-cors; try to parse
      var txt = String(e.postData.contents || "");
      var parsedOk = false;
      try {
        if (txt && txt.trim().charAt(0) === "{") {
          var data2 = JSON.parse(txt);
          fields = data2 && data2.fields ? data2.fields : data2 || {};
          files = [];
          if (data2 && data2.parental_doc && data2.parental_doc.base64) {
            var jb2 = Utilities.base64Decode(data2.parental_doc.base64);
            var jctype2 =
              data2.parental_doc.contentType || "application/octet-stream";
            var jname2 = data2.parental_doc.filename || "attachment";
            files.push({
              filename: jname2,
              contentType: jctype2,
              blob: Utilities.newBlob(jb2, jctype2, jname2),
            });
          }
          parsedOk = true;
        }
      } catch (jsonErr2) {
        parsedOk = false;
      }
      if (!parsedOk) {
        fields = e.parameter || {};
        files = [];
      }
    } else if (/application\/x-www-form-urlencoded/i.test(contentType)) {
      fields = e.parameter || {};
      files = [];
    } else {
      // Default to parameters if unknown content type
      fields = e.parameter || {};
      files = [];
    }

    // Normalize + map
    var form_type = String((e && e.parameter && e.parameter.form_type) || safe_(fields.form_type)).toLowerCase();

    // Route 'repas' orders to dedicated sheet and exit early
    if (form_type === 'repas') {
      return handleRepasOrder_(fields);
    }

    var format = safe_(fields.format);
    var prenom = safe_(fields.prenom);
    var nom = safe_(fields.nom);
    var email = safe_(fields.email);
    var birthdate = safe_(fields.birthdate);
    var genre = safe_(fields.genre);
    var tshirt = safe_(fields.tshirt);
    var pays = safe_(fields.pays);
    var canton = safe_(fields.canton);
    var commune = safe_(fields.commune);
    var club = safe_(fields.club);
    var phone = safe_(fields.phone);
    var emergency_name = safe_(fields.emergency_name);
    var emergency_phone = safe_(fields.emergency_phone);
    var display_location = safe_(fields.display_location);
    var poke_bowl = safe_(fields.poke_bowl);
    var poke_bowl_wants = safe_(fields.poke_bowl_wants);
    var bowlWantsIsYes = String(poke_bowl_wants).toLowerCase() === "oui";

    // Newsletter subscribe routing
    var action = String(fields.action || "").toLowerCase();
    if (action === "subscribe") {
      return handleNewsletterSubscribe_(fields);
    }

    var consentRaw = String(fields.agree_rules || "").toLowerCase();
    var consentFr = consentRaw === "yes" ? "Oui" : "Non";

    var attachment = null;
    var attachmentName = "";
    var driveFileUrl = "";
    var driveFileId = "";
    if (files && files.length) {
      attachment = files[0].blob;
      attachmentName =
        files[0].filename || (attachment ? attachment.getName() : "");
      // Save to Drive if configured
      try {
        if (
          attachment &&
          DRIVE_FOLDER_ID &&
          DRIVE_FOLDER_ID !== "PUT_YOUR_DRIVE_FOLDER_ID_HERE"
        ) {
          var folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
          var saved = folder.createFile(attachment);
          if (attachmentName) {
            saved.setName(attachmentName);
          }
          if (DRIVE_SHARE_PUBLIC) {
            saved.setSharing(
              DriveApp.Access.ANYONE_WITH_LINK,
              DriveApp.Permission.VIEW
            );
          }
          driveFileUrl = saved.getUrl();
          driveFileId = saved.getId();
        }
      } catch (driveErr) {
        // ignore Drive errors but continue with email/Sheet
      }
    }

    // Append to Google Sheet
    var sheet = getOrCreateSheet_(SHEET_ID, SHEET_NAME);
    ensureHeader_(sheet, [
      "Timestamp",
      "Format",
      "Prénom",
      "Nom",
      "Genre",
      "Date de naissance",
      "Âge au 03/04/2026",
      "Téléphone",
      "Email",
      "Pays",
      "Canton",
      "Commune",
      "Club / Entreprise / Groupe",
      "T-shirt",
      "Règlement lu",
      "Paiement",
      "confirmation reception",
      "",
      "confirmation Inscription",
      "",
      "Contact d'urgence - Nom",
      "Contact d'urgence - Téléphone",
      "Afficher localisation",
      "Pièce jointe",
      "Drive URL",
      "Drive File ID",
      "Poké Bowl souhaité",
      "Type de Poké Bowl",
    ]);

    var ageAtRef = calcAgeAt_(birthdate, new Date(2026, 3, 3)); // 03 April 2026 (month is 0-based)
    sheet.appendRow([
      new Date(), // Timestamp
      format, // Format
      prenom, // Prénom
      nom, // Nom
      genre, // Genre
      birthdate, // Date de naissance
      ageAtRef, // Âge au 03/04/2026
      "'" + phone, // Téléphone (force text in Sheet)
      email, // Email
      pays, // Pays
      canton, // Canton
      commune, // Commune
      club, // Club / Entreprise / Groupe
      tshirt, // T-shirt
      consentFr, // Règlement lu
      "", // Paiement (à cocher manuellement)
      "", // Lettre de confirmation (à cocher manuellement)
      "",
      "",
      "", // Colonne vide avant contact d'urgence
      emergency_name, // Contact d'urgence - Nom
      "'" + emergency_phone, // Contact d'urgence - Téléphone (force text in Sheet)
      display_location, // Afficher localisation
      attachmentName, // Pièce jointe
      driveFileUrl, // Drive URL
      driveFileId, // Drive File ID
      bowlWantsIsYes ? poke_bowl_wants : "", // Poké Bowl souhaité
      bowlWantsIsYes ? poke_bowl : "", // Type de Poké Bowl
    ]);

    // Send email to organizer
    var subject = SUBJECT_PREFIX + " - " + (format || "Format");
    var bodyLines = [
      "Nouvelle inscription:",
      "",
      "Format: " + format,
      "Prénom: " + prenom,
      "Nom: " + nom,
      "Email: " + email,
      "Date de naissance: " + birthdate,
      "Genre: " + genre,
      "T-shirt: " + tshirt,
      "",
      "Pays: " + pays,
      "Canton: " + canton,
      "Commune: " + commune,
      club
        ? "Club/Entreprise/Groupe: " + club
        : "Club/Entreprise/Groupe: (non indiqué)",
      "Téléphone: " + phone,
      "Contact d'urgence: " + emergency_name + " (" + emergency_phone + ")",
      "Afficher localisation: " + (display_location || "(non précisé)"),
      "",
      "Règlement lu: " + consentFr,
      attachmentName
        ? "Pièce jointe: " + attachmentName
        : "Pièce jointe: (aucune)",
      driveFileUrl ? "Lien Drive: " + driveFileUrl : "Lien Drive: (aucun)",
    ];

    // Add Poké Bowl lines only if explicitly chosen "Oui"
    if (bowlWantsIsYes) {
      bodyLines.splice(
        17,
        0,
        poke_bowl ? "Poké Bowl: " + poke_bowl : "Poké Bowl: (non choisi)",
        "Poké Bowl souhaité: Oui"
      );
    }

    if (attachment) {
      MailApp.sendEmail({
        to: DEST_EMAIL,
        subject: subject,
        body: bodyLines.join("\n"),
        attachments: [attachment],
      });
    } else {
      MailApp.sendEmail(DEST_EMAIL, subject, bodyLines.join("\n"));
    }

    return json_({ ok: true });
  } catch (err) {
    return json_({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  }
}
/**
 * Handle Happy Bowls (repas) orders
 * Expects fields: prenom, nom, email, phone, jours (array or csv),
 * qty_poulet, qty_saumon, qty_vege, qty, amount
 */
function handleRepasOrder_(fields) {
  try {
    var prenom = safe_(fields.prenom);
    var nom = safe_(fields.nom);
    var email = safe_(fields.email);
    var phone = safe_(fields.phone);
    var jours = joinMulti_(fields.jours || fields["jours[]"] || "");
    var qP = toInt_(fields.qty_poulet);
    var qS = toInt_(fields.qty_saumon);
    var qV = toInt_(fields.qty_vege);
    var qty = toInt_(fields.qty);
    var amount = toFloat_(fields.amount);

    var sheet = getOrCreateSheet_(SHEET_ID, SHEET_NAME_REPAS);
    ensureHeader_(sheet, [
      'Timestamp',
      'Prénom',
      'Nom',
      'Email',
      'Téléphone',
      'Jour(s)',
      'Poulet',
      'Saumon',
      'Végé',
      'Quantité totale',
      'Montant (CHF)'
    ]);

    sheet.appendRow([
      new Date(),
      prenom,
      nom,
      email,
      "'" + phone,
      jours,
      qP,
      qS,
      qV,
      qty,
      amount
    ]);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}


// ---------------- Helpers ----------------

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function safe_(v) {
  if (v === void 0 || v === null) return "";
  if (Array.isArray(v)) return v.length ? String(v[0]) : "";
  return String(v);
}

function getOrCreateSheet_(spreadsheetId, sheetName) {
  var ss = SpreadsheetApp.openById(spreadsheetId);
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  return sheet;
}

function ensureHeader_(sheet, header) {
  var range = sheet.getRange(1, 1, 1, header.length);
  var values = range.getValues()[0];
  var needs = false;
  for (var i = 0; i < header.length; i++) {
    if (values[i] !== header[i]) {
      needs = true;
      break;
    }
  }
  if (needs) {
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
  }
}

/**
 * Calculate age at a given reference date from a birthdate string (YYYY-MM-DD preferred).
 */
function calcAgeAt_(birthdateStr, refDate) {
  try {
    if (!birthdateStr) return "";
    var y, m, d;
    var parts = String(birthdateStr).split("-");
    if (parts.length === 3) {
      y = parseInt(parts[0], 10);
      m = parseInt(parts[1], 10) - 1; // 0-based
      d = parseInt(parts[2], 10);
    } else {
      var tmp = new Date(birthdateStr);
      if (isNaN(tmp.getTime())) return "";
      y = tmp.getFullYear();
      m = tmp.getMonth();
      d = tmp.getDate();
    }
    var dob = new Date(y, m, d);
    if (!(refDate instanceof Date)) refDate = new Date();
    var age = refDate.getFullYear() - dob.getFullYear();
    var mm = refDate.getMonth() - dob.getMonth();
    if (mm < 0 || (mm === 0 && refDate.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  } catch (e) {
    return "";
  }
}

/**
 * Minimal multipart/form-data parser
 * Returns { fields: {name:value}, files: [{filename, contentType, blob}] }
 * Note: This parser works for common cases. Binary PDFs generally parse fine,
 * but if you see corrupted attachments, consider Base64 from client.
 */
function parseMultipart_(rawContents, contentTypeHeader) {
  var out = { fields: {}, files: [] };
  if (!rawContents || !contentTypeHeader) return out;

  var m = /boundary=([^;]+)/i.exec(contentTypeHeader);
  if (!m) return out;
  var boundary = "--" + m[1];

  var parts = String(rawContents).split(boundary);
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i];
    if (!part || part === "--\r\n" || part === "--") continue;

    var sections = part.split("\r\n\r\n");
    if (sections.length < 2) continue;

    var rawHeaders = sections[0];
    var body = sections.slice(1).join("\r\n\r\n");

    // Trim trailing CRLF from body
    if (body.endsWith("\r\n")) body = body.substring(0, body.length - 2);

    var headers = parseHeaders_(rawHeaders);
    var disp = headers["content-disposition"] || "";

    var nameMatch = /name="([^"]+)"/i.exec(disp);
    var fileMatch = /filename="([^"]*)"/i.exec(disp);

    var fieldName = nameMatch ? nameMatch[1] : "";
    var filename = fileMatch ? fileMatch[1] : "";

    if (!fieldName) continue;

    if (filename) {
      var ctype = headers["content-type"] || "application/octet-stream";
      var blob = Utilities.newBlob(body, ctype, filename);
      out.files.push({ filename: filename, contentType: ctype, blob: blob });
    } else {
      out.fields[fieldName] = body;
    }
  }
  return out;
}

function parseHeaders_(raw) {
  var lines = String(raw).split("\r\n");
  var headers = {};
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    var idx = line.indexOf(":");
    if (idx === -1) continue;
    var key = line.substring(0, idx).toLowerCase().trim();
    var val = line.substring(idx + 1).trim();
    headers[key] = val;
  }
  return headers;
}

// ---------- Utilities for repas routing ----------
function toInt_(v) {
  var n = parseInt(String(v || '0'), 10);
  return isNaN(n) ? 0 : n;
}
function toFloat_(v) {
  var n = parseFloat(String(v || '0').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}
function joinMulti_(v) {
  if (v === void 0 || v === null) return '';
  if (Array.isArray(v)) {
    return v.filter(function(x){ return String(x).trim(); }).join(' | ');
  }
  var s = String(v);
  // If CSV-like, normalize separators
  if (s.indexOf(',') !== -1) return s.split(',').map(function(x){return x.trim();}).filter(Boolean).join(' | ');
  return s;
}
