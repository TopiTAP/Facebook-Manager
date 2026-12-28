@echo off
setlocal
chcp 65001 >nul

title Facebook Manager
cd /d "%~dp0"

echo ======================================================================
echo                      FACEBOOK MANAGER
echo ======================================================================
echo.

:: Check Node.js installation
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please download and install Node.js from: https://nodejs.org/
    echo.
    pause
    exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number); process.exit(a>22 || (a===22 && b>=16) ? 0 : 1)"
if errorlevel 1 (
    echo [ERROR] Install a supported Node.js LTS, version 22.16 or later.
    pause
    exit /b 1
)
where npm.cmd >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm.cmd not found. Install Node.js with npm enabled.
    pause
    exit /b 1
)
if not defined VITE_PORT set VITE_PORT=39572
if not exist "package.json" goto missingProject
if not exist "package-lock.json" goto missingProject
echo [*] Working Directory: "%CD%"
echo.

:: Check if node_modules exists
if not exist "node_modules\.bin\electron-vite.cmd" (
    echo [*] Installing dependencies...
    call npm.cmd ci
    if errorlevel 1 (
        echo [ERROR] Dependency installation failed.
        pause
        exit /b 1
    )
)

echo [*] Starting Facebook Manager...
echo.

call npm.cmd run dev

set "status=%ERRORLEVEL%"
if not "%status%"=="0" (
    echo.
    echo [ERROR] Application exited with error code: %status%
    pause
)
exit /b %status%

:missingProject
echo [ERROR] Missing package.json or package-lock.json. Extract the complete project first.
pause
exit /b 1
