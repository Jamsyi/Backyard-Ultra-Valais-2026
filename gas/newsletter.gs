/**
 * Backyard Ultra Valais – Newsletter Subscriptions (Google Apps Script)
 *
 * What it does
 * - Receives newsletter subscribe requests from the website
 * - Stores emails in a dedicated Google Sheet tab
 *
 * Setup
 * 1) Create a Google Spreadsheet for newsletter emails
 * 2) Copy its ID below in NEWSLETTER_SHEET_ID
 * 3) Optionally change NEWSLETTER_SHEET_NAME (default 'Newsletter')
 * 4) This file is called from web_app.gs when action=subscribe
 */

// ====== CONFIGURE ME (Newsletter) ======
var NEWSLETTER_SHEET_ID = "1SNfXPwxZIyXrhtmtX6OigW0N1gT7CfT1_erfod4rs-M";
var NEWSLETTER_SHEET_NAME = "Newsletter";
// =======================================

/**
 * Handler invoked from doPost in web_app.gs when fields.action === 'subscribe'
 * Returns a JSON ContentService output
 */
function handleNewsletterSubscribe_(fields) {
  try {
    var email = safe_(fields.email);
    var source = safe_(fields.source) || "home";

    if (!email || !isValidEmail_(email)) {
      return json_({ ok: false, error: "Invalid email" });
    }

    var sheet = getOrCreateSheet_(NEWSLETTER_SHEET_ID, NEWSLETTER_SHEET_NAME);
    ensureHeader_(sheet, ["Timestamp", "Email", "Source"]);
    sheet.appendRow([new Date(), email, source]);

    return json_({ ok: true });
  } catch (err) {
    return json_({
      ok: false,
      error: String(err && err.message ? err.message : err),
    });
  }
}

function isValidEmail_(email) {
  return /^([^\s@]+)@([^\s@]+)\.[^\s@]+$/.test(String(email || "").trim());
}
