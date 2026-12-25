@echo off
rem Saves the app's messages from the last 2 days to a text file (data\logs) and opens that folder,
rem so the file can be sent to whoever helps with the app. Contains no photos and no AI key.
setlocal
cd /d "%~dp0"

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not running. Start it, then run logs.bat again.
  pause
  exit /b 1
)

for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HH-mm"') do set STAMP=%%t
if not exist data\logs mkdir data\logs
set FILE=data\logs\logs-%STAMP%.txt

echo Saving the app's messages to %FILE% ...
(
  echo === App status ===
  docker compose ps
  echo.
  echo === Phone link ===
  if exist data\network\phone.json type data\network\phone.json
  echo.
  echo === Messages, last 48 hours ===
  docker compose logs --no-color --timestamps --since 48h db api web
) > "%FILE%" 2>&1

echo Done. Send this file: %FILE%
explorer /select,"%~dp0%FILE%"
exit /b 0
