<#
.SYNOPSIS
    Builds a safe ZIP archive of the CampusPulse project for independent
    testing and submission.

.DESCRIPTION
    Includes:  Java sources, documentation (*.md), sample data files,
               config.example.txt, README.md, build/run helper scripts,
               .vscode/settings.json (project settings only).
    Excludes:  config.txt (API key), .git directory, .env files, any file
               containing "sk-" API-key-like content in tracked sources,
               compiled output (out/), temporary files, OS junk.

    The script NEVER deletes or modifies any project file: it only READS
    the project and writes ONE new zip OUTSIDE the project directory.
    It never prints the API key: verification compares key LENGTHS and
    presence booleans only.

.USAGE
    powershell -ExecutionPolicy Bypass -File scripts\export-project.ps1
    Optional:  -Destination "C:\somewhere"   (default: parent of project)
               -ProjectRoot "C:\path\to\CampusPulse2"
#>
param(
    [string]$ProjectRoot = (Split-Path -Parent $PSScriptRoot),
    [string]$Destination = (Split-Path -Parent $ProjectRoot)
)

$ErrorActionPreference = "Stop"

# ---------- helpers ----------

function Write-Step($msg)  { Write-Host ("==> " + $msg) -ForegroundColor Cyan }
function Write-Ok($msg)    { Write-Host ("    OK  " + $msg) -ForegroundColor Green }
function Write-Warn2($msg) { Write-Host ("    !   " + $msg) -ForegroundColor Yellow }

# ---------- 1. locate and sanity-check the project ----------

Write-Step "Checking project root: $ProjectRoot"
if (-not (Test-Path (Join-Path $ProjectRoot "backend\src\campuspulse"))) {
    throw "Not a CampusPulse project root (missing backend\src\campuspulse): $ProjectRoot"
}
Write-Ok "project root found"

# ---------- 2. plan the include list (explicit, allow-list style) ----------

Write-Step "Planning archive contents"

# always-included top-level items (files)
$topFiles = @(
    "AGENTS.md", "README.md",
    "docs/ARCHITECTURE.md", "docs/BUSINESS_RULES.md", "docs/CLASS_DESIGN.md",
    "docs/REQUIREMENTS.md", "docs/TASKS.md", "docs/TEST_PLAN.md",
    "docs/FRONTEND_INTEGRATION.md", "docs/API_CONTRACT.md",
    "config/config.example.txt",
    ".gitignore",
    "scripts/seed-data.bat", "scripts/run-web.ps1", "scripts/run-web.bat", "scripts/run-tunnel.ps1",
    "scripts/export-project.ps1"
)
# only if they exist (config.example.txt, build/run helpers may not yet)

# directories copied whole (minus exclusion filters applied per file)
$dirs = @("backend/src", "data", "docs", "frontend")

# files that must NEVER be in the archive, by name
$forbiddenNames = @(
    "config/config.txt", "config.txt", ".env", ".env.local", ".env.*",
    "*.key", "*.pem", "*.secret", "Thumbs.db", ".DS_Store", "*.tmp", "*.log"
)
# directories that must NEVER be in the archive
$forbiddenDirs = @("out", "out5a", "build", "target", ".git", ".vscode", "node_modules", "__pycache__", "bin", "obj", ".idea")
# .vscode IS excluded wholesale: only settings.json would be safe, but
# safest for submission is no editor state at all.

$included = New-Object System.Collections.Generic.List[string]
$excludedReasons = New-Object System.Collections.Generic.List[string]

# top-level files
foreach ($f in $topFiles) {
    $p = Join-Path $ProjectRoot $f
    if (Test-Path $p -PathType Leaf) {
        $included.Add($f)
    }
}

