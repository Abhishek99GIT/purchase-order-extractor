@echo off
rem Stops the PO app: the Docker containers (database, API, web) and any dev.bat windows.
rem Data is kept: the database volume and data\uploads stay as they are.
setlocal
cd /d "%~dp0"

call "%~dp0dev-stop.bat" quiet
echo Stopping the app...
docker compose stop
exit /b 0
