@echo off
chcp 65001 >nul
title Meowcasso - Social Stream Ninja (gifturile din live, gratuit)
cd /d "%~dp0"
if not exist .env copy .env.example .env >nul
echo.
echo  Social Stream Ninja citeste gifturile, follow-urile si chatul din pagina live-ului tau
echo  deschisa in Chrome si le trimite pisicii. E gratuit.
echo.
echo  1) Instaleaza Social Stream Ninja (se deschide pagina lor acum)
echo  2) In meniul extensiei porneste:  "Enable remote API control of extension"
echo     si  "Send chat messages to API server"
echo  3) Copiaza ID-ul sesiunii (Session ID). Poti lipi si un link care contine ?session=...
echo.
start https://socialstream.ninja
set /p ssn= Lipeste ID-ul sesiunii aici (click dreapta = lipire) si apasa Enter: 
if "%ssn%"=="" (
  echo  Nu ai lipit nimic. Nu am schimbat nimic.
  pause
  exit /b
)
powershell -NoProfile -Command "$k = $env:ssn.Trim(); $m = [regex]::Match($k, 'session=([^&#\s]+)'); if ($m.Success) { $k = $m.Groups[1].Value }; $lines = @(Get-Content .env); if ($lines -match '^SSN_SESSION=') { $lines = $lines -replace '^SSN_SESSION=.*', ('SSN_SESSION=' + $k) } else { $lines += ('SSN_SESSION=' + $k) }; Set-Content -Path .env -Value $lines -Encoding UTF8"
echo.
echo  Gata! Sesiunea e salvata.
echo  Acum: intra live, deschide in Chrome pagina live-ului tau  https://www.tiktok.com/@numele_tau/live
echo  (lasa tab-ul deschis, nu-l minimiza), apoi porneste 7-Pictor-LIVE.bat
pause
