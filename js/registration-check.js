// Registration Check Script
// This script handles checking registration details from Google Sheets

(function () {
  const form = document.getElementById("registration-check-form");
  const loadingIndicator = document.getElementById("loading-indicator");
  const errorMessage = document.getElementById("error-message");
  const resultSection = document.getElementById("registration-result");

  // ⚠️ IMPORTANT: Replace this URL with your Google Sheets Web App URL
  // Instructions:
  // 1. Create a Google Apps Script web app that reads your registration data
  // 2. Deploy it as a web app with "Anyone" access
  // 3. Replace the URL below with your deployment URL
  const SHEET_API_URL =
    "https://script.google.com/macros/s/AKfycbzFGD2z6kUnjOmDbvpxc6yLCoa5tBUjVOFr_Q-xfW-FkbH_zz8OIOdwdJJ_AnK1JQLK/exec";

  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("email-input").value.trim();
    const birthdate = document.getElementById("birthdate-input").value;

    // Hide previous results/errors
    hideAllMessages();

    // Show loading
    loadingIndicator.style.display = "block";

    try {
      // Send request to Google Sheets
      const response = await fetch(
        `${SHEET_API_URL}?email=${encodeURIComponent(email)}&birthdate=${encodeURIComponent(birthdate)}`
      );

      if (!response.ok) {
        throw new Error("Erreur de connexion au serveur");
      }

      const data = await response.json();

      loadingIndicator.style.display = "none";

      if (data.success) {
        // Display results
        displayResult(data.data);
      } else {
        // Show error message
        showError(
          data.message || "Aucune inscription trouvée avec ces informations."
        );
      }
    } catch (error) {
      loadingIndicator.style.display = "none";
      showError(
        "Une erreur s'est produite lors de la vérification. Veuillez réessayer."
      );
      console.error("Error checking registration:", error);
    }
  });

  function displayResult(data) {
    document.getElementById("result-name").textContent = data.name || "N/A";
    document.getElementById("result-format").textContent = data.format || "N/A";
    document.getElementById("result-rank").textContent = data.rank || "N/A";
    resultSection.style.display = "block";
  }

  function showError(message) {
    errorMessage.textContent = message;
    errorMessage.style.display = "block";
  }

  function hideAllMessages() {
    errorMessage.style.display = "none";
    resultSection.style.display = "none";
  }
})();

// ========================================
// GOOGLE APPS SCRIPT EXAMPLE
// ========================================
// Copy the code below and create a Google Apps Script attached to your spreadsheet:
//
// function doGet(e) {
//   const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Inscriptions'); // Change to your sheet name
//   const data = sheet.getDataRange().getValues();
//   
//   const email = e.parameter.email;
//   const birthdate = e.parameter.birthdate;
//   
//   if (!email || !birthdate) {
//     return ContentService.createTextOutput(JSON.stringify({
//       success: false,
//       message: 'Email et date de naissance requis'
//     })).setMimeType(ContentService.MimeType.JSON);
//   }
//   
//   // Skip header row (index 0)
//   for (let i = 1; i < data.length; i++) {
//     const row = data[i];
//     // Adjust column indices based on your sheet structure
//     // Example: Column A = Email (index 0), Column B = Birthdate (index 1), etc.
//     const rowEmail = row[0] ? row[0].toString().trim().toLowerCase() : '';
//     const rowBirthdate = row[1] ? formatDate(row[1]) : ''; // Adjust index
//     
//     if (rowEmail === email.toLowerCase() && rowBirthdate === birthdate) {
//       return ContentService.createTextOutput(JSON.stringify({
//         success: true,
//         data: {
//           name: row[2] || 'N/A',      // Adjust: Name column index
//           format: row[3] || 'N/A',    // Adjust: Format column index
//           rank: row[4] || 'N/A'       // Adjust: Rank/Dossard column index
//         }
//       })).setMimeType(ContentService.MimeType.JSON);
//     }
//   }
//   
//   return ContentService.createTextOutput(JSON.stringify({
//     success: false,
//     message: 'Aucune inscription trouvée avec ces informations'
//   })).setMimeType(ContentService.MimeType.JSON);
// }
//
// function formatDate(date) {
//   if (!date) return '';
//   const d = new Date(date);
//   const year = d.getFullYear();
//   const month = String(d.getMonth() + 1).padStart(2, '0');
//   const day = String(d.getDate()).padStart(2, '0');
//   return `${year}-${month}-${day}`;
// }
//
// Deploy instructions:
// 1. In Apps Script, click "Deploy" > "New deployment"
// 2. Select type "Web app"
// 3. Execute as: "Me"
// 4. Who has access: "Anyone"
// 5. Click "Deploy"
// 6. Copy the Web App URL and paste it in the SHEET_API_URL variable above
