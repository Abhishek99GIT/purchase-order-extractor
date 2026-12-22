@echo off
rem Stops and starts the PO app again in Docker (also picks up code and .env changes).
cd /d "%~dp0"
call "%~dp0stop.bat"
call "%~dp0start.bat"
