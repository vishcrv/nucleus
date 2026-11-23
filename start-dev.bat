@echo off
cd /d "%~dp0"
call npm run stop >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0start-dev.ps1"
echo Starting Nucleus...
echo Logs: %~dp0dev.log
for /l %%i in (1,1,60) do (
  curl.exe -sf -o NUL http://nucleus.local/ && curl.exe -sf -o NUL http://api.nucleus.local/health && goto ready
  ping -n 2 127.0.0.1 >nul
)
echo Timed out waiting for Nucleus. Check dev.log.
pause
exit /b 1
:ready
echo Ready. Opening Nucleus - you can close this window.
echo Run stop-dev.bat to stop the servers.
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app=http://nucleus.local --window-size=1400,900
