# Registration Check Feature - Setup Guide

## Overview

This feature allows participants to check their registration details by entering their email and birthdate on the information page. The system fetches data from a Google Sheet and displays:

- Full name
- Race format (Infinity/Explorer)
- Bib number/rank

## Files Added/Modified

### 1. HTML Changes

- **File:** `informations/index.html`
- **Changes:** Added registration check form section before "Guide du coureur"

### 2. JavaScript

- **File:** `js/registration-check.js`
- **Purpose:** Handles form submission and API communication

### 3. CSS Styling

- **File:** `css/informations_style.css`
- **Changes:** Added complete styling for the registration check form and results

### 4. Google Apps Script

- **File:** `gas/registration-check.gs`
- **Purpose:** Backend script to query Google Sheets data

## Setup Instructions

### Step 1: Prepare Your Google Sheet

1. Open your Google Sheet with registration data
2. Make sure your sheet has the following columns (adjust as needed):
   - Column A: Email address
   - Column B: Date of birth (formatted as date)
   - Column C: Full name
   - Column D: Race format (e.g., "Infinity" or "Explorer")
   - Column E: Bib number/rank

3. Example sheet structure:
   ```
   | Email              | Birthdate   | Name           | Format   | Rank |
   |-------------------|-------------|----------------|----------|------|
   | john@example.com  | 1990-05-15  | John Doe       | Infinity | 42   |
   | jane@example.com  | 1985-03-20  | Jane Smith     | Explorer | 15   |
   ```

### Step 2: Create the Google Apps Script

1. In your Google Sheet, go to **Extensions > Apps Script**
2. Delete any existing code
3. Copy the entire content from `gas/registration-check.gs`
4. Paste it into the Apps Script editor
5. **Configure the script** by updating the `CONFIG` object:
   ```javascript
   const CONFIG = {
     SHEET_NAME: "Inscriptions", // Your sheet name
     COLUMNS: {
       EMAIL: 0, // Column index for email (A=0, B=1, etc.)
       BIRTHDATE: 1, // Column index for birthdate
       NAME: 2, // Column index for name
       FORMAT: 3, // Column index for format
       RANK: 4, // Column index for rank/bib number
     },
     HAS_HEADER: true, // Set to true if first row contains headers
   };
   ```
6. **Save the script** (Ctrl+S or File > Save)

### Step 3: Test the Script (Optional but Recommended)

1. In the Apps Script editor, select `testSheetConfiguration` from the function dropdown
2. Click the **Run** button (▶)
3. Check the logs (View > Logs or Execution log) to verify:
   - Sheet is found
   - Column data is correct
4. Update the `testFindRegistration` function with real test data
5. Run it to verify the search works

### Step 4: Deploy the Web App

1. In the Apps Script editor, click **Deploy > New deployment**
2. Click the gear icon ⚙️ next to "Select type"
3. Choose **Web app**
4. Configure deployment:
   - **Description:** "Registration Check API"
   - **Execute as:** "Me (your@email.com)"
   - **Who has access:** "Anyone"
5. Click **Deploy**
6. **Authorize the app** when prompted:
   - Review permissions
   - Click "Advanced"
   - Click "Go to [Project Name] (unsafe)" if needed
   - Click "Allow"
7. **Copy the Web App URL** (it looks like: `https://script.google.com/macros/s/AKfycby.../exec`)

### Step 5: Update the Website

1. Open `js/registration-check.js`
2. Find this line near the top:
   ```javascript
   const SHEET_API_URL = "YOUR_GOOGLE_SHEETS_WEB_APP_URL_HERE";
   ```
3. Replace the placeholder with your Web App URL:
   ```javascript
   const SHEET_API_URL = "https://script.google.com/macros/s/AKfycby.../exec";
   ```
4. Save the file

### Step 6: Test the Feature

1. Open your website in a browser
2. Navigate to the **Informations** page
3. Find the "Vérifier mon inscription" section
4. Enter a test email and birthdate from your sheet
5. Click "Vérifier mon inscription"
6. Verify that:
   - The correct information is displayed
   - Error messages appear for non-existent registrations
   - The styling matches the rest of the page

## Troubleshooting

### "Aucune inscription trouvée"

**Possible causes:**

1. Email doesn't match exactly (check for spaces, case sensitivity)
2. Date format mismatch in the sheet
3. Wrong column indices in CONFIG
4. Data in wrong sheet

**Solutions:**

- Run `testFindRegistration()` in Apps Script with the exact email/date
- Check Apps Script logs for detailed errors
- Verify column indices match your sheet structure

### "Erreur de connexion au serveur"

**Possible causes:**

1. Web App URL not updated in `registration-check.js`
2. Web App not deployed or authorization failed
3. "Anyone" access not enabled

**Solutions:**

- Verify the URL in `registration-check.js` is correct
- Redeploy the Web App with "Anyone" access
- Check browser console (F12) for detailed error messages

### Date Format Issues

The script expects dates in `YYYY-MM-DD` format. If your sheet uses a different format:

1. In Google Sheets, select the birthdate column
2. Format > Number > Date
3. Or update the `formatDate()` function in the Apps Script

### CORS Errors

If you see CORS errors in the browser console:

- Make sure the Web App is deployed with "Anyone" access
- Ensure you're using the Web App URL (ending in `/exec`), not the script editor URL

## Customization

### Change Field Names

To change labels (e.g., "Dossard" → "Numéro"):

1. Open `informations/index.html`
2. Find the result section
3. Update the labels:
   ```html
   <span class="result-label">Numéro:</span>
   ```

### Add More Fields

1. Update the HTML in `informations/index.html` to add more result items
2. Update the Apps Script to return additional data fields
3. Update the JavaScript in `registration-check.js` to display new fields

### Change Colors

Colors are defined in `css/informations_style.css`:

- Primary color (orange): `var(--primary-color)` or `#FF6B35`
- Success color (green): `#4caf50`
- Error color (red): `#ff6b6b`

## Security Notes

- The Apps Script runs with "Anyone" access but doesn't expose write permissions
- Only GET requests are accepted
- Input is validated before querying the sheet
- Consider adding rate limiting if you expect high traffic
- Email addresses are case-insensitive for matching

## Data Privacy

⚠️ **Important:** This feature exposes registration data to anyone who knows an email and birthdate. Ensure:

- You have consent from participants to make this data available
- The information displayed complies with your privacy policy
- Sensitive data (payment info, phone numbers, etc.) is NOT included

## Support

If you encounter issues:

1. Check the browser console (F12) for JavaScript errors
2. Check Apps Script logs (View > Execution log)
3. Verify all configuration values match your sheet structure
4. Test with the provided test functions in the Apps Script
