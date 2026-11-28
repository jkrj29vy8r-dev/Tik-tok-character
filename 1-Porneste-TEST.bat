@echo off
chcp 65001 >nul
title Vlad.exe - TEST (simulator)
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
echo  Deschid panoul de control in browser...
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000/control"
call npm run sim
pause
