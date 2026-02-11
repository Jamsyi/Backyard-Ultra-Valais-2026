/**
 * Google Apps Script for Registration Check
 *
 * SETUP INSTRUCTIONS:
 * 1. Open your Google Sheet with registration data
 * 2. Go to Extensions > Apps Script
 * 3. Delete any existing code and paste this script
 * 4. Update the configuration below to match your sheet structure
 * 5. Click Deploy > New deployment
 * 6. Select type: Web app
 * 7. Execute as: Me
 * 8. Who has access: Anyone
 * 9. Click Deploy
 * 10. Copy the Web App URL
 * 11. Paste the URL in js/registration-check.js (SHEET_API_URL variable)
 */

// ==================== CONFIGURATION ====================
// Update these values to match your Google Sheet structure

const CONFIG = {
  // The names of the two sheets
  SHEETS: {
    EXPLORER: "Explorer",
    INFINITY: "Infinity",
  },

  // Column indices (0-based, e.g., A=0, B=1, C=2, etc.)
  COLUMNS: {
    RANK: 0, // Column A: Bib number/rank
    VORNAME: 1, // Column B: First name
    SURNAME: 2, // Column C: Last name
    BIRTHDATE: 4, // Column E: Date of birth (format: DD/MM/YYYY)
    EMAIL: 5, // Column F: Email address
  },

  // Whether the first row contains headers (set to true to skip it)
  HAS_HEADER: false,
};

// ==================== MAIN FUNCTION ====================

/**
 * Handle GET requests from the website
 */
function doGet(e) {
  try {
    // Get parameters from the request
    const email = e.parameter.email;
    const birthdate = e.parameter.birthdate;

    // Validate input
    if (!email || !birthdate) {
      return createResponse(false, "Email et date de naissance requis");
    }

    // Search for the registration
    const result = findRegistration(email, birthdate);

    if (result) {
      return createResponse(true, "Inscription trouvée", result);
    } else {
      return createResponse(
        false,
        "Aucune inscription trouvée avec ces informations",
      );
    }
  } catch (error) {
    Logger.log("Error in doGet: " + error.toString());
    return createResponse(false, "Erreur du serveur: " + error.toString());
  }
}

// ==================== HELPER FUNCTIONS ====================

/**
 * Search for a registration in the spreadsheet
 * Searches both Explorer and Infinity sheets
 */
function findRegistration(email, birthdate) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

  // Normalize input for comparison
  const searchEmail = email.trim().toLowerCase();
  const searchBirthdate = birthdate.trim();

  Logger.log("=== Starting search ===");
  Logger.log("Email: " + searchEmail);
  Logger.log("Birthdate: " + searchBirthdate);

  // Try different sheet name variations
  const explorerNames = ["explorer", "Explorer", "EXPLORER"];
  const infinityNames = ["infinity", "Infinity", "INFINITY"];

  // Search in Explorer sheet first
  for (let name of explorerNames) {
    const sheet = spreadsheet.getSheetByName(name);
    if (sheet) {
      Logger.log("Found Explorer sheet: " + name);
      const result = searchInSheet(
        sheet,
        searchEmail,
        searchBirthdate,
        "Explorer",
      );
      if (result) return result;
    }
  }

  // Search in Infinity sheet
  for (let name of infinityNames) {
    const sheet = spreadsheet.getSheetByName(name);
    if (sheet) {
      Logger.log("Found Infinity sheet: " + name);
      const result = searchInSheet(
        sheet,
        searchEmail,
        searchBirthdate,
        "Infinity",
      );
      if (result) return result;
    }
  }

  Logger.log("=== No match found ===");
  return null;
}

/**
 * Search for a registration in a specific sheet
 */
function searchInSheet(sheet, searchEmail, searchBirthdate, format) {
  const data = sheet.getDataRange().getValues();

  // Start from row 1 if has header, otherwise from row 0
  const startRow = CONFIG.HAS_HEADER ? 1 : 0;

  Logger.log("Searching in sheet: " + sheet.getName());
  Logger.log("Looking for email: " + searchEmail);
  Logger.log("Looking for birthdate: " + searchBirthdate);
  Logger.log("Total rows to search: " + (data.length - startRow));

  // Search through all rows
  for (let i = startRow; i < data.length; i++) {
    const row = data[i];

    // Get values from configured columns
    const rowEmail = row[CONFIG.COLUMNS.EMAIL]
      ? row[CONFIG.COLUMNS.EMAIL].toString().trim().toLowerCase()
      : "";

    const rowBirthdate = row[CONFIG.COLUMNS.BIRTHDATE]
      ? formatDate(row[CONFIG.COLUMNS.BIRTHDATE])
      : "";

    // Log first few rows for debugging
    if (i < startRow + 3) {
      Logger.log(
        "Row " +
          i +
          ' - Email: "' +
          rowEmail +
          '", Birthdate: "' +
          rowBirthdate +
          '"',
      );
    }

    // Check if email and birthdate match
    if (rowEmail === searchEmail && rowBirthdate === searchBirthdate) {
      Logger.log("Match found at row " + i);
      // Combine first name and last name
      const vorname = row[CONFIG.COLUMNS.VORNAME] || "";
      const surname = row[CONFIG.COLUMNS.SURNAME] || "";
      const fullName = (vorname + " " + surname).trim() || "N/A";

      return {
        name: fullName,
        format: format,
        rank: row[CONFIG.COLUMNS.RANK] || "N/A",
      };
    }
  }

  Logger.log("No match found in sheet: " + sheet.getName());
  return null;
}

