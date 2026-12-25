@echo off
rem Shows the Wi-Fi name and the link to open the app on a phone, and updates "Open on phone" in the app.
rem   phone-link.bat          show the phone link (offers to turn phone access on if it is off)
rem   phone-link.bat install  also keep it up to date by itself when this PC joins another Wi-Fi
setlocal
cd /d "%~dp0"
if /i "%~1"=="install" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0phone-link.ps1" -Install
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0phone-link.ps1"
)
if "%errorlevel%"=="10" call "%~dp0restart.bat"
if /i not "%~2"=="nopause" pause
