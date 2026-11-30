@echo off
chcp 65001 >nul
title Meowcasso - TEST (simulator)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Nu ai Node.js instalat.
  echo  Intra pe https://nodejs.org, descarca versiunea LTS, instaleaz-o si porneste din nou acest fisier.
  echo.
  start https://nodejs.org
  pause
  exit /b
)
if not exist node_modules (
  echo  Prima pornire: instalez componentele, dureaza 1-2 minute...
  call npm install
)
if not exist .env copy .env.example .env >nul
echo.
echo  Pornesc studioul lui Meowcasso (test, cu oameni inventati)...
echo  Panoul: http://localhost:3001/control    Overlay: http://localhost:3001/overlay
echo.
echo  Panoul se deschide singur in browser cand studioul e gata. NU inchide fereastra asta cat esti live.
echo.
call npm run painter:sim -- --open
pause
