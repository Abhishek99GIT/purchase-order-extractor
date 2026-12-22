@echo off
rem Saves the database and all uploaded photos to data\backups\<date_time>\.
rem The database must be running (start.bat or dev.bat). Copy that folder somewhere safe
rem (USB drive, OneDrive/Google Drive folder) to protect against a broken PC.
setlocal
cd /d "%~dp0"

for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"') do set "STAMP=%%t"
set "DEST=data\backups\%STAMP%"
if not exist "%DEST%" mkdir "%DEST%"

echo Saving the database...
docker compose exec -T db sh -c "pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -Fc -f /tmp/po-backup.dump"
if errorlevel 1 (
  echo Could not save the database. Is the app running? Start it with start.bat and try again.
  exit /b 1
)
docker compose cp db:/tmp/po-backup.dump "%DEST%\database.dump" >nul
if errorlevel 1 (
  echo Could not copy the database backup out of Docker.
  exit /b 1
)
docker compose exec -T db rm -f /tmp/po-backup.dump

echo Copying the photos...
robocopy data\uploads "%DEST%\uploads" /E /NFL /NDL /NJH /NJS /NP >nul
rem robocopy: exit codes below 8 mean success.
if errorlevel 8 (
  echo Could not copy all photos.
  exit /b 1
)

echo Backup saved in %DEST%
exit /b 0
