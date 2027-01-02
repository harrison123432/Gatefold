@echo off
title Matinee Uploader
if not exist "%~dp0convert.ps1" (
  echo Please unzip the folder first: right-click the zip, choose Extract All, then open this from the new folder.
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0convert.ps1" %*
echo.
pause
