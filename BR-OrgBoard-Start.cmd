@echo off
setlocal EnableExtensions
title BR-OrgBoard
cd /d "%~dp0"

rem Windows-Starter fuer BR-OrgBoard.
rem Sucht Node.js ab Version 22.12, installiert bei Bedarf die Abhaengigkeiten,
rem startet den lokalen Dev-Server und oeffnet den Standardbrowser.
rem Jeder Fehler endet mit pause, damit das Fenster lesbar bleibt.

set "NODE_CHECK=var v=process.versions.node.split('.').map(Number);process.exit(v[0]>22||v[0]==22&&v[1]>=12?0:1)"
set "NODE_OK="
set "NODE_DIR="

node -e "%NODE_CHECK%" >nul 2>nul && set "NODE_OK=1"
if not defined NODE_OK for /d %%D in ("%LOCALAPPDATA%\node-v*" "%ProgramFiles%\nodejs" "%LOCALAPPDATA%\Programs\nodejs") do (
  if not defined NODE_OK if exist "%%~D\node.exe" "%%~D\node.exe" -e "%NODE_CHECK%" >nul 2>nul && set "NODE_DIR=%%~D" && set "NODE_OK=1"
)

if not defined NODE_OK (
  echo.
  echo Es wurde kein passendes Node.js gefunden. Benoetigt wird Version 22.12 oder neuer.
  echo Bitte Node.js 22 LTS von https://nodejs.org installieren und diese Datei erneut starten.
  echo.
  pause
  exit /b 1
)
if defined NODE_DIR set "PATH=%NODE_DIR%;%PATH%"
echo Verwendetes Node.js:
node --version

if not exist "node_modules\.bin\vite.cmd" (
  echo.
  echo Abhaengigkeiten werden installiert. Das dauert beim ersten Start einige Minuten ...
  call npm.cmd ci
  if errorlevel 1 (
    echo.
    echo Die Installation der Abhaengigkeiten ist fehlgeschlagen.
    pause
    exit /b 1
  )
)

echo.
echo Starte BR-OrgBoard. Der Browser oeffnet sich automatisch.
echo Dieses Fenster geoeffnet lassen, solange gearbeitet wird. Zum Beenden das Fenster schliessen.
echo.
rem Vite sperrt sonst den Start, wenn ein hart beendeter Server eine alte Sperrdatei hinterlassen hat
rem und seine Prozess-ID inzwischen von einem anderen Prozess belegt ist. --bypass-lock ueberspringt das.
call npm.cmd run dev -- --host 127.0.0.1 --open --bypass-lock
echo.
echo Der Dev-Server wurde beendet. Exit-Code: %errorlevel%
pause
