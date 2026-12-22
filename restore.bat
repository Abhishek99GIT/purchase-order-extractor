@echo off
rem Restores a backup made by backup.bat. REPLACES all current data (POs and photos).
rem Usage: restore.bat 2026-12-21_1030     (a folder name inside data\backups)
setlocal
cd /d "%~dp0"

set "NAME=%~1"
if "%NAME%"=="" (
  echo Backups available:
  dir /b /ad data\backups 2>nul
  set /p "NAME=Type the backup name to restore: "
)
set "SRC=data\backups\%NAME%"
if not exist "%SRC%\database.dump" (
  echo No backup found in %SRC%
  exit /b 1
)

echo.
echo This REPLACES all current purchase orders and photos with the backup from %NAME%.
set /p "OK=Type YES to continue: "
if /i not "%OK%"=="YES" (
  echo Cancelled. Nothing was changed.
  exit /b 1
)

rem Stop everything that writes to the database, keep the database itself running.
call "%~dp0dev-stop.bat" quiet
docker compose stop api web >nul 2>&1
docker compose up -d --wait db
if errorlevel 1 (
  echo The database did not start. Is Docker Desktop running?
  exit /b 1
)

echo Restoring the database...
docker compose cp "%SRC%\database.dump" db:/tmp/po-restore.dump >nul
docker compose exec -T db sh -c "pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --no-owner --single-transaction /tmp/po-restore.dump"
if errorlevel 1 (
  echo The database restore failed. Your data was not changed.
  docker compose exec -T db rm -f /tmp/po-restore.dump
  exit /b 1
)
docker compose exec -T db rm -f /tmp/po-restore.dump

echo Restoring the photos...
if not exist data\uploads mkdir data\uploads
robocopy "%SRC%\uploads" data\uploads /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo Could not restore all photos.
  exit /b 1
)

echo Restore finished. Starting the app...
call "%~dp0start.bat"