/**
 * Format a date to YYYY-MM-DD string
 * Handles both Date objects and DD/MM/YYYY string format from sheets
 */
function formatDate(date) {
  if (!date) return "";

  // If it's already a string in DD/MM/YYYY format, convert it
  if (typeof date === "string") {
    // Check if it's in DD/MM/YYYY format (e.g., "03/12/1984")
    const parts = date.split("/");
    if (parts.length === 3) {
      const day = parts[0].padStart(2, "0");
      const month = parts[1].padStart(2, "0");
      const year = parts[2];
      return `${year}-${month}-${day}`;
    }
    // Try parsing as date string
    const d = new Date(date);
    if (!isNaN(d.getTime())) {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    return "";
  }

  // Handle Date objects
  if (date instanceof Date) {
    if (isNaN(date.getTime())) return "";
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return "";
}

/**
 * Create a JSON response
 */
function createResponse(success, message, data = null) {
  const response = {
    success: success,
    message: message,
  };

  if (data) {
    response.data = data;
  }

  return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

// ==================== TESTING FUNCTIONS ====================

/**
 * Test function to verify the script works
 * Run this from the Apps Script editor to test
 */
function testFindRegistration() {
  // Test with the actual data from the user
  const testEmail = "greghatt@me.com";
  const testBirthdate = "1984-12-03";

  Logger.log("Testing with:");
  Logger.log("Email: " + testEmail);
  Logger.log("Birthdate: " + testBirthdate);
  Logger.log("---");

  const result = findRegistration(testEmail, testBirthdate);

  if (result) {
    Logger.log("✓ Found registration:");
    Logger.log("  Name: " + result.name);
    Logger.log("  Format: " + result.format);
    Logger.log("  Rank: " + result.rank);
  } else {
    Logger.log("✗ No registration found");
  }
}

/**
 * Test function to check sheet configuration
 */
function testSheetConfiguration() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

  Logger.log("Available sheets:");
  spreadsheet.getSheets().forEach(function (s) {
    Logger.log("  - " + s.getName());
  });

  // Check Explorer sheet
  const explorerSheet = spreadsheet.getSheetByName(CONFIG.SHEETS.EXPLORER);
  if (explorerSheet) {
    Logger.log('\n✓ Sheet "' + CONFIG.SHEETS.EXPLORER + '" found');
    testSheet(explorerSheet);
  } else {
    Logger.log('\n✗ ERROR: Sheet "' + CONFIG.SHEETS.EXPLORER + '" not found!');
  }

  // Check Infinity sheet
  const infinitySheet = spreadsheet.getSheetByName(CONFIG.SHEETS.INFINITY);
  if (infinitySheet) {
    Logger.log('\n✓ Sheet "' + CONFIG.SHEETS.INFINITY + '" found');
    testSheet(infinitySheet);
  } else {
    Logger.log('\n✗ ERROR: Sheet "' + CONFIG.SHEETS.INFINITY + '" not found!');
  }
}

/**
 * Test a specific sheet's configuration
 */
function testSheet(sheet) {
  const data = sheet.getDataRange().getValues();
  Logger.log("  Total rows: " + data.length);

  if (data.length > 0) {
    const firstRow = CONFIG.HAS_HEADER ? 1 : 0;
    if (data[firstRow]) {
      Logger.log("  Sample row data:");
      Logger.log(
        "    Rank (col " +
          CONFIG.COLUMNS.RANK +
          "): " +
          data[firstRow][CONFIG.COLUMNS.RANK],
      );
      Logger.log(
        "    Vorname (col " +
          CONFIG.COLUMNS.VORNAME +
          "): " +
          data[firstRow][CONFIG.COLUMNS.VORNAME],
      );
      Logger.log(
        "    Surname (col " +
          CONFIG.COLUMNS.SURNAME +
          "): " +
          data[firstRow][CONFIG.COLUMNS.SURNAME],
      );
      Logger.log(
        "    Birthdate (col " +
          CONFIG.COLUMNS.BIRTHDATE +
          "): " +
          data[firstRow][CONFIG.COLUMNS.BIRTHDATE],
      );
      Logger.log(
        "    Email (col " +
          CONFIG.COLUMNS.EMAIL +
          "): " +
          data[firstRow][CONFIG.COLUMNS.EMAIL],
      );
    }
  }
}
