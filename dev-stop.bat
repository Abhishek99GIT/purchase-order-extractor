@echo off
rem Closes the API and web windows started by dev.bat. The database container keeps running.
rem "dev-stop.bat quiet" prints nothing when no dev session is running (used by start/stop.bat).
setlocal
cd /d "%~dp0"

powershell -NoProfile -Command "$p = Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" | Where-Object { $_.CommandLine -like '*PO_ROLE=*' }; if ($p) { foreach ($x in $p) { taskkill /PID $x.ProcessId /T /F | Out-Null }; 'Stopped the dev API and web windows.' } elseif ('%~1' -ne 'quiet') { 'No dev session was running.' }"
exit /b 0
