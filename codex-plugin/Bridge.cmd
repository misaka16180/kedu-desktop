@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title ChatContinue Bridge
pushd "%~dp0" || exit /b 1
set "result=1"
if not exist "manage.py" goto missing
if /i "%~nx1"=="ChatContinue.exe" goto dropped
if exist "..\ChatContinue.exe" if exist "..\runtime\python.exe" goto bundled
echo.
echo 请选择你平时打开的 ChatContinue.exe。请先把 Windows 免安装版全部解压。
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -Command ^
 "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.OpenFileDialog; $f.Title='选择工作台启动器 ChatContinue.exe'; $f.Filter='ChatContinue.exe|ChatContinue.exe'; $f.RestoreDirectory=$true; if($f.ShowDialog() -ne 'OK'){exit 0};" ^
 "if([IO.Path]::GetFileName($f.FileName) -ne 'ChatContinue.exe'){throw 'Please select ChatContinue.exe.'}; $dir=[IO.Path]::GetDirectoryName($f.FileName); $py=Join-Path $dir 'runtime\python.exe'; if(!(Test-Path -LiteralPath $py -PathType Leaf)){throw 'Please extract the complete Windows ZIP.'};" ^
 "& $py -I -B -X utf8 '.\manage.py' --app $dir; exit $LASTEXITCODE"
set "result=%errorlevel%"
goto end
:bundled
"..\runtime\python.exe" -I -B -X utf8 "manage.py"
set "result=%errorlevel%"
goto end
:dropped
if not exist "%~f1" goto missing
if not exist "%~dp1runtime\python.exe" goto missing
"%~dp1runtime\python.exe" -I -B -X utf8 "manage.py" --app "%~dp1."
set "result=%errorlevel%"
goto end
:missing
echo 请完整解压 ChatContinue，保留 codex-plugin 文件夹，再双击其中的 Bridge.cmd。
:end
popd
echo.
pause
exit /b %result%
