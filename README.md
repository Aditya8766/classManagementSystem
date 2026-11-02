# Class Management System

Local React + Vite frontend and Express + SQLite backend in one npm workspace.

## Code formatting

Run `npm run format` from the repository root to format the source, styles, tests,
configuration, documentation, and Google Apps Script. Run `npm run format:check`
to check formatting without changing files. Formatting uses two-space indentation,
single quotes, and no JavaScript semicolons. Generated builds, dependencies, local
databases, and environment files are excluded.

```text
class-mgmt-system/
  client/       React UI, existing styles and components
  server/
    src/        config, routes, controllers, services, middleware, utils
    data/       coaching.sqlite (created automatically)
  package.json
```

Requires Node.js 22.12+ (Node 24 LTS recommended) and npm. SQLite is local and free; no account, hosting or Google connection is needed. A native build toolchain may be required if better-sqlite3 cannot download a prebuilt binary.

From the root:

```sh
npm install
npm run dev
```

Open http://localhost:5173. The API runs at http://127.0.0.1:3001/api. On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

Optional: copy `client/.env.example` to `client/.env` and `server/.env.example` to `server/.env`. Restart development servers after changing environment variables. The client uses VITE_API_URL; the server uses PORT, HOST, CORS_ORIGIN (comma-separated origins), and DATABASE_PATH (relative to server/).

