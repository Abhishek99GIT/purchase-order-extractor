@echo off
rem Starts the whole PO app in Docker (database, API, web) and opens it in the browser.
rem Needs Docker Desktop running and a .env file (run setup.bat the first time).
rem After a code update it rebuilds the app first; that can take a few minutes.
setlocal
cd /d "%~dp0"

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not running. Start it, wait until it says "running", then run start.bat again.
  exit /b 1
)

if not exist .env (
  echo The settings file .env is missing. Run setup.bat first.
  exit /b 1
)
findstr /r /c:"^GEMINI_API_KEY=..*" .env >nul
if errorlevel 1 (
  echo The AI key is missing in .env: the line GEMINI_API_KEY= has no value. Run setup.bat or add it to .env.
  exit /b 1
)

rem A development session (dev.bat) uses the same ports: close it first.
call "%~dp0dev-stop.bat" quiet

rem Note the Wi-Fi name and address for "Open on phone" in the app.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0phone-link.ps1" -Quiet >nul 2>&1

echo Starting the app (building it first if anything changed)...
docker compose up -d --build --wait
if errorlevel 1 (
  echo The app did not start. See the messages above, or run logs.bat and send the file it saves
  exit /b 1
)

echo App is running: http://127.0.0.1:3000
echo To open it on a phone, run phone-link.bat or click "Open on phone" in the app.
start "" http://127.0.0.1:3000
exit /b 0
