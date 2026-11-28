@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

set "PY="
where py >nul 2>nul
if not errorlevel 1 set "PY=py -3"
if not defined PY (
  where python >nul 2>nul
  if not errorlevel 1 set "PY=python"
)
if not defined PY (
  echo Python 3 was not found.
  echo Install Python 3 from https://www.python.org/downloads/
  echo During setup, enable "Add python.exe to PATH".
  echo.
  echo Alternative: open index.html directly, but Danbooru search may be blocked by the browser.
  pause
  exit /b 1
)

netstat -ano | findstr ":8765" | findstr "LISTENING" >nul
if not errorlevel 1 (
  echo A local server on port 8765 is already running.
  start "" "http://127.0.0.1:8765/"
  timeout /t 2 /nobreak >nul
  exit /b 0
)

start "NAI Danbooru Server" cmd /k "set NAI_NO_BROWSER=1&& %PY% server.py"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8765/"

echo.
echo Local Danbooru proxy is running in the "NAI Danbooru Server" window.
echo If the browser did not open, visit: http://127.0.0.1:8765/
echo Phone on the same Wi-Fi: use the LAN URL printed in the server window, port 8765.
echo Keep that server window open while using the app.
timeout /t 4 /nobreak >nul
exit /b 0