Commands: `npm run dev:client`, `npm run dev:server`, `npm run build`, `npm start`, `npm test`, and `npm run lint`. Development runs both processes with labeled output and stops both when one exits. Build output is `client/dist/`. `npm start` runs the API; to view the built client locally use `npm run preview --workspace client` and add its origin (normally http://localhost:4173) to CORS_ORIGIN. The backend does not serve the frontend bundle.

Company, academic-year and added enquiry records live in `server/data/coaching.sqlite` and survive restarts. Selection lives in the URL, is validated against the API on refresh, and redirects to company/year selection when stale. Switching companies removes the year from the URL. Enquiry previews Google Sheet responses and lets you add them locally; the other dashboard modules remain placeholders. Existing earlier demo components are preserved but are not the active entry point.

## Enquiry setup (your Google account for testing)

1. Using your own Google email, create a Google Form with questions for Student name, Parent name, Phone number, Course and any additional answers. In **Responses**, choose **Link to Sheets** and create a response spreadsheet. Google supplies the submission Timestamp (enquiry date). Submit one test response.
2. In the linked Sheet, open **Extensions > Apps Script** and paste `server/enquiry-apps-script.gs`. In Apps Script **Project Settings > Script Properties**, add `SPREADSHEET_ID` (the ID between `/d/` and `/edit` in the Sheet URL), `SHEET_NAME` (the exact response tab name, often `Form Responses 1`), and `ENQUIRY_TOKEN` (a long random secret you choose).
3. Choose **Deploy > New deployment > Web app**, execute as **Me**, access **Anyone**, and authorize with the account owning the Sheet. The script checks your token before reading any responses. Copy the deployed `/exec` URL. After script changes, update the deployment to a new version. See [Google's web app deployment instructions](https://developers.google.com/apps-script/guides/web).
4. Set this in `server/.env`, keeping the real URL and token out of frontend variables and version control:

   ```dotenv
   ENQUIRY_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec?token=YOUR_URL_ENCODED_SECRET
   ```

5. Restart the backend (`npm run dev:server`, or restart `npm run dev`). Select a company and academic year, then **Enquiry**. Use **Refresh** after another Form submission. The server follows Google's response redirect and times out after 15 seconds. Loading, no responses, configuration and upstream errors are shown in the preview.

This initial integration uses one configured test Sheet across all workspaces; it does not infer company/year membership from answers. All column headings and answers are displayed as submitted, including additional questions. Click **Add enquiry** to save a response under the selected academic year. Added responses remain visible with a muted style and a disabled **Already added** button, including in other workspaces. New responses remain enabled after Refresh. The database prevents duplicate additions and remembers the state across restarts. No Google password or Gmail integration is needed. Your account/Form are configured by you in Google; no real account or endpoint is supplied in this repository.

Response identity uses the deployment URL (excluding the token), submitted answers and an occurrence counter for identical responses. Sorting rows or rotating the token preserves status. Editing submitted answers or changing the deployment URL creates a new identity. Previously previewed responses were not saved locally; they initially remain available to add. No Apps Script changes are required. `POST /api/companies/:companyId/years/:yearId/enquiries` accepts `{ "id": "response ID from preview" }` and verifies the response against Google before saving.

## Delete All Local Data

Open **Settings** in the header, choose **Delete All Local Data**, type `DELETE`, then confirm. The backend requires explicit confirmation and deletes all current application tables (enquiries, academic years and companies) in one SQLite transaction. The UI clears its workspace state after success. Google Form/Sheet responses and server configuration are unaffected. After clearing local data, Google responses become available to add again. This action cannot be undone; testing uses temporary databases and does not clear your real data.

Additional endpoints: `GET /api/enquiries` (no-store preview) and `DELETE /api/local-data` with `{ "confirmation": "DELETE ALL LOCAL DATA" }`. This local application has no authentication; keep its API bound to the default loopback host.

Company names are unique without regard to case and after whitespace normalization. Gmail addresses are validated; case and dotted Gmail aliases cannot bypass uniqueness. Academic years are numeric start years (1900–9998), unique per company. Different companies can use the same year. All writes are validated on the backend and use parameterized SQL. Deleting a company intentionally cascades to its academic years in one atomic SQLite operation; the UI requires confirmation with an explicit warning. There are no passwords or tokens.

API responses use `{ success: true, data }` or `{ success: false, error: { message } }`. Endpoints:

- `GET /api/health`
- `GET, POST /api/companies`
- `GET, PUT, DELETE /api/companies/:id`
- `GET, POST /api/companies/:companyId/years`
- `GET, PUT, DELETE /api/companies/:companyId/years/:id`

Company request bodies contain `name` and `gmail`; year bodies contain integer `start`. Creates return 201, validation errors 400, missing records 404, and duplicates 409. Year IDs are always checked against their company.

For a backup, stop the backend cleanly, then copy the database and any remaining `-wal`/`-shm` sidecars together. Restore while the backend is stopped. Never remove the database to troubleshoot startup. SQLite requires persistent writable storage if this application is deployed elsewhere.

If the UI cannot connect, check `/api/health`, the API URL, and matching CORS origin. A port conflict requires stopping the other process or changing PORT and VITE_API_URL together. If SQLite fails to open, check that server/data is writable. Dependencies are installed from the root; do not maintain separate workspace lockfiles.

`npm test` runs real HTTP CRUD tests using a temporary SQLite file, including duplicate validation, company isolation, restart persistence, and cascade deletion, plus the existing frontend rules tests. Browser UI interactions require a separate manual check.
"# classManagementSystem"

# Attendance

The Attendance section uses students in Admissions for the selected company and academic year. Upload up to five PNG/JPEG/WebP images or PDFs (10 MB total), click **Extract names and attendance**, review the recognized rows, then confirm the register. Red crosses, strike-throughs, arrows and scribbles mean absent; readable names without a red mark mean present. Phone screenshot borders are cropped automatically. You can test extraction even before adding admissions; saving attendance requires matching the results to admitted students. Unmatched or ambiguous names require manual review; missing students are never automatically marked absent. You can also enter all marks manually. Each date must include every student admitted on or before that date. Only confirmed days count toward totals. Concurrent edits are rejected rather than overwriting another admin's confirmation.

**No API key is required.** Without `OPENAI_API_KEY`, recognition runs locally in the browser using Tesseract.js and PDF.js. First use needs internet to download the English OCR worker and language data; the uploaded document is processed on your device. PDFs are limited to 20 pages per file. PDF text is read directly where available, and scanned pages use OCR. Red ink and spreadsheet borders are removed from the OCR copy while the original colour image determines attendance. The result shows detected marks, confidence, and source file/page. Names obscured by thick opaque strokes may be unreadable and require manual matching, even when the red mark clearly identifies the row as absent.

Optionally set `OPENAI_API_KEY` in `server/.env` to use server-side recognition instead, with `ATTENDANCE_OCR_MODEL` (default `gpt-4.1-mini`). In that mode uploads are sent to OpenAI only when extraction is clicked and are not stored in the local database. The integration uses [OpenAI file inputs](https://developers.openai.com/api/docs/guides/file-inputs) and [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs). No real OpenAI calls are made by the tests.

Click a student's name for their attendance since admission, printing, CSV export, or queuing an individual summary. The monthly sheet is generated from confirmed entries. Existing admissions use their original import date as the initial admission date; new admissions use the date they are confirmed in Admissions (Asia/Kolkata).

For messaging, configure `ATTENDANCE_MESSAGE_URL` to your SMS/WhatsApp/email adapter and optionally `ATTENDANCE_MESSAGE_TOKEN`. The server POSTs JSON with `id`, `kind` (`welcome`, `weekly`, `monthly`, `report`), `studentId`, `yearId`, `recipient`, `name`, `text`, `totals` (`total`, `present`, `absent`), and the period fields `from` and `to`. The adapter must return HTTP 2xx only after accepting the message and deduplicate using the `Idempotency-Key` header (the stable message ID). Failed requests retry every minute. An optional bearer token is sent in the Authorization header. Messages stay queued when no provider is configured; provider acceptance is shown as sent, not proof of handset delivery.

On confirmation, select the send-messages checkbox to queue a one-time welcome and this week's totals through the selected date for each eligible admitted student. Corrections create a new revision and may send an updated weekly summary when selected. Monthly summaries for completed months queue once per student automatically, including missed months on restart. Keep `npm start` running for automatic monthly generation and delivery. Students moved to Promotional List are excluded from delivery. Deleting them permanently clears their saved details, attendance, and queued messages; an anonymous import marker prevents reimporting the same Google response. The original Google response is unchanged.
