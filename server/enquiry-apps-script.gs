// Paste into Extensions > Apps Script in the response Sheet.
// Set Script Properties: SPREADSHEET_ID, SHEET_NAME, SHEET_GID, API_KEY.
function doGet(e) {
  const config = PropertiesService.getScriptProperties()
  const key = config.getProperty('API_KEY')
  if (!key || e.parameter.key !== key) return json({ success: false, message: 'Unauthorized' })
  const spreadsheet = SpreadsheetApp.openById(config.getProperty('SPREADSHEET_ID'))
  const sheet = spreadsheet.getSheets().find((item) => item.getSheetId() === Number(config.getProperty('SHEET_GID'))) || spreadsheet.getSheetByName(config.getProperty('SHEET_NAME'))
  if (!sheet) return json({ success: false, message: 'Response sheet not found' })
  const values = sheet.getDataRange().getDisplayValues()
  const headers = values.length ? values[0] : []
  const rows = values.slice(1).filter((row) => row.some((value) => value !== '')).map((row) => row.map((value, index) => isPhotoHeader(headers[index]) ? inlineDriveImage(value) : value))
  return json({ headers, rows })
}
function isPhotoHeader(header) { return /photo|photograph|picture|image/i.test(String(header || '')) }
function inlineDriveImage(value) {
  const match = String(value || '').match(/(?:id=|\/d\/)([\w-]+)/)
  if (!match) return value
  try {
    const file = DriveApp.getFileById(match[1])
    const blob = file.getBlob()
    return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes())
  } catch (error) {
    return value
  }
}
function json(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  )
}
