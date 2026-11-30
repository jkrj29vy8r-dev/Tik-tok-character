@echo off
chcp 65001 >nul
title Instalez Social Stream Ninja
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\instaleaza-ssn.ps1"
if errorlevel 1 (
  pause
  exit /b
)
echo.
echo  ================================================================
echo   IN CHROME (s-a deschis pagina de extensii) fa doar 3 click-uri:
echo.
echo   1) Sus in dreapta porneste  "Developer mode"  (Modul dezvoltator)
echo   2) Sus in stanga apasa  "Load unpacked"  (Incarca extensia neimpachetata)
echo   3) In fereastra care se deschide: click sus pe bara cu calea,
echo      apasa Ctrl+V, apoi Enter, apoi butonul  "Select Folder"
echo.
echo   Apare "Social Stream Ninja" in lista. Apoi apasa pe piesa de puzzle
echo   de langa bara de adresa si fixeaza-l (pin).
echo  ================================================================
echo.
pause
