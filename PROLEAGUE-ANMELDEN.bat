@echo off
cd /d "%~dp0"
echo ProLeague-Anmeldung fuer den Pro-Clubs-Spielplan (nur am PC).
call npx playwright install chromium
if errorlevel 1 (pause & exit /b 1)
call node netlify/proclubs/login.mjs
pause