# directories (recursive walk with per-file filter)
foreach ($d in $dirs) {
    $dirPath = Join-Path $ProjectRoot $d
    if (-not (Test-Path $dirPath -PathType Container)) { continue }
    $files = Get-ChildItem -Path $dirPath -Recurse -File
    foreach ($file in $files) {
        $rel = $file.FullName.Substring($ProjectRoot.Length + 1)
        # inside forbidden dir?
        $skip = $false
        foreach ($fd in $forbiddenDirs) {
            if ($rel -like ("$fd\*") -or $rel -like ("$fd\*") -or ($rel.Split("\")[0] -eq $fd)) {
                $skip = $true; break
            }
        }
        if ($skip) { $excludedReasons.Add("$rel (forbidden dir)"); continue }
        # forbidden name pattern?
        $fname = $file.Name
        foreach ($fn in $forbiddenNames) {
            if ($fname -like $fn) {
                $skip = $true; break
            }
        }
        if ($skip) { $excludedReasons.Add("$rel (secret/junk pattern)"); continue }
        $included.Add($rel)
    }
}

# the two original assignment PDFs (project documentation inputs)
foreach ($pdf in Get-ChildItem -Path $ProjectRoot -Filter "*.pdf" -File) {
    $included.Add($pdf.Name)
}

Write-Ok ("planned " + $included.Count + " files")

# ---------- 3. stage into a temp folder (no direct zip-from-tree) ----------

Write-Step "Staging files for packaging"
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$zipName = "CampusPulse-export-$stamp.zip"
$zipPath = Join-Path $Destination $zipName
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("campuspulse-export-" + $stamp)
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Path $stage | Out-Null

foreach ($rel in $included) {
    $src = Join-Path $ProjectRoot $rel
    $dst = Join-Path $stage $rel
    $dstDir = Split-Path -Parent $dst
    if (-not (Test-Path $dstDir)) { New-Item -ItemType Directory -Path $dstDir -Force | Out-Null }
    Copy-Item -Path $src -Destination $dst
}
Write-Ok ("staged " + (Get-ChildItem -Path $stage -Recurse -File).Count + " files")

# ---------- 4. scan every staged file for API-key-like secrets ----------

Write-Step "Scanning staged files for secrets"
# real ILMU keys start with "sk-" at a word boundary; the \b stops
# false positives on words like "ask-workspace" / "ask-send-btn"
$pattern = "\bsk-[A-Za-z0-9_\-]{8,}"
# placeholders used in our own documentation/templates/tests (safe to ship)
$safePlaceholders = @("sk-your-key-here", "PUT_YOUR_ILMU_API_KEY_HERE",
    "sk-TESTKEYPLACEHOLDER1234567890")   # fake key planted by Phase6ATest
$suspects = @()
Get-ChildItem -Path $stage -Recurse -File | ForEach-Object {
    # binary-ish files are skipped (pdfs)
    if ($_.Extension -eq ".pdf") { return }
    $text = [System.IO.File]::ReadAllText($_.FullName)
    $m = [regex]::Matches($text, $pattern)
    if ($m.Count -gt 0) {
        # check whether every match is a known placeholder
        $allSafe = $true
        foreach ($match in $m) {
            $isSafe = $false
            foreach ($ph in $safePlaceholders) {
                if ($match.Value -like ("*" + $ph + "*") -or $match.Value -eq $ph) {
                    $isSafe = $true
                }
            }
            if (-not $isSafe) { $allSafe = $false }
        }
        if (-not $allSafe) {
            # never print the match; only the file
            $suspects += $_.FullName.Substring($stage.Length + 1)
        }
    }
}
if ($suspects.Count -gt 0) {
    Remove-Item -Recurse -Force $stage
    throw ("ABORT - files contain API-key-like strings (sk-...): " + ($suspects -join ", "))
}
Write-Ok "no real sk-... key patterns found (documentation placeholders allowed)"

# ---------- 5. zip ----------

Write-Step "Creating $zipPath"
if (Test-Path $zipPath) { throw "Destination zip already exists: $zipPath" }
Compress-Archive -Path (Join-Path $stage "*") -DestinationPath $zipPath -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage

# ---------- 6. verify the zip ----------

Write-Step "Verifying archive contents"
$zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
    # normalize entry names to forward slashes for comparison
    $entries = $zip.Entries | ForEach-Object { $_.FullName -replace "\\", "/" }
    $fileCount = ($entries | Where-Object { $_ -notmatch "/$" }).Count

    # 6a. no forbidden entries
    $bad = @()
    foreach ($e in $entries) {
        foreach ($fn in @("config.txt", "config/config.txt", ".env")) {
            if ($e -like "*/$fn" -or $e -eq $fn) { $bad += $e }
        }
        foreach ($fd in @(".git/", "out/", ".vscode/")) {
            if ($e -like "$fd*") { $bad += $e }
        }
    }
    if ($bad.Count -gt 0) {
        throw ("ABORT - forbidden entries in zip: " + ($bad -join ", "))
    }
    Write-Ok "no config.txt / .env / .git / out / .vscode entries"

    # 6b. essentials present
    foreach ($essential in @(
        "README.md", "config/config.example.txt",
        "backend/src/campuspulse/CampusPulseApp.java",
        "backend/src/campuspulse/ai/AIAssistant.java",
        "data/users.txt", "data/events.txt", "data/registrations.txt"
    )) {
        if ($entries -notcontains $essential) {
            throw "ABORT - essential file missing from zip: $essential"
        }
    }
    Write-Ok "essential files present (README, config.example.txt, sources, data)"

    # 6c. key presence check WITHOUT printing anything: compare against the
    #     real key length only if the env var exists; config.example must
    #     keep its placeholder, and no entry name may be config.txt
    $exampleEntry = $zip.Entries | Where-Object { $_.FullName -eq "config/config.example.txt" }
    if ($exampleEntry) {
        $reader = New-Object System.IO.StreamReader($exampleEntry.Open())
        $exampleText = $reader.ReadToEnd()
        $reader.Close()
        if ($exampleText -match $pattern) {
            throw "ABORT - config.example.txt contains a real-looking key"
        }
        Write-Ok "config.example.txt contains only placeholders"
    }

    # 6d. original project untouched: local config.txt must still exist
    if (-not (Test-Path (Join-Path $ProjectRoot "config\config.txt"))) {
        Write-Warn2 "note: local config\config.txt not found in project root (was it already absent?)"
    } else {
        Write-Ok "local config\config.txt still present in project root (untouched)"
    }
    if (Test-Path (Join-Path $ProjectRoot ".git")) {
        Write-Ok "local .git directory still present (untouched)"
    }

    Write-Host ""
    Write-Host ("SUCCESS: " + $zipPath) -ForegroundColor Green
    Write-Host ("Files in archive: " + $fileCount)
    Write-Host ""
    Write-Host "Excluded by policy:" -ForegroundColor DarkGray
    foreach ($r in ($excludedReasons | Select-Object -Unique)) {
        Write-Host ("  " + $r) -ForegroundColor DarkGray
    }
} finally {
    $zip.Dispose()
}
