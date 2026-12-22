@echo off
title ARH Chemo Dose - install on this PC
cd /d "%~dp0"
echo.
echo  Step 1/2: trust the department server certificate
echo  If Windows asks "Do you want to install this certificate?", press Yes.
echo.
certutil -user -addstore Root "ARH-Chemo-LAN.crt"
if errorlevel 1 echo  Certificate was not installed. The app still opens, but the browser shows a warning first.
echo.
echo  Step 2/2: create the desktop shortcut
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0make-shortcut.ps1"
echo.
if not "%1"=="/quiet" pause
