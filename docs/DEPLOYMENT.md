# Deployment / Running CampusPulse

This document explains how to run CampusPulse locally and how to expose it
temporarily to the internet with Cloudflare Tunnel or ngrok. (Equivalent
guidance also lives in README.md; this file is the detailed version.)

## 1. Prerequisites

- **Java 25+** on PATH (`java -version` to check).
- Windows (the helper scripts are `.ps1` / `.bat`); the Java backend itself
  is plain Java and runs anywhere.
- No other process listening on port 8080 (or pass a different port).

## 2. Local execution

From the project root (Windows PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1          # port 8080
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1 8090     # custom port
```

From CMD:

```bat
scripts\run-web.bat          [port]
```

Both scripts:

1. Locate the project root themselves (`$PSScriptRoot` / `%~dp0`), so they
   can also be launched from any other working directory.
2. Compile the Java sources from `backend\src\` into `out\` **only when a
   source file is newer than the compiled classes**.
3. Start the web server, which loads `data\*.txt`, reads
   `config\config.txt` (for the AI key, if present) and serves the frontend
   at http://127.0.0.1:8080.

Stop the server with **Ctrl+C** in that window. Data is written to the text
files after every change, so nothing is lost.

Manual equivalent (what the script does for you):

```powershell
javac -d out backend\src\campuspulse\Main.java backend\src\campuspulse\CampusPulseApp.java backend\src\campuspulse\Phase3Test.java backend\src\campuspulse\Phase4Test.java backend\src\campuspulse\Phase5_5Test.java backend\src\campuspulse\SeedData.java backend\src\campuspulse\ai\*.java backend\src\campuspulse\exception\*.java backend\src\campuspulse\manager\*.java backend\src\campuspulse\model\*.java backend\src\campuspulse\storage\*.java backend\src\campuspulse\server\*.java
java -cp out campuspulse.server.WebMain 8080
```

## 3. First-run data (optional)

If the `data\` files are missing, create the demo dataset:

- `scripts\seed-data.bat` (only writes files that do not exist yet), or
- `java -cp out campuspulse.SeedData` (same never-overwrite rule).

## 4. Configuration (AI)

- Copy `config\config.example.txt` → `config\config.txt`, put your ILMU
  API key in `apiKey=...`.
- Or set environment variables `ILMU_API_KEY` / `ILMU_MODEL`.
- Env vars win over the file; no key configured → AI features fall back to
  the offline keyword mode and the app keeps working.

## 5. Public URL via Cloudflare Tunnel (temporary demo sharing)

With the local app running, in a **second** terminal:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1            # cloudflared
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1 -Port 8090 # custom port
```

The script:

1. Verifies the local app answers `/api/health` (fails fast with a clear
   message if not).
2. Finds `cloudflared` on PATH or in `.tools\cloudflared\`, or offers to
   download the official Windows binary there (project-local, git-ignored).
3. Starts a free quick tunnel and prints a random
   `https://*.trycloudflare.com` URL that works while the tunnel runs.

Stop the tunnel with **Ctrl+C** in the tunnel window; the local app keeps
running. The URL changes on every tunnel start — that is expected.

### ngrok alternative

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1 -Provider ngrok
```

Requires an ngrok account and authtoken. Free-tier visitors see an ngrok
interstitial page first.

## 6. Why the app is safe to expose

- The Java server serves **only** files inside `frontend\` (path traversal
  blocked): `config\config.txt`, `data\*.txt` and `backend\src\` are never
  reachable over the tunnel.
- The frontend uses only relative URLs (`/api/...`) — no hardcoded
  localhost addresses — so it works unchanged through the public HTTPS URL.
- Session cookies are HttpOnly + SameSite=Strict and get the `Secure` flag
  automatically when the request arrived via HTTPS.
- All CSS/JS/fonts/icons are self-hosted under `frontend\assets\`; no CDN
  needed.

## 7. Submission export

```powershell
powershell -ExecutionPolicy Bypass -File scripts\export-project.ps1
# optional: -Destination "C:\somewhere"   (default: parent of the project)
```

Builds a sanitized ZIP (sources, docs, sample data, config.example.txt,
scripts) while excluding `config/config.txt`, `.git`, `out\`, `.tools\` and
scanning every staged file for API-key-like strings before zipping.

## 8. Future cloud migration (not done in this task)

The architecture stays local-first: Java HTTP server + static frontend +
text files. Because the frontend already speaks only relative `/api/...`
paths, a later migration (e.g. static frontend on Vercel + Java host
elsewhere) only needs the API base URL to become configurable. No such
migration was performed.
