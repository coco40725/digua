@echo off
cd /d "%~dp0"
set DIGUA_LAUNCHER=1
digua.exe serve
if errorlevel 1 pause
