// Paste into Extensions > Apps Script in the response Sheet.
// Set Script Properties: SPREADSHEET_ID, SHEET_NAME, ENQUIRY_TOKEN.
function doGet(e) {
  const config = PropertiesService.getScriptProperties()
  const token = config.getProperty('ENQUIRY_TOKEN')
  if (!token || e.parameter.token !== token) return json({ error: 'Unauthorized' })
  const sheet = SpreadsheetApp.openById(config.getProperty('SPREADSHEET_ID')).getSheetByName(
    config.getProperty('SHEET_NAME'),
  )
  if (!sheet) return json({ error: 'Response sheet not found' })
  const values = sheet.getDataRange().getDisplayValues()
  const headers = values.shift()
  return json({ headers: headers, rows: values.filter((row) => row.some((value) => value !== '')) })
}
function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  )
}
