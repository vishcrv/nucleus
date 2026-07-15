@echo off
cd /d "%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0start-dev.ps1"
echo Nucleus is starting in the background.
echo Logs: %~dp0..\dev.log
echo You can close this window - the servers will keep running.
echo Run stop-dev.bat to stop them.
timeout /t 3 >nul
