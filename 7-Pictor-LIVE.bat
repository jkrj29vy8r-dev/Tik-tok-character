@echo off
chcp 65001 >nul
title Meowcasso - LIVE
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
echo  Pornesc Meowcasso. Se conecteaza singur cand intri live (cel mai sigur: cu TikFinity pornit).
echo  In OBS / LIVE Studio: sursa Browser -> http://localhost:3001/overlay , 1080 x 1920
echo.
echo  Panoul se deschide singur in browser cand studioul e gata. NU inchide fereastra asta cat esti live.
echo.
call npm run painter -- --open
pause
