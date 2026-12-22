@echo off
setlocal
cd /d "%~dp0"
python -I -B -X utf8 "launch.py"
if errorlevel 1 (
  echo Check the requirements in README.md.
  pause
  exit /b 1
)
exit /b 0
