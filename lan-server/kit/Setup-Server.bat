@echo off
title ARH Chemo Dose - set up the server PC
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  if "%1"=="/elevated" goto startup
  echo Asking Windows for administrator permission ^(for the firewall rule^)...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -ArgumentList '/elevated' -Verb RunAs"
  if errorlevel 1 (
    echo.
    echo  Permission was not given. Ask IT to allow inbound TCP port 8443 on this PC.
    pause
  )
  exit /b
)
netsh advfirewall firewall delete rule name="ARH Chemo Dose LAN" >nul 2>&1
netsh advfirewall firewall add rule name="ARH Chemo Dose LAN" dir=in action=allow protocol=TCP localport=8443 remoteip=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16 profile=any
if errorlevel 1 echo  Firewall rule was NOT added. Ask IT to allow inbound TCP port 8443 on this PC.
:startup
echo.
echo  Firewall step finished. Now double-click ARH-Chemo-Server.exe to start.
echo.
if not "%2"=="/quiet" pause
