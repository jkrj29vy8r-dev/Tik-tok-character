@echo off
chcp 65001 >nul
title Vlad.exe - cheia AI
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
echo.
echo  Cheia Anthropic se ia de pe https://console.anthropic.com  (API Keys - Create Key)
echo  Arata asa: sk-ant-...   NU o arata nimanui si nu o pune pe live.
echo.
set /p key= Lipeste cheia aici (click dreapta = lipire) si apasa Enter: 
if "%key%"=="" (
  echo  Nu ai lipit nimic. Nu am schimbat nimic.
  pause
  exit /b
)
powershell -NoProfile -Command "$k = $env:key.Trim(); $lines = Get-Content .env; if ($lines -match '^ANTHROPIC_API_KEY=') { $lines = $lines -replace '^ANTHROPIC_API_KEY=.*', ('ANTHROPIC_API_KEY=' + $k) } else { $lines += ('ANTHROPIC_API_KEY=' + $k) }; Set-Content -Path .env -Value $lines -Encoding UTF8"
echo.
echo  Gata! Cheia e salvata. Porneste din nou Vlad (2-Porneste-LIVE.bat).
echo  In panou, sus, trebuie sa scrie "AI Haiku".
pause
