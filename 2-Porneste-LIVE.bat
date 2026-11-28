@echo off
chcp 65001 >nul
title Vlad.exe - LIVE
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo  Nu ai Node.js instalat. Intra pe https://nodejs.org si instaleaza versiunea LTS.
  start https://nodejs.org
  pause
  exit /b
)
if not exist node_modules call npm install
if not exist .env copy .env.example .env >nul
findstr /r /c:"^TIKTOK_USERNAME=..*" .env >nul
if errorlevel 1 (
  echo.
  echo  Nu ai completat numele contului de TikTok.
  echo  Se deschide fisierul .env: scrie la TIKTOK_USERNAME= numele tau ^(fara @^), salveaza si inchide.
  echo.
  notepad .env
)
echo.
echo  Pornesc Vlad. Nu trebuie sa fii deja live: se conecteaza singur cand apesi Go LIVE in LIVE Studio.
echo  (Mesajele "nu m-am putut conecta... reincerc" sunt normale pana intri live.)
echo.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3000/control"
call npm start
pause
