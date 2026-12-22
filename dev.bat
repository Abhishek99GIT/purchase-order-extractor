@echo off
rem DEVELOPMENT: runs the API and the web dev server directly on this PC (code changes show up
rem without rebuilding Docker images). Only the database runs in Docker. Stop with dev-stop.bat.
rem For normal use run start.bat instead.
setlocal
cd /d "%~dp0"

powershell -NoProfile -Command "if (Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" | Where-Object { $_.CommandLine -like '*PO_ROLE=*' }) { exit 1 }"
if errorlevel 1 (
  echo A dev session is already running. Run dev-stop.bat first.
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not running. Start it, wait until it says "running", then run dev.bat again.
  exit /b 1
)

rem The Docker app uses the same port 3000 and its own worker: stop it, keep the database.
docker compose stop api web >nul 2>&1

echo Starting database...
docker compose --env-file .env up -d --wait db
if errorlevel 1 (
  echo Database failed to start. See the messages above.
  exit /b 1
)

echo Starting API and web dev windows...
start "PO API (dev)" cmd /k "set PO_ROLE=api&& npm run api"
start "PO Web (dev)" cmd /k "set PO_ROLE=web&& npm run web:dev"

echo Waiting for http://127.0.0.1:3000 (the first page compile is slow on this PC)...
set /a tries=0
:wait
set /a tries+=1
curl -s -o nul --max-time 120 http://127.0.0.1:3000
if not errorlevel 1 goto ready
if %tries% geq 150 (
  echo The web UI did not answer yet. Check the "PO Web ^(dev^)" window for errors.
  exit /b 1
)
ping -n 3 127.0.0.1 >nul
goto wait

:ready
echo Dev app is running: http://127.0.0.1:3000
start "" http://127.0.0.1:3000
exit /b 0
