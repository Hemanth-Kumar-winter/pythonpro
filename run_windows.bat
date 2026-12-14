@echo off
setlocal
title GhostChain - Private Chat Demo
cd /d "%~dp0"

echo ========================================
echo       GHOSTCHAIN PRIVATE CHAT DEMO
echo ========================================
echo.

set "PYTHON_CMD="

where python >nul 2>nul
if not errorlevel 1 set "PYTHON_CMD=python"

if not defined PYTHON_CMD (
    where py >nul 2>nul
    if not errorlevel 1 set "PYTHON_CMD=py"
)

if not defined PYTHON_CMD (
    where python3 >nul 2>nul
    if not errorlevel 1 set "PYTHON_CMD=python3"
)

if not defined PYTHON_CMD (
    echo Python was not found on this computer.
    echo.
    echo Please install Python 3.11 or newer:
    echo https://www.python.org/downloads/windows/
    echo.
    echo IMPORTANT: During installation, tick:
    echo [X] Add python.exe to PATH
    echo.
    echo Then close this window, restart Windows Terminal,
    echo and double-click run_windows.bat again.
    echo.
    pause
    exit /b 1
)

echo Using Python command: %PYTHON_CMD%
%PYTHON_CMD% --version
if errorlevel 1 (
    echo Python could not start. Please reinstall Python from python.org.
    pause
    exit /b 1
)

echo.
echo Installing GhostChain dependencies...
%PYTHON_CMD% -m pip install --upgrade pip
if errorlevel 1 (
    echo.
    echo Could not run pip. Repair your Python installation and try again.
    pause
    exit /b 1
)

%PYTHON_CMD% -m pip install -r requirements.txt
if errorlevel 1 (
    echo.
    echo Dependency installation failed. Check your internet connection.
    pause
    exit /b 1
)

echo.
echo GhostChain is starting (Flask server).
echo On this computer open: http://127.0.0.1:8000
echo To connect another device, use this computer's Wi-Fi IPv4 address.
echo Keep this window open while chatting.
echo Press CTRL+C to stop the server.
echo.

%PYTHON_CMD% app.py
echo.
echo GhostChain server stopped.
pause
