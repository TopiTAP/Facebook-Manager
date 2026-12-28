@echo off
cd /d "%~dp0"
call "%~dp0start.cmd"
exit /b %errorlevel%
