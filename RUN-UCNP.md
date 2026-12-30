# UCNP on Windows

Double-click **Start UCNP.cmd**. It checks for an existing UCNP process, otherwise starts the bundled server on 127.0.0.1:5173. Chrome opens the app and private Google Sheet. Keep the terminal open and press Ctrl+C to stop it. If the server is already running, the existing terminal remains the owner.

Choose **Create an account** and use a unique password of at least 12 characters. Use **Save** before leaving the workflow. Email is a sign-in identifier. There is no email verification or password recovery service. Sessions expire after 12 hours or when the server stops.

## Private configuration

Use backend/.env and backend/ucnp-service.local only on the server. Keep a secure backup of both outside the repository. The encryption key UCNP_DATA_KEY is essential for reading saved records. Do not replace it when rotating the Gemini key. Never upload either file or send them in chat.

The UCNP tab in Google Sheets stores encrypted account, profile, progress, workflow and interview records. Do not rename the tab, move rows or edit encrypted cells. The service account needs Editor access only on this sheet. Each account has a separate set of records. The Google account that owns the spreadsheet is separate from UCNP sign-in.

Gemini uses the configured Google AI Studio project. The last AI result is marked as Gemini or Local guidance. Free-tier limits and availability can change. Live jobs come from public Greenhouse employer feeds and need no extra API key. The service caches listings for 15 minutes.

This installation is for one local server process. After frontend changes run npm.cmd run build. Restart the launcher after backend edits. No SQL server is required.
