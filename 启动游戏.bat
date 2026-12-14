@echo off
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python 3 is required. Please install Python from python.org and enable Add Python to PATH.
  echo You can still double-click the HTML file to play without an online teacher.
  pause
  exit /b 1
)
python tools\game_server.py
if errorlevel 1 pause
