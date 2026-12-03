# CampusPulse web app starter (Phase 6A)
# Compiles the backend + web server if needed and starts it at
# http://localhost:8080. Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\run-web.ps1   [port]
param(
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host "==> CampusPulse web app" -ForegroundColor Cyan

# ---- compile when sources are newer than the compiled classes ----
$sources = Get-ChildItem -Path src\campuspulse -Recurse -Filter *.java
$needBuild = -not (Test-Path "out\campuspulse\server\WebMain.class")
if (-not $needBuild) {
    $newestClass = (Get-ChildItem -Path out -Recurse -Filter *.class |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1).LastWriteTime
    foreach ($src in $sources) {
        if ($src.LastWriteTime -gt $newestClass) { $needBuild = $true; break }
    }
}

if ($needBuild) {
    Write-Host "==> Compiling Java sources..." -ForegroundColor Cyan
    javac -d out src\campuspulse\Main.java src\campuspulse\CampusPulseApp.java `
        src\campuspulse\Phase3Test.java src\campuspulse\Phase4Test.java `
        src\campuspulse\Phase5_5Test.java src\campuspulse\SeedData.java `
        src\campuspulse\ai\*.java src\campuspulse\exception\*.java `
        src\campuspulse\manager\*.java src\campuspulse\model\*.java `
        src\campuspulse\storage\*.java src\campuspulse\server\*.java
    if (-not $?) { throw "Compilation failed - see javac output above." }
    Write-Host "    compiled OK" -ForegroundColor Green
} else {
    Write-Host "==> Classes up to date (skipping compile)" -ForegroundColor DarkGray
}

# ---- start the server (Ctrl+C stops it cleanly) ----
Write-Host "==> Starting web server on port $Port..." -ForegroundColor Cyan
Write-Host ""
java -cp out campuspulse.server.WebMain $Port
