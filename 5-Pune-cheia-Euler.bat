@echo off
chcp 65001 >nul
title Vlad.exe - cheia Euler Stream (conexiunea la TikTok)
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
echo.
echo  Cheia Euler Stream ajuta programul sa gaseasca live-ul tau pe TikTok.
echo  1) Intra pe https://www.eulerstream.com  si fa-ti cont gratuit
echo  2) In panoul lor (Dashboard) copiaza cheia API
echo.
start https://www.eulerstream.com
set /p key= Lipeste cheia aici (click dreapta = lipire) si apasa Enter: 
if "%key%"=="" (
  echo  Nu ai lipit nimic. Nu am schimbat nimic.
  pause
  exit /b
)
powershell -NoProfile -Command "$k = $env:key.Trim(); $lines = Get-Content .env; if ($lines -match '^EULER_API_KEY=') { $lines = $lines -replace '^EULER_API_KEY=.*', ('EULER_API_KEY=' + $k) } else { $lines += ('EULER_API_KEY=' + $k) }; Set-Content -Path .env -Value $lines -Encoding UTF8"
echo.
echo  Gata! Cheia Euler e salvata. Porneste din nou Vlad (2-Porneste-LIVE.bat).
pause
