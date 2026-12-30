@echo off
setlocal
cd /d "%~dp0"
title UCNP - Career Navigator
if not exist ".venv\Scripts\python.exe" (
  echo UCNP Python environment is missing. See RUN-UCNP.md
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
".venv\Scripts\python.exe" -u launch_ucnp.py
if errorlevel 1 pause
