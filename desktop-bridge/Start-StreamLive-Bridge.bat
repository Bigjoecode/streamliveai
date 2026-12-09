@echo off
setlocal
cd /d "%~dp0"

where py >nul 2>nul
if errorlevel 1 (
  echo Python Launcher was not found. Install Python 3.10 or newer, then retry.
  pause
  exit /b 1
)

py -3 -m pip install --user -r requirements.txt
if errorlevel 1 (
  echo Could not install bridge dependencies. Check your network and Python installation.
  pause
  exit /b 1
)

set "OBS_EXE=C:\Program Files\obs-studio\bin\64bit\obs64.exe"
if not exist "%OBS_EXE%" (
  echo OBS Studio was not found at the standard install path.
  echo Install OBS Studio and its Virtual Camera, then start this launcher again.
  pause
  exit /b 1
)

tasklist /fi "imagename eq obs64.exe" | find /i "obs64.exe" >nul
if errorlevel 1 (
  echo Starting OBS Studio with Virtual Camera...
  start "OBS Virtual Camera" "%OBS_EXE%" --startvirtualcam
  timeout /t 8 /nobreak >nul
) else (
  echo OBS Studio is already running. If its Virtual Camera is off, click Start Virtual Camera in OBS.
)

echo.
echo Leave this window open while using desktop camera output.
py -3 -u bridge.py
pause
