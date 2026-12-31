@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node is not installed. Open pehra-prototype.html instead. & pause & exit /b)
start "" http://localhost:4100
node server.js
pause
