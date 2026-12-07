@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

for /f "usebackq delims=" %%N in (`powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$line = Get-Content '.vscode\settings.json' | Where-Object { $_ -like '*PATH*' } | Select-Object -First 1; ((($line.Split('"')[3]).Replace('\\','\')) -split ';')[0]"`) do set "NODE22_PATH=%%N"

if not defined NODE22_PATH (
  echo Konnte den Node-22-Pfad aus .vscode\settings.json nicht lesen.
  pause
  exit /b 1
)
if not exist "%NODE22_PATH%\node.exe" (
  echo Node 22 wurde nicht gefunden: "%NODE22_PATH%"
  pause
  exit /b 1
)
set "PATH=%NODE22_PATH%;%PATH%"

if not exist "node_modules" (
  echo Abhaengigkeiten werden installiert ...
  call npm.cmd install
  if errorlevel 1 (
    echo Die Installation der Abhaengigkeiten ist fehlgeschlagen.
    pause
    exit /b 1
  )
)

for /f "delims=" %%P in ('powershell.exe -NoProfile -Command "$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0); $listener.Start(); $port = $listener.LocalEndpoint.Port; $listener.Stop(); $port"') do set "PORT=%%P"
if not defined PORT set "PORT=5173"

echo Starte BR-OrgBoard auf Port %PORT% ...
start "BR-OrgBoard Dev-Server" /b cmd.exe /c "npm.cmd run dev -- --host 127.0.0.1 --port %PORT%"

set "READY="
for /l %%I in (1,1,30) do (
  if not defined READY (
    powershell.exe -NoProfile -Command "$ErrorActionPreference = 'Stop'; try { Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:%PORT%/' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
    if not errorlevel 1 set "READY=1"
    if not defined READY timeout /t 1 /nobreak >nul
  )
)

if not defined READY (
  echo Der lokale Dev-Server hat nicht rechtzeitig geantwortet.
  echo Bitte pruefen Sie die Fehlermeldung des Servers.
  pause
  exit /b 1
)

start "" "http://localhost:%PORT%"
echo.
echo BR-OrgBoard läuft. Dieses Fenster geöffnet lassen, solange Sie arbeiten. Zum Beenden einfach schließen.
echo.
echo Der Server laeuft auf http://localhost:%PORT%.
cmd /k
