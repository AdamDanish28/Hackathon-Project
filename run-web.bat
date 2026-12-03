@echo off
REM CampusPulse web app starter (Phase 6A) - Windows CMD wrapper
REM Usage: run-web.bat [port]
setlocal
cd /d "%~dp0"

set PORT=8080
if not "%~1"=="" set PORT=%~1

echo ==^> CampusPulse web app

javac -d out src\campuspulse\Main.java src\campuspulse\CampusPulseApp.java src\campuspulse\Phase3Test.java src\campuspulse\Phase4Test.java src\campuspulse\Phase5_5Test.java src\campuspulse\SeedData.java src\campuspulse\ai\*.java src\campuspulse\exception\*.java src\campuspulse\manager\*.java src\campuspulse\model\*.java src\campuspulse\storage\*.java src\campuspulse\server\*.java
if errorlevel 1 (
    echo Compilation failed - see javac output above.
    pause
    exit /b 1
)

echo ==^> Starting web server on port %PORT% ...
java -cp out campuspulse.server.WebMain %PORT%
pause
