// Inscriptions (Infinity/Explorer) – Google Apps Script Web App URL
//
// 1) Déploie `gas/inscription.gs` en Web App (Execute as: Me, Access: Anyone)
// 2) Colle l'URL de déploiement ici.
//
// Exemple:
// window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION = 'https://script.google.com/macros/s/XXX/exec';

// Tu peux mettre soit:
// - l'URL complète (recommandé): https://script.google.com/macros/s/XXX/exec
// - OU uniquement l'ID de déploiement: AKfycb...
window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION =
  window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION ||
  "AKfycbwNjuiBvLmFWouZsgDyH6sR5FsQAaRcIH34P_0IzH9HiRw5rfzlUge25XZaso6oYzkcTQ";

// Optional: Google Sheet used by the inscriptions GAS (for waitlist auto-detection)
// Must be shared as "Accessible à tous avec le lien" for the site to read counts.
window.GOOGLE_SHEETS_REGISTRATION_SHEET_ID =
  window.GOOGLE_SHEETS_REGISTRATION_SHEET_ID ||
  "1ZmjHiPT54VBkTBw70IktrgPF2K7-mItSXJAo6P8eF00";
window.GOOGLE_SHEETS_REGISTRATION_SHEET_INFINITY =
  window.GOOGLE_SHEETS_REGISTRATION_SHEET_INFINITY || "Infinity";
window.GOOGLE_SHEETS_REGISTRATION_SHEET_EXPLORER =
  window.GOOGLE_SHEETS_REGISTRATION_SHEET_EXPLORER || "Explorer";

(function () {
  try {
    const raw = String(window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION || "").trim();
    if (!raw) return;

    // If user pasted just the deployment ID (AKfy...), build full URL
    if (!/^https?:\/\//i.test(raw)) {
      const id = raw.replace(/\/?exec$/i, "");
      window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION =
        "https://script.google.com/macros/s/" + id + "/exec";
      return;
    }

    // If user pasted URL without /exec, normalize it
    if (/^https:\/\/script\.google\.com\/macros\/s\/[^/]+$/i.test(raw)) {
      window.GOOGLE_SHEETS_WEB_APP_URL_INSCRIPTION = raw + "/exec";
    }
  } catch (_) {
    // noop
  }
})();
