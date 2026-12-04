@echo off
REM CampusPulse seed data helper
REM Can be run from anywhere - paths are relative to this file.
REM Copies sample-data.txt into the three real data files.
REM Safe to re-run any time: it only copies when a data file is MISSING,
REM so existing valid data is never overwritten.
REM project root = parent of the scripts\ folder this file lives in
for %%I in ("%~dp0..") do set "ROOT=%%~fI"
cd /d "%ROOT%"
if not exist "data\users.txt" (
    findstr /R /C:"^STU" /C:"^CLUB" /C:"^SYS" "data\sample-data.txt" > "data\users.txt"
    echo Created data\users.txt
) else (
    echo data\users.txt already exists - left untouched
)
if not exist "data\events.txt" (
    findstr /R /C:"^FREE" /C:"^PAID" /C:"^COMP" "data\sample-data.txt" > "data\events.txt"
    echo Created data\events.txt
) else (
    echo data\events.txt already exists - left untouched
)
if not exist "data\registrations.txt" (
    findstr /R /C:"^R0" "data\sample-data.txt" > "data\registrations.txt"
    echo Created data\registrations.txt
) else (
    echo data\registrations.txt already exists - left untouched
)
echo Done.
pause
