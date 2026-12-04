<#
.SYNOPSIS
    Exposes the local CampusPulse web app to the internet through a
    free Cloudflare Tunnel (or ngrok as a fallback).

.DESCRIPTION
    Prerequisite: the app is already running via run-web.ps1
    (http://localhost:8080 by default).

    Cloudflare quick tunnels (no account, no signup):
        cloudflared tunnel --url http://localhost:8080
    print a public https://*.trycloudflare.com URL. The URL is random
    and changes every run; it ONLY works while this script runs.
    Traffic is terminated at Cloudflare (HTTPS in the browser) and
    forwarded to the local Java server over plain HTTP.

    If cloudflared is not installed, the script offers to download the
    official Windows binary into .tools\cloudflared\ (project-local,
    git-ignored) so no global install is needed. It can also fall back
    to ngrok if that is already installed.

    SECURITY NOTES (read before sharing the URL):
    - Anyone with the URL can use the app, including the public demo
      logins (S001/student123, A001/admin123, ...) and the Create
      Account tab. Only share the link with people you trust.
    - The Java server only serves files inside frontend\ (traversal
      protected) - config.txt, data\ and src\ are never reachable.
    - Set-Cookie carries the Secure flag when the request arrived via
      HTTPS, so session cookies never travel over plain HTTP.
    - Stopping: press Ctrl+C in this window (or close it). The tunnel
      dies with the process; the local web app keeps running.

.USAGE
    powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1
    Optional:  -Port 8090      (match run-web.ps1's port)
                -Provider ngrok (use ngrok instead of cloudflared)
#>
param(
    [int]$Port = 8080,
    [ValidateSet("cloudflared", "ngrok")]
    [string]$Provider = "cloudflared"
)

$ErrorActionPreference = "Stop"

# project root = parent of the scripts\ folder this file lives in
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# ---------- 1. check that the local app is actually running ----------

Write-Host "==> CampusPulse tunnel starter" -ForegroundColor Cyan

$localUrl = "http://127.0.0.1:$Port/"
try {
    $health = Invoke-WebRequest -Uri ($localUrl + "api/health") -UseBasicParsing -TimeoutSec 5
    Write-Host "    local app is running ($($health.StatusCode) from /api/health)" -ForegroundColor Green
} catch {
    throw "No CampusPulse server found at $localUrl - start it first with: powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1 $Port"
}

# ---------- 2. locate (or offer to fetch) the tunnel client ----------

function Find-Cloudflared {
    # on PATH?
    $cmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    # project-local copy?
    $local = Join-Path $root ".tools\cloudflared\cloudflared.exe"
    if (Test-Path $local) { return $local }
    return $null
}

function Get-Cloudflared {
    $existing = Find-Cloudflared
    if ($existing) { return $existing }

    Write-Host ""
    Write-Host "cloudflared is not installed." -ForegroundColor Yellow
    $answer = Read-Host "Download the official Windows binary into .tools\cloudflared\ now? [y/N]"
    if ($answer -notmatch '^[Yy]') {
        Write-Host ""
        Write-Host "Install it yourself (any ONE of these) and re-run this script:" -ForegroundColor Yellow
        Write-Host "  winget install --id Cloudflare.cloudflared"
        Write-Host "  scoop install cloudflared"
        Write-Host "  choco install cloudflared"
        Write-Host "  or download the exe from https://github.com/cloudflare/cloudflared/releases"
        exit 1
    }

    $dir = Join-Path $root ".tools\cloudflared"
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $dest = Join-Path $dir "cloudflared.exe"
    # official stable Windows amd64 binary from the cloudflared releases
    $url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
    Write-Host "    downloading cloudflared (about 35 MB)..." -ForegroundColor Cyan
    try {
        Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
    } catch {
        throw "Download failed: $($_.Exception.Message). Install cloudflared manually (see options above)."
    }
    if (-not (Test-Path $dest)) { throw "cloudflared download failed silently" }
    Write-Host "    saved to .tools\cloudflared\cloudflared.exe" -ForegroundColor Green
    return $dest
}

$ngrok = Get-Command ngrok -ErrorAction SilentlyContinue

if ($Provider -eq "ngrok") {
    if (-not $ngrok) {
        throw "ngrok was requested but is not on PATH. Install it from https://ngrok.com/download (free account needed) or re-run without -Provider."
    }
} else {
    # cloudflared requested: fall back to ngrok only if cloudflared
    # cannot be obtained at all
    $script:cloudflared = Find-Cloudflared
}

# ---------- 3. start the tunnel ----------

Write-Host ""
Write-Host "==> Starting tunnel (Ctrl+C in this window stops it safely)..." -ForegroundColor Cyan
Write-Host "    The public URL appears in the output below and changes every run." -ForegroundColor DarkGray
Write-Host ""

if ($Provider -eq "ngrok" -or ($Provider -eq "cloudflared" -and -not $script:cloudflared -and $ngrok)) {
    if ($Provider -eq "cloudflared") {
        Write-Host "cloudflared unavailable - falling back to ngrok." -ForegroundColor Yellow
    }
    Write-Host "ngrok: after it starts, open the URL it prints (https://...ngrok.app)." -ForegroundColor DarkGray
    Write-Host "ngrok: free accounts show a warning page before your app - click 'Visit Site'." -ForegroundColor DarkGray
    Write-Host ""
    & $ngrok.Source http $Port
    exit $LASTEXITCODE
}

# cloudflared quick tunnel: no account, random https URL
$cf = $script:cloudflared
if (-not $cf) { $cf = Get-Cloudflared }
& $cf tunnel --url $localUrl
exit $LASTEXITCODE


