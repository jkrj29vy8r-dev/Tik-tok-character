@echo off
chcp 65001 >nul
title Vlad.exe - resetare progres
cd /d "%~dp0"
echo.
echo  Asta sterge progresul castelului, rangurile si memoria spectatorilor (pentru LIVE).
echo  Datele de TEST (simulator) se sterg si ele.
echo.
set /p ok= Scrie DA si apasa Enter ca sa confirmi: 
if /i not "%ok%"=="DA" (
  echo  Anulat. Nu am sters nimic.
  pause
  exit /b
)
del /q data\castle.json data\viewers.json 2>nul
if exist data\test rmdir /s /q data\test
echo  Gata. Castelul porneste de la zero.
pause
