@echo off
rem Gets the latest version of the app from GitHub and restarts it.
rem Your POs and photos (data folder) and settings (.env) are never touched by the update.
rem A backup is made first when the app is running.
setlocal
cd /d "%~dp0"

where git >nul 2>&1
if errorlevel 1 (
  echo Git is not installed, so the app cannot be updated. Install "Git for Windows" and try again.
  exit /b 1
)

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not running. Start it, wait until it says "running", then run update.bat again.
  exit /b 1
)

docker compose ps --status running --services 2>nul | findstr /x db >nul
if not errorlevel 1 (
  echo Making a backup before updating...
  call "%~dp0backup.bat"
  if errorlevel 1 (
    echo The backup failed, so the update was stopped. Nothing was changed.
    exit /b 1
  )
)

echo Getting the latest version...
git pull --ff-only
if errorlevel 1 (
  echo The update could not be downloaded. Check the internet connection and try again. Nothing was changed.
  exit /b 1
)

call "%~dp0start.bat"
