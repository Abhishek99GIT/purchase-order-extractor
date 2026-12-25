@echo off
rem First-time setup on a new PC: checks Docker, creates the settings file, builds and starts the app.
setlocal
cd /d "%~dp0"

docker info >nul 2>&1
if errorlevel 1 (
  echo Docker Desktop is not installed or not running.
  echo Install it from https://www.docker.com/products/docker-desktop/ , start it, then run setup.bat again.
  exit /b 1
)

if not exist .env (
  copy /y .env.example .env >nul
  echo Created the settings file .env.
)

findstr /r /c:"^GEMINI_API_KEY=..*" .env >nul
if errorlevel 1 (
  echo.
  echo Paste the AI key after GEMINI_API_KEY= in the window that opens, save, and close it.
  notepad .env
)
findstr /r /c:"^GEMINI_API_KEY=..*" .env >nul
if errorlevel 1 (
  echo The AI key is still missing in .env. Add it and run setup.bat again.
  exit /b 1
)

if not exist data\uploads mkdir data\uploads
if not exist data\backups mkdir data\backups

rem Keep "Open on phone" up to date by itself when this PC joins another Wi-Fi.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0phone-link.ps1" -Install -Quiet >nul 2>&1

echo Building and starting the app. The first time this takes several minutes...
call "%~dp0start.bat"